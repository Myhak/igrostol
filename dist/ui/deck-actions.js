import {$,ctx,on,btn,ib,e,opt,select,field,submit,modal,change,guard,confirmAction,dialog,focusAction,markDialogDirty,photo,check,namesList} from './common.js'
import {act,cardFor,counterValue,current,drawSeries,peekKeys,preparePick,restoreExiled,select as selectDeck,setCounter,commitPick,
 activeHouses,availableHouses,setHouses,influenceTracks,influenceOrder,moveInfluence,outerFactions,outerSeats,reputationNames,setOuterSeat} from '../engine/decks.js'
import {skillCheck} from '../engine/records.js'
import {syncCardWidgets} from '../engine/table-widgets.js'

export const deckSession=()=>ctx.db.sessions[ctx.id]
export const saveDeck=(session,message='',keep=false)=>{
 const id=ctx.id,next=syncCardWidgets(ctx.game,deckSession(),session)
 return change(db=>db.sessions[id]=next,null,message,false,keep)
}
const counter=id=>ctx.game.tableCounters?.find(def=>def.id===id)
const destinations={top:'Наверх колоды',bottom:'Под низ колоды',discard:'В сброс'}
const destinationOptions=chosen=>Object.entries(destinations).map(([key,label])=>opt(key,label,key===chosen)).join('')
const pickRule=(game,deck)=>deck.scenario.pick||game.decks.find(d=>d.id===deck.id)?.scenario.pick
const returnTo=()=>({returnTo:dialog.open})

export function deckFeatures(g,s){
 const d=current(s),blocked=Boolean(s.roundSheet),has=id=>s.decks.some(deck=>deck.id===id)
 const controls=[btn('deckActions','Действия с колодой','layers','','',blocked?'disabled':'')]
 if(counterFor(g,'spawn-zones')&&has('spawn'))controls.push(btn('spawnPhase','Фаза появления','draw'))
 if(g.resultMode==='houses'){
  if(has('tides'))controls.push(btn('tidesFight','Бой (2 карты)','draw'))
  controls.push(btn('influence','Треки влияния','users'))
 }
 if(g.resultMode==='outer-rim')controls.push(btn('outerPanel','Слава и репутация','trophy'))
 if(g.resultMode==='factions'){
  if(has('waypoints'))controls.push(btn('jump','Совершить прыжок','draw'))
  controls.push(btn('skillPanel','Проверка навыков','star'))
 }
 const rule=pickRule(g,d)
 if(rule&&!blocked)controls.push(btn('pickCards',`Тянуть ${rule.draw} на выбор`,'draw','','',d.open==null?'':'disabled'))
 return `<div class="deck-feature-actions inline">${controls.join('')}</div>`
}
const counterFor=(game,id)=>game.tableCounters?.find(def=>def.id===id)
export function deckCounterExtras(game,def){
 return game.resultMode==='houses'&&def.id==='wildling-threat'?`<div class="inline deck-counter-extras">
  ${btn('wildlings','Дозор победил → 0','','','watch')}${btn('wildlings','Одичалые победили → −2','','','wildlings')}
 </div>`:''
}
export function deckStatuses(g,s){
 if(g.resultMode!=='factions')return ''
 const value=id=>counterValue(s,counterFor(g,id))
 const loss=['fuel','food','sanity','souls'].some(id=>value(id)===0)||value('hull')===6
 const distance=value('distance')
 return `<div class="deck-statuses" aria-live="polite">${loss?'<p data-danger>Условие поражения. Проверьте ресурсы и корпус.</p>':''}
 ${distance>=6&&distance<12?'<p>Фаза спящих агентов · раздайте вторую карту лояльности.</p>':''}
 ${distance===12&&!loss?'<p>Прибытие в Бостон · победа людей.</p>':''}</div>`
}
export function exileHistory(s){
 const rows=s.decks.flatMap(d=>(d.exiled||[]).map(key=>({d,key,card:cardFor(s,key)})))
 return rows.length?'<h3>Изъятые карты</h3>'+rows.map(({d,key,card})=>`<div class="log stack"><strong>${e(card.name)}</strong><small>${e(d.name)}</small>
  <div class="inline">${Object.entries(destinations).map(([where,label])=>btn('returnExile',label,'','',`${d.id}:${key}:${where}`)).join('')}</div></div>`).join(''):'<p>Изъятых карт нет.</p>'
}
const description=card=>`<strong>${e(card.name)}</strong>${card.photo&&photo(card.photo)?`<img class="scan" alt="Фото карты" src="${e(photo(card.photo))}">`:''}
 ${card.physicalNumber?'<small>Физическая карта № '+card.physicalNumber+'</small>':''}${card.effectText?'<p>'+e(card.effectText)+'</p>':''}`
let arrangement=[]
function peekList(s,rows){
 return rows.map((row,i)=>`<div class="peek-row log stack">
  ${description(cardFor(s,row.key))}${select('Куда положить','to-'+row.key,destinationOptions(row.destination))}
  <div class="inline">${ib('sortPeek','up','Выше',i+':-1',i===0?'disabled':'')}${ib('sortPeek','down','Ниже',i+':1',i===rows.length-1?'disabled':'')}</div></div>`).join('')
}
function readPeek(fd){return arrangement.map(row=>({...row,destination:fd.get('to-'+row.key)}))}
function lookAt(s,n){
 arrangement=peekKeys(s,n).map(key=>({key,destination:'top'}))
 modal('Подсмотренные карты',`<p>Первая оставленная карта окажется наверху стопки.</p><div id="peek-list">${peekList(s,arrangement)}</div>${submit('Применить порядок')}`,
  fd=>saveDeck(act(s,{type:'peek',rows:readPeek(fd)}),'Порядок карт сохранён'),{guardEdits:true,returnTo:true})
}
function pickFrom(deckId,reset){
 const before=deckSession(),s=before.selected===deckId?before:selectDeck(before,deckId)
 if(before.roundSheet)throw Error('Сначала вернитесь из листа раунда к столу')
 const plan=preparePick(s,undefined,pickRule(ctx.game,current(s)))
 modal('Выберите одну карту',`<div class="travel-pick stack"><p>Остальные карты уйдут ${plan.rule.restTo==='bottom'?'под низ колоды':'в сброс'}.</p><div class="feature-card-list">${plan.keys.map((key,i)=>
  `<label class="pick-option log stack"><span class="check"><input type="radio" name="card" value="${key}" required>Карта ${i+1}</span>${description(cardFor(s,key))}</label>`).join('')}</div>${submit('Оставить выбранную карту')}</div>`,
  fd=>saveDeck(commitPick(before,plan,Number(fd.get('card')),reset),'Карта выбрана'),{guardEdits:true,returnTo:dialog.open})
}
function spawn(advance){
 const s=deckSession(),n=counterValue(s,counter('spawn-zones')),round=counter('round')
 const roundDef=advance&&s.autoRound!==false&&counterValue(s,round)<round.max?round:undefined
 return saveDeck(drawSeries(s,Array.from({length:n},(_,i)=>({deck:'spawn',page:`Зона ${i+1} из ${n}`})),{roundDef,label:'Фаза появления'}))
}
function influenceMarkup(){
 const g=ctx.game,s=deckSession(),names=new Map(activeHouses(g,s).map(h=>[h.id,h.name]))
 return Object.entries(influenceTracks).map(([key,label])=>{
  const order=influenceOrder(g,s,key)
  return `<section class="stack"><h3>${e(label)}</h3><ol class="influence-list">${order.map((id,i)=>`<li><span>${e(names.get(id))}</span>${ib('moveInfluence','up','Выше: '+names.get(id),key+':'+i+':-1',i===0?'disabled':'')}${ib('moveInfluence','down','Ниже: '+names.get(id),key+':'+i+':1',i===order.length-1?'disabled':'')}</li>`).join('')}</ol></section>`
 }).join('')
}
function outerMarkup(){
 const s=deckSession(),goal=s.fameGoal||10,max=Math.max(10,goal)
 return `<p>Цель славы · ${goal}</p><div class="feature-card-list">${outerSeats(s).map((p,i)=>{
  const name=p.name||'Игрок '+(i+1)
  return `<section class="panel stack" ${p.fame>=goal?'data-goal':''}><h3><span class="seat-swatch" style="--seat-color:${e(p.color)}"></span> ${e(name)}</h3>
   <div class="inline outer-fame">${ib('outerFame','minus','Уменьшить славу '+name,i+':-1',p.fame===0?'disabled':'')}
   <output>Слава ${p.fame}/${goal}</output>${ib('outerFame','plus','Увеличить славу '+name,i+':1',p.fame===max?'disabled':'')}</div>
   ${p.fame>=goal?'<strong class="fame-goal">Цель достигнута</strong>':''}
   <div class="fields outer-reputation">${Object.entries(outerFactions).map(([id,label])=>select(label,'reputation-'+i+'-'+id,[-1,0,1].map(value=>opt(value,reputationNames[value],value===(p.reputation[id]||0))).join(''),`data-reputation="${i}:${id}"`)).join('')}</div>
   ${btn('outerEdit','Имя и цвет','edit','',i)}</section>`
 }).join('')}</div>`
}
let skillAmounts=[]
function paintSkill(){
 const parts=$('#skill-check')
 if(!parts)return
 const data=skillCheck(Number(parts.querySelector('[name=threshold]').value)||0,skillAmounts,Number(parts.querySelector('[name=partial]').value)||0)
 parts.querySelector('#skill-amounts').textContent=skillAmounts.length?skillAmounts.map(n=>n<0?'−'+(-n):'+'+n).join(' · '):''
 parts.querySelector('#skill-result').textContent=data.result+' · итог '+data.score+' · разница '+(data.difference>0?'+':'')+data.difference
}
on({
 deckActions:()=>{
  const s=deckSession(),d=current(s),g=ctx.game,rule=pickRule(g,d)
  const tags=['planet-encounter','market'].includes(d.id)?[...new Set([...d.pile,...d.discard].flatMap(key=>cardFor(s,key).tags||[]))]:[]
  modal(d.name,btn('peekSize','Подсмотреть карты','eye','','',d.pile.length?'':'disabled')+btn('mix','Перемешать колоду','shuffle')+
   (d.open==null?(rule?btn('pickCards',`Тянуть ${rule.draw} на выбор`,'draw'):''):
    btn('putCard','Под низ колоды','down','','put-bottom')+btn('putCard','Наверх колоды','up','','put-top')+btn('exileCard','Убрать из партии','trash','danger'))+
   (tags.length&&d.open==null?`<section class="stack"><h3>${d.id==='market'?'Категория рынка':'Планета встречи'}</h3>${tags.map(tag=>btn('drawTagged',tag,'draw','',tag)).join('')}</section>`:'')+btn('exiles','Изъятые карты','history'),null,returnTo())
 },
 peekSize:()=>{const s=deckSession();modal('Подсмотреть карты',field('Количество карт','count',1,'number','required min="1" max="'+Math.min(5,current(s).pile.length)+'"')+submit('Подсмотреть'),fd=>lookAt(s,Number(fd.get('count'))),returnTo())},
 sortPeek:(key)=>{
  const [i,step]=key.split(':').map(Number),list=$('#peek-list'),other=i+step
  arrangement=readPeek(new FormData(list.closest('form')))
  ;[arrangement[i],arrangement[other]]=[arrangement[other],arrangement[i]]
  markDialogDirty();list.innerHTML=peekList(deckSession(),arrangement)
  focusAction('sortPeek',other+':'+step,['sortPeek',other+':'+(-step)])
 },
 putCard:type=>saveDeck(act(deckSession(),{type})),
 exileCard:()=>confirmAction('Убрать карту из партии?',cardFor(deckSession(),current(deckSession()).open).name,'Убрать',()=>saveDeck(act(deckSession(),{type:'exile'}),'Карта изъята')),
 drawTagged:tag=>saveDeck(act(deckSession(),{type:'draw',tag})),
 returnExile:key=>{
  const [deck,copy,destination]=key.split(':')
  return saveDeck(restoreExiled(deckSession(),deck,Number(copy),destination),'Карта возвращена')
 },
 pickCards:()=>pickFrom(deckSession().selected),
 spawnPhase:()=>spawn(false),spawnRound:()=>spawn(true),
 tidesFight:()=>saveDeck(drawSeries(deckSession(),[{deck:'tides',page:'Атакующий'},{deck:'tides',page:'Защитник'}],{label:'Бой · Перевес'})),
 wildlings:key=>{
  const s=deckSession(),def=counter('wildling-threat')
  return saveDeck(setCounter(s,def,key==='watch'?0:Math.max(0,counterValue(s,def)-2)))
 },
 influence:()=>modal('Треки влияния',btn('editHouses','Активные дома','edit')+`<div id="influence-tracks" class="stack">${influenceMarkup()}</div>`,null,returnTo()),
 editHouses:()=>{
  const g=ctx.game,s=deckSession(),selected=new Set(activeHouses(g,s).map(h=>h.id))
  modal('Активные дома',availableHouses(g,s).map(h=>check(h.name,'house',h.id,selected.has(h.id))).join('')+submit('Применить'),async fd=>{
   await change(db=>db.sessions[ctx.id]=setHouses(g,s,fd.getAll('house')),null,'',true)
   $('#influence-tracks').innerHTML=influenceMarkup()
  },{guardEdits:true,returnTo:true})
 },
 moveInfluence:async key=>{
  const [track,i,step]=key.split(':')
  await saveDeck(moveInfluence(ctx.game,deckSession(),track,Number(i),Number(step)),'',true)
  $('#influence-tracks').innerHTML=influenceMarkup()
  focusAction('moveInfluence',track+':'+(+i+ +step)+':'+step)
 },
 outerPanel:()=>modal('Слава и репутация',`<div id="outer-trackers" class="stack">${outerMarkup()}</div>`,null,returnTo()),
 outerFame:async key=>{
  const [i,step]=key.split(':').map(Number),s=deckSession(),fame=outerSeats(s)[i].fame+step
  await saveDeck(setOuterSeat(s,i,{fame}),'',true)
  $('#outer-trackers').innerHTML=outerMarkup();focusAction('outerFame',key,['outerFame',i+':'+(-step)])
 },
 outerEdit:i=>{
  const seat=outerSeats(deckSession())[i]
  modal('Участник',namesList()+field('Имя','name',seat.name,'text','list="names" maxlength="80"')+field('Цвет','color',seat.color,'color')+submit('Применить'),async fd=>{
   await change(db=>db.sessions[ctx.id]=setOuterSeat(deckSession(),Number(i),{identity:{name:fd.get('name'),color:fd.get('color')}}),null,'',true)
   $('#outer-trackers').innerHTML=outerMarkup()
  },{guardEdits:true,returnTo:true})
 },
 jump:()=>pickFrom('waypoints',counter('jump')),
 skillPanel:()=>{
  skillAmounts=[]
  modal('Проверка навыков',`<div id="skill-check" class="stack"><div class="fields">${field('Сложность','threshold',7,'number','min="0"')}${field('Порог частичного провала','partial',0,'number','min="0"')}</div>
   <div class="inline" aria-label="Положительные карты">${[1,2,3,4,5,6].map(n=>btn('skillAmount','+'+n,'','',n)).join('')}</div>
   <div class="inline" aria-label="Отрицательные карты">${[1,2,3,4,5,6].map(n=>btn('skillAmount','−'+n,'','','-'+n)).join('')}</div>
   <small id="skill-amounts"></small><output id="skill-result" aria-live="polite"></output>${btn('skillReset','Сбросить')}</div>`,null,returnTo())
  paintSkill()
 },
 skillAmount:key=>{skillAmounts.push(Number(key));paintSkill()},skillReset:()=>{skillAmounts=[];paintSkill()}
})
document.addEventListener('input',ev=>{if(ev.target.closest('#skill-check'))paintSkill()})
document.addEventListener('change',guard(ev=>{
 if(ev.target.dataset.reputation){
  const [i,faction]=ev.target.dataset.reputation.split(':')
  return saveDeck(setOuterSeat(deckSession(),Number(i),{faction,reputation:Number(ev.target.value)}),'',true)
 }
}))

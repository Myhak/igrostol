import {$,ctx,on,btn,ib,e,opt,select,field,submit,modal,change,guard,confirmAction,dialog,focusAction,markDialogDirty,photo,check,namesList} from './common.js'
import {act,cardFor,counterValue,current,drawSeries,peekKeys,preparePick,restoreExiled,select as selectDeck,setCounter,commitPick,
 activeHouses,availableHouses,setHouses,influenceTracks,influenceOrder,moveInfluence,outerFactions,outerSeats,reputationNames,setOuterSeat,
 tableCounter,activeSpawn,tableNotices} from '../engine/decks.js'
import {skillCheck} from '../engine/records.js'
import {syncCardWidgets} from '../engine/table-widgets.js'
import {clampCounter} from '../engine/counters.js'
import {playableDecks} from '../engine/config.js'
import {animateEntrance,isPointerActivation} from './motion.js'
import {printMotion,watchReadings} from './edition-motion.js'

export function deckSession(game=ctx.game){
 const state=game&&ctx.db.sessions[game.id]
 if(!state||!game.deckPlay?.disabledDecks?.length)return state
 const active=playableDecks(game,state.decks)
 if(!active.length)return null
 const selected=active.find(deck=>deck.id===state.selected)
 const sheetAvailable=state.roundSheet?.cards.every(page=>active.some(deck=>deck.id===page.deck))
 return selected&&(!state.roundSheet||sheetAvailable)?state:selectDeck(state,selected?.id||active[0].id)
}
export const saveDeck=(session,message='',keep=false)=>{
 const fromPointer=isPointerActivation()
 const id=ctx.id,route=location.hash,before=deckSession()
 const refresh=watchReadings(ctx.game.visual?.style)
 const next=syncCardWidgets(ctx.game,before,session)
 const drewCard=session.history.length>(before?.history.length??0)&&session.history.at(-1).events.some(event=>event.kind==='draw')
 return change(db=>db.sessions[id]=next,null,message,false,keep).then(()=>{
  if(location.hash!==route||ctx.db.sessions[id]!==next)return
  refresh()
  if(drewCard){
   const style=ctx.game.visual?.style
   const motion=style==='terminal'?'scan':['citadel','logbook','botanical'].includes(style)?'page':
    ['western','broadsheet','quarantine','survival'].includes(style)?'print':'card'
   animateEntrance($('.deck-table__content, .face .bg-card__body'),motion,fromPointer)
   printMotion(style,fromPointer)
   if(style==='citadel'||style==='terminal'){
    document.querySelectorAll?.('.deck-table__content > :is(h1,.effect,.scale,.choices)').forEach(element=>
     animateEntrance(element,style==='citadel'?'reveal':'signal',fromPointer))
   }
   if(style==='terminal')animateEntrance($('.sweep'),'sweep',fromPointer)
   if(style==='citadel'){
    animateEntrance($('.crack i:first-child'),'breakLeft',fromPointer)
    animateEntrance($('.crack i:last-child'),'breakRight',fromPointer)
   }
   if(['frost','quarantine','western','citadel'].includes(style))
    animateEntrance($('.deck-table__stamp'),'seal',fromPointer)
  }
 })
}
const counter=id=>tableCounter(ctx.game,id)
const destinations={top:'Наверх колоды',bottom:'Под низ колоды',discard:'В сброс'}
const destinationOptions=chosen=>Object.entries(destinations).map(([key,label])=>opt(key,label,key===chosen)).join('')
const pickRule=(game,deck)=>deck.scenario.pick||game.decks.find(d=>d.id===deck.id)?.scenario.pick
const returnTo=()=>({returnTo:dialog.open})

export const deckActionsButton=state=>current(state).manual?'':btn('deckActions','Действия с колодой','layers','deck-table__deck-actions','',
 'aria-haspopup="dialog"'+(state.roundSheet?' disabled':''))

export function deckFeatures(g,s){
 const d=current(s),blocked=Boolean(s.roundSheet),has=id=>s.decks.some(deck=>deck.id===id)
 const controls=[]
 if(activeSpawn(g,s))controls.push(btn('spawnPhase','Фаза появления','draw'))
 if(g.resultMode==='houses'){
  if(has(g.deckPlay?.battleDeck))controls.push(btn('tidesFight','Бой (2 карты)','draw'))
  controls.push(btn('influence','Треки влияния','users'))
 }
 if(g.resultMode==='outer-rim')controls.push(btn('outerPanel','Слава и репутация','trophy'))
 if(g.resultMode==='factions'){
  const points=s.decks.find(deck=>deck.id===g.deckPlay?.jump?.deck)
  if(points)controls.push(btn('jump','Совершить прыжок','draw','','',points.privatePick&&(points.open!=null||points.pile.length<2)?'disabled':''))
  controls.push(btn('skillPanel','Проверка навыков','star'))
 }
 const rule=pickRule(g,d)
 if(rule&&!blocked&&!d.privatePick)controls.push(btn('pickCards',`Тянуть ${rule.draw} на выбор`,'draw','','',d.open==null?'':'disabled'))
 return controls.length?`<div class="deck-feature-actions inline">${controls.join('')}</div>`:''
}
export function deckCounterExtras(game,def){
 const outcome=game.deckPlay?.counterOutcome
 return outcome?.counter===def.id?`<div class="inline deck-counter-extras">
  ${outcome.options.map((row,index)=>btn('wildlings',row.label,'','',index)).join('')}
 </div>`:''
}
export function deckStatuses(g,s){
 if(!g.deckPlay?.notices?.length)return ''
 return `<div class="deck-statuses" aria-live="polite">${tableNotices(g,s).map(rule=>`<p ${rule.kind==='loss'?'data-danger':''}>${e(rule.text)}</p>`).join('')}</div>`
}
export function exileHistory(s){
 const rows=s.decks.flatMap(d=>(d.exiled||[]).map(key=>({d,key,card:cardFor(s,key)})))
 const active=playableDecks(ctx.game,s.decks)
 return rows.length?'<h3>Изъятые карты</h3>'+rows.map(({d,key,card})=>`<div class="log stack"><strong>${e(card.name)}</strong><small>${e(d.name)}</small>
  ${active.includes(d)?`<div class="inline">${d.returnTo==='hold'?'':Object.entries(destinations).map(([where,label])=>btn('returnExile',label,'','',`${d.id}:${key}:${where}`)).join('')}</div>`:''}</div>`).join(''):'<p>Изъятых карт нет.</p>'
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
function pickFrom(deckId,reset,revealed=false){
 if(!revealed&&deckSession().decks.find(d=>d.id===deckId)?.privatePick)
  return confirmAction('Передайте устройство капитану','Только капитан смотрит обе карты. После выбора покажите остальным принятую точку.','Показать капитану',()=>pickFrom(deckId,reset,true))
 const before=deckSession(),s=before.selected===deckId?before:selectDeck(before,deckId)
 if(before.roundSheet)throw Error('Сначала вернитесь из листа раунда к столу')
 const plan=preparePick(s,undefined,pickRule(ctx.game,current(s)))
 modal('Выберите одну карту',`<div class="travel-pick stack"><p>Остальные карты уйдут ${plan.rule.restTo==='bottom'?'под низ колоды':'в сброс'}.</p><div class="feature-card-list">${plan.keys.map((key,i)=>
  `<label class="pick-option log stack"><span class="check"><input type="radio" name="card" value="${key}" required>Карта ${i+1}</span>${description(cardFor(s,key))}</label>`).join('')}</div>${submit('Оставить выбранную карту')}</div>`,
  fd=>saveDeck(commitPick(before,plan,Number(fd.get('card')),reset),'Карта выбрана'),{guardEdits:true,returnTo:dialog.open})
}
function spawn(){
 const s=deckSession(),feature=activeSpawn(ctx.game,s)
 if(!feature)return
 const n=counterValue(s,counter(feature.zones))
 return saveDeck(drawSeries(s,Array.from({length:n},(_,i)=>({deck:feature.deck,page:`Зона ${i+1} из ${n}`})),{label:'Фаза появления'}))
}
function influenceMarkup(){
 const g=ctx.game,s=deckSession(),names=new Map(activeHouses(g,s).map(h=>[h.id,h.name]))
 return Object.entries(influenceTracks).map(([key,label])=>{
  const order=influenceOrder(g,s,key)
  return `<section class="stack"><h3>${e(label)}</h3><ol class="influence-list">${order.map((id,i)=>`<li data-house="${e(id)}"><span>${e(names.get(id))}</span>${ib('moveInfluence','up','Выше: '+names.get(id),key+':'+i+':-1',i===0?'disabled':'')}${ib('moveInfluence','down','Ниже: '+names.get(id),key+':'+i+':1',i===order.length-1?'disabled':'')}</li>`).join('')}</ol></section>`
 }).join('')
}
function outerMarkup(){
 const s=deckSession(),goal=s.fameGoal||10,max=Math.max(10,goal)
 return `<p>Цель славы · ${goal}</p><div class="feature-card-list">${outerSeats(s).map((p,i)=>{
  const name=p.name||'Игрок '+(i+1)
  return `<section class="panel stack" ${p.fame>=goal?'data-goal':''}><h3><span class="seat-swatch" style="--seat-color:${e(p.color)}"></span> ${e(name)}</h3>
   <div class="outer-fame">${ib('outerFame','minus','Уменьшить славу '+name,i+':-1',p.fame===0?'disabled':'')}
   <output><span>Слава</span> <strong>${p.fame}/${goal}</strong></output>${ib('outerFame','plus','Увеличить славу '+name,i+':1',p.fame===max?'disabled':'')}</div>
   <div class="fame-strip" aria-hidden="true">${Array.from({length:goal},(_,n)=>`<i ${n<p.fame?'data-lit':''}></i>`).join('')}</div>
   ${p.fame>=goal?'<strong class="fame-goal">Цель достигнута</strong>':''}
   <div class="fields outer-reputation">${Object.entries(outerFactions).map(([id,label])=>`<label class="squad" data-faction="${id}"><span>${e(label)}</span><select name="reputation-${i}-${id}" data-reputation="${i}:${id}">${[-1,0,1].map(value=>opt(value,reputationNames[value],value===(p.reputation[id]||0))).join('')}</select></label>`).join('')}</div>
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
  const filter=!s.playMode&&g.decks.find(deck=>deck.id===d.id)?.filterByTag
  const tags=filter?[...new Set([...d.pile,...d.discard].flatMap(key=>cardFor(s,key).tags||[]))]:[]
  modal(d.name,(d.privatePeek?btn('raven','Разведка ворона','eye','','',d.pile.length&&d.open==null?'':'disabled'):d.privatePick||d.ordered?'':btn('peekSize','Подсмотреть карты','eye','','',d.pile.length?'':'disabled'))+ (d.ordered||d.finite&&!d.pile.length?'':btn('mix','Перемешать колоду','shuffle'))+
   (d.returnTo==='hold'||d.ordered||d.finite?'':d.open==null?(rule?btn('pickCards',`Тянуть ${rule.draw} на выбор`,'draw'):''):
    btn('putCard','Под низ колоды','down','','put-bottom')+btn('putCard','Наверх колоды','up','','put-top')+btn('exileCard','Убрать из партии','trash','danger'))+
   (tags.length&&d.open==null?`<section class="stack"><h3>${e(filter.label)}</h3>${tags.map(tag=>btn('drawTagged',tag,'draw','',tag)).join('')}</section>`:'')+btn('exiles','Изъятые карты','history'),null,returnTo())
 },
 raven:()=>confirmAction('Передайте устройство владельцу ворона','Только владелец ворона смотрит верхнюю карту.','Посмотреть',()=>{
  const s=deckSession(),[key]=peekKeys(s,1)
  modal('Разведка ворона',description(cardFor(s,key))+select('Куда вернуть карту','destination',opt('top','Наверх')+opt('bottom','Под низ'))+submit('Вернуть карту'),
   fd=>saveDeck(act(s,{type:'peek',rows:[{key,destination:fd.get('destination')}]}),'Карта возвращена'))
 }),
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
  const s=deckSession()
  if(s&&playableDecks(ctx.game,s.decks).some(d=>d.id===deck))return saveDeck(restoreExiled(s,deck,Number(copy),destination),'Карта возвращена')
 },
 pickCards:()=>pickFrom(deckSession().selected),
 spawnPhase:spawn,
 tidesFight:()=>saveDeck(drawSeries(deckSession(),['Атакующий','Защитник'].map(page=>({deck:ctx.game.deckPlay.battleDeck,page})),{label:'Бой · Перевес'})),
 wildlings:key=>{
  const s=deckSession(),feature=ctx.game.deckPlay?.counterOutcome,option=feature?.options[Number(key)]
  const def=counter(feature?.counter)
  if(!def||!option)return
  const value=option.value??counterValue(s,def)+option.delta
  return saveDeck(setCounter(s,def,clampCounter(def,value)))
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
 jump:()=>{const jump=ctx.game.deckPlay.jump;return pickFrom(jump.deck,counter(jump.counter))},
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

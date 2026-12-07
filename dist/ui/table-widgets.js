import {ctx,$,e,btn,ib,opt,field,select,submit,extras,namesList,heading,modal,change,on,guard,draft,today,uid,remember,requireNames,
 confirmAction,takeDraftTimers,persistTableInput} from './common.js'
import {collectionFor} from '../storage/index.js'
import {hasTableWidgets} from '../engine/widget-config.js'
import {colors,progressionBoxes,visibleRoster,draftActors,initialWidgets,makeWidgetSession,applyWidget,undoWidget,
 widgetCounter,counterSteps,resultForWidgets,tokenTotals} from '../engine/table-widgets.js'
import {elapsedTime} from '../engine/records.js'

const session=()=>ctx.db.sessions[ctx.id]||ctx.db.trackers[ctx.id]
const draftKey=id=>id+'-table'
const section=(title,body)=>`<section class="panel stack widget-panel"><h2>${e(title)}</h2>${body}</section>`
const nameOf=(seat,i)=>seat.name||'Игрок '+(i+1)
const rosterOptions=(g,boxes,selected)=>{
 const eligible=new Set(visibleRoster(g,boxes).map(row=>row.id))
 return opt('','Выберите')+g.roster.map(row=>`<option value="${e(row.id)}" ${!eligible.has(row.id)?'hidden disabled':row.id===selected?'selected':''}>
  ${e(row.faction?row.faction+' · '+row.name:row.name)}</option>`).join('')
}
const progressionOptions=(g,chosen)=>g.progression.expansions.map(id=>opt(id,g.expansions.find(b=>b.id===id).name,id===chosen)).join('')
export function widgetExpansions(g,selected=[],level){
 const ids=g.progression?.expansions||[]
 return (g.progression?select(g.progression.label,'widget-level',progressionOptions(g,level||ids.findLast(id=>selected.includes(id)))):'')+
  extras({...g,expansions:g.expansions.filter(box=>!ids.includes(box.id))},selected)
}
export const readWidgetBoxes=(g,fd)=>[...new Set([...fd.getAll('extras'),...progressionBoxes(g,fd.get('widget-level'))])]
function rosterSeed(g,count){
 const required=g.roster.flatMap(row=>Array.from({length:row.minSeats||0},()=>row.id))
 const fallback=g.roster.find(row=>row.maxSeats==null)?.id||''
 return Array.from({length:count},(_,i)=>({name:'',color:colors[i%colors.length],actor:required[i]||(required.length?fallback:'')}))
}
function setupSeats(g,count,entries,boxes,required){
 const max=Math.max(g.players.max,...g.expansions.map(box=>box.max||0)),initial=rosterSeed(g,max)
 return `<div data-widget-seats>${initial.map((fallback,i)=>{
  const p=entries?.[i]||fallback,hidden=i>=count
  const name=field('Имя','widget-name-'+i,p.name,'text',`list="names" maxlength="80" ${required?'required ':''}${hidden?'disabled':''}`)
  const color=g.auction?field('Цвет','widget-color-'+i,p.color,'color',hidden?'disabled':''):''
  const actor=g.roster.length?select('Роль или персонаж','widget-actor-'+i,rosterOptions(g,boxes,p.actor),hidden?'disabled':''):''
  const reroll=g.draft?.allowRerollOne?btn('draftSetupOne','Перебросить','shuffle','',i):''
  const notes=g.roster.find(row=>row.id===p.actor)?.note||''
  return `<fieldset class="stack widget-seat" data-widget-seat="${i}" ${hidden?'hidden':''}><legend>Игрок ${i+1}</legend>${name}${color}${actor}
   <p data-roster-note class="muted" ${notes?'':'hidden'}>${e(notes)}</p>${reroll}</fieldset>`
 }).join('')}</div>`
}
export function deckWidgetSetup(g,count,boxes,prior){
 if(!hasTableWidgets(g)||!g.roster.length)return ''
 return `<h3>Участники</h3>${namesList()}${setupSeats(g,count,prior?.seats,boxes,false)}${g.draft?btn('draftSetupAll',g.draft.label,'shuffle'):''}`
}
export function readWidgetSeats(fd,n){
 return Array.from({length:n},(_,i)=>({name:fd.get('widget-name-'+i)||'',color:fd.get('widget-color-'+i)||colors[i%colors.length],actor:fd.get('widget-actor-'+i)||''}))
}
export function syncWidgetSetup(g,form,count,boxes){
 const eligible=new Set(visibleRoster(g,boxes).map(r=>r.id))
 for(const [i,row] of [...form.querySelectorAll('[data-widget-seat]')].entries()){
  const active=i<count,actor=row.querySelector('[name^="widget-actor-"]')
  row.hidden=!active
  row.querySelectorAll('input,select,button').forEach(input=>input.disabled=!active)
  if(!actor)continue
  for(const option of actor.options)option.hidden=option.disabled=Boolean(option.value&&!eligible.has(option.value))
  if(actor.value&&!eligible.has(actor.value))actor.value=''
  const note=g.roster.find(r=>r.id===actor.value)?.note||'',element=row.querySelector('[data-roster-note]')
  element.hidden=!note;element.textContent=note
 }
}
const countOf=form=>Number(form.elements.players.value)
const layoutSetup=(g,d)=>{
 const selected=d?.extras||collectionFor(ctx.db,g)||[],count=d?.count||g.players.min
 const boxes=[...new Set([...selected,...progressionBoxes(g,d?.level)])]
 return `<form id="widget-setup" class="panel stack"><h2>Новая партия</h2>${field('Количество игроков','players',count,'number',`required min="${g.players.min}" max="${g.players.max}"`)}
  ${widgetExpansions(g,boxes,d?.level)}${namesList()}${setupSeats(g,count,d?.players,boxes,true)}
  ${g.draft?btn('draftSetupAll',g.draft.label,'shuffle'):''}
  ${g.draft?.soloBot?'<p class="muted">В одиночной партии к столу добавляется '+e(g.draft.soloBot.name)+'.</p>':''}${submit('Начать партию')}</form>`
}

export function newDeckWidgets(g,form,count,boxes){
 if(!hasTableWidgets(g))return null
 const rows=readWidgetSeats(new FormData(form),count)
 for(const row of rows)if(row.actor&&!visibleRoster(g,boxes).some(r=>r.id===row.actor))throw Error('Выберите персонажей из подключённых коробок')
 return initialWidgets(g,rows)
}
function counterMarkup(s,def,seat=-1){
 const {value,max,alert,danger,goal}=widgetCounter(s,def,seat)
 const controls=counterSteps(def).map(step=>{
  const prefix=step<0?'−':'+',label=prefix+Math.abs(step)
  return btn('widgetStep',label,'','',`${def.id}:${seat}:${step}`,
   `aria-label="${e(def.label+' '+label)}" ${(step<0&&value<=def.min||step>0&&value===(max??Number.MAX_SAFE_INTEGER))?'disabled':''}`)
 }).join('')
 return `<div class="widget-counter" ${alert?'data-alert="true"':''} ${danger?'data-danger="true"':''}>
  <span>${e(def.label)}</span><output aria-live="polite" aria-label="${e(def.label)}">${value}${max==null?'':' / '+max}</output>
  ${goal?`<small>${value>=goal?'Цель достигнута':'Цель · '+goal}</small>`:''}<div class="inline widget-buttons">${controls}</div></div>`
}
function phaseMarkup(g,w){
 const p=w.phase
 if(!g.phases||!p)return ''
 const def=g.phases
 return section('Этап партии',`<strong>${e(def.roundLabel)} ${p.round} / ${def.rounds}</strong><ol class="phase-list">${def.steps.map((step,i)=>
  `<li ${!p.done&&p.step===i?'aria-current="step"':''}>${e(step)}</li>`).join('')}</ol>
  ${p.done?'<p role="status">Последняя фаза завершена.</p>':''}${btn('widgetCommand','Следующая фаза','right','','phase',p.done?'disabled':'')}`)
}
function ruleMarkup(g,w){
 if(!g.liveRules?.length)return ''
 const entries=g.liveRules.map(rule=>{
  const value=w.rules[rule.id]??rule.default,index=rule.values.indexOf(value)
  return `<div class="widget-counter"><span>${e(rule.label)}</span><div class="inline widget-buttons">
  ${ib('ruleStep','back','Уменьшить: '+rule.label,rule.id+':-1',index<=0?'disabled':'')}
  <output aria-live="polite" aria-label="${e(rule.label)}">${e(value)}</output>
  ${ib('ruleStep','right','Увеличить: '+rule.label,rule.id+':1',index>=rule.values.length-1?'disabled':'')}</div></div>`
 }).join('')
 return section('Активные правила',`<div class="widget-grid">${entries}</div>${btn('widgetCommand','Сброс к базовым правилам','undo','','reset-rules')}`)
}
function auctionMarkup(g,w){
 const a=w.auction
 if(!g.auction||!a)return ''
 const rendered=a.order.map(id=>{
  const god=g.auction.gods.find(god=>god.id===id),bid=a.bids[id]
  if(!god)return ''
  const opts=opt('','Свободно')+w.seats.map((seat,i)=>opt(i,nameOf(seat,i),bid?.seat===i)).join('')
  return `<div class="auction-row"><strong>${e(god.name)}</strong>${select('Игрок','auction-'+id,opts,`data-widget-bid="${e(id)}"`)}
  ${god.fixedLast?'<small>Без ставки</small>':`<div class="inline widget-buttons">${ib('bidStep','minus','Уменьшить ставку: '+god.name,id+':-1',!bid||bid.value<=1?'disabled':'')}
  <output aria-label="${e('Ставка: '+god.name)}">${bid?.value??'—'}</output>${ib('bidStep','plus','Увеличить ставку: '+god.name,id+':1',bid?'':'disabled')}</div>`}</div>`
 }).join('')
 return section('Аукцион · раунд '+a.round,rendered+btn('widgetCommand','Новый раунд (перемешать богов)','shuffle','','auction-round'))
}
function playerMarkup(g,s){
 const w=s.widgets,counters=(g.counters||[]).filter(c=>c.scope==='player'),hp=counters.find(c=>c.id===g.roleDeal?.healthCounter)
 if(!counters.length&&!g.roster.length&&!g.scores.length&&!g.roleDeal)return ''
 const cards=w.seats.map((seat,i)=>{
  const eliminated=hp&&widgetCounter(s,hp,i).value<=hp.eliminateAt
  const role=g.roleDeal?.roles.find(row=>row.id===w.roles?.assignments[i]),visible=role&&(role.public||w.roles.revealed.includes(i))
  const row=g.roster.find(r=>r.id===seat.actor),options=g.roster.length&&!seat.bot?select('Роль или персонаж','live-actor-'+i,
   rosterOptions(g,s.expansions,seat.actor),`data-widget-actor="${i}"`):''
  const points=g.scores.map((label,index)=>field(label,'widget-score-'+i+'-'+index,seat.scores[index],'number',`step="1" data-widget-score="${i}:${index}"`)).join('')
  return `<section class="panel stack widget-player" ${eliminated?'data-eliminated="true"':''}><h3><span class="seat-swatch" style="--seat-color:${e(seat.color)}"></span> ${e(nameOf(seat,i))}</h3>
  ${eliminated?'<strong>Выбыл</strong>':''}${options}${row?.note?'<p class="muted">'+e(row.note)+'</p>':''}
  ${g.draft?.allowRerollOne&&!seat.bot?btn('draftLiveOne','Перебросить','shuffle','',i):''}
  ${role?`<p>${visible?e(role.name):'Роль скрыта'}</p>${!visible&&eliminated?btn('revealWidgetRole','Раскрыть роль','eye','',i):''}`:''}
  ${counters.map(def=>counterMarkup(s,def,i)).join('')}${points}${points?'<strong>Итого · '+seat.scores.reduce((n,v)=>n+v,0)+'</strong>':''}</section>`
 }).join('')
 return section('Участники',(g.draft?btn('widgetCommand',g.draft.label,'shuffle','','draft'):'')+
  (w.roles&&w.roles.next<w.roles.assignments.length?btn('privateWidgetRoles','Раздать роли тайно','users'):'')+`<div class="widget-grid">${cards}</div>`)
}
function fieldsMarkup(g,s){
 if(!g.matchFields?.length)return ''
 const fields=g.matchFields.map(def=>{
  const id='widget-field-'+def.id
  const suggestions=def.suggest?[...new Set(ctx.db.matches.filter(m=>m.game===g.id).flatMap(m=>(m.tableFields||[])
   .filter(f=>f.id===def.id&&typeof f.value==='string'&&f.value).map(f=>f.value)))]:[]
  return field(def.label,id,s.widgets.fields[def.id],def.type,`data-widget-field="${e(def.id)}" `+
   (def.type==='number'?'step="1" '+(def.min==null?'':`min="${def.min}"`):'maxlength="500" '+(suggestions.length?`list="${id}-list"`:'')))+
   (suggestions.length?`<datalist id="${id}-list">${suggestions.map(value=>opt(value,value)).join('')}</datalist>`:'')
 }).join('')
 const scores=g.matchResult?.type==='tokens'?`<div role="status">${tokenTotals(g,s.widgets).map(side=>e(side.label)+' · '+side.total).join(' / ')}</div>`:''
 return section('Результат на столе',fields+scores)
}
export function widgetPanels(g,s,placement='header'){
 if(!s?.widgets)return ''
 const counters=(g.counters||[]).filter(c=>c.scope!=='player'&&(c.placement||'header')===placement)
 const group=counters.length?section('Счётчики',`<div class="widget-grid">${counters.map(def=>counterMarkup(s,def)).join('')}</div>`):''
 if(placement==='ledger')return group
 return group+phaseMarkup(g,s.widgets)+ruleMarkup(g,s.widgets)+auctionMarkup(g,s.widgets)+playerMarkup(g,s)+fieldsMarkup(g,s)
}
export function widgetTable(game){
 const s=ctx.db.trackers[game.id],journal=btn('go','Журнал','book','','journal/'+game.id)+btn('go','Статистика','chart','','stats/'+game.id)
 if(!s?.widgets)return heading(game,'',journal)+layoutSetup(game,ctx.db.drafts[draftKey(game.id)])
 const actions=journal+btn('finishWidgetTable','Завершить партию','trophy','primary')
 return heading(game,'',actions)+`<div class="stack">${widgetPanels(game,s)}${widgetPanels(game,s,'ledger')}${btn('undoWidget','Отменить действие','undo','','',s.history.length?'':'disabled')}</div>`
}

function saveWidget(fn,keep=false){
 const id=ctx.id,bucket=ctx.db.sessions[id]?'sessions':'trackers',before=session(),next=fn(before)
 if(next===before)return Promise.resolve()
 return change(db=>db[bucket][id]=next,null,'',false,keep)
}
const command=(type,attrs,keep)=>saveWidget(s=>applyWidget(ctx.game,s,{type,...attrs}),keep)
function readSetup(form){
 const fd=new FormData(form),count=Number(fd.get('players'))||ctx.game.players.min
 return {count,extras:readWidgetBoxes(ctx.game,fd),level:fd.get('widget-level'),players:readWidgetSeats(fd,form.querySelectorAll('[data-widget-seat]').length)}
}
document.addEventListener('input',ev=>{
 const form=ev.target.closest('#widget-setup')
 if(!form)return
 const data=readSetup(form)
 syncWidgetSetup(ctx.game,form,data.count,data.extras)
 const prior=ctx.db.drafts[draftKey(ctx.id)]?.players||[]
 data.players=data.players.map((p,i)=>i<data.count?p:prior[i]||p)
 draft(draftKey(ctx.id),data)
})
document.addEventListener('submit',guard(async ev=>{
 const form=ev.target
 if(form.id!=='widget-setup')return
 ev.preventDefault()
 const g=ctx.game,data=readSetup(form),rows=data.players.slice(0,data.count)
 requireNames(rows)
 const s=makeWidgetSession(g,rows,data.extras)
 await change(db=>{
  const timers=takeDraftTimers(db,g.id)
  remember(db,rows);db.trackers[g.id]={...s,...(timers?{timers}:{})};delete db.drafts[draftKey(g.id)]
 })
 if(s.widgets.roles)privateRoles()
}))
function draftSetup(button,slot){
 const form=button.closest('form'),game=ctx.game,count=countOf(form),fd=new FormData(form)
 const boxes=readWidgetBoxes(game,fd),players=readWidgetSeats(fd,count)
 const results=draftActors(game,count,boxes,players.map(p=>p.actor),slot)
 for(const [i,id] of results.entries())form.elements['widget-actor-'+i].value=id
 form.dispatchEvent(new Event('input',{bubbles:true}))
}
function privateRoles(show=false){
 const s=session(),w=s.widgets,idx=w.roles.next,seat=w.seats[idx]
 if(!seat){modal('Раздача завершена','<p>Все роли розданы.</p>');return}
 const role=show?ctx.game.roleDeal.roles.find(row=>row.id===w.roles.assignments[idx]):null
 modal('Тайная раздача ролей',role?`<p id="private-role">${e(seat.name)} · <strong>${e(role.name)}</strong></p>${btn('passWidgetRole','Скрыть и передать дальше','right','primary')}`:
  `<p>Передайте устройство игроку ${idx+1} · ${e(seat.name)}.</p>${btn('showWidgetRole','Показать роль','eye','primary')}`)
}
function finishTable(){
 const g=ctx.game,s=session(),w=s.widgets,rule=g.matchResult||{type:'manual'}
 modal('Итоги партии',field('Дата','date',today(),'date','required')+
  (rule.type==='side'?select('Победившая сторона','side',opt('','Выберите сторону')+rule.sides.map(side=>opt(side.id,side.label)).join(''),'required'):
   rule.type==='manual'||rule.chooseWinner?select('Победитель','winner',opt('','Выберите игрока')+w.seats.map((p,i)=>opt(i,nameOf(p,i))).join(''),'required'):'')+
  '<label>Заметка<textarea name="note" maxlength="1000" rows="3"></textarea></label>'+submit('Записать в журнал')+
  btn('abandonWidgetTable','Завершить без записи','trash','danger'),fd=>{
  const resolved=resultForWidgets(g,s,{side:fd.get('side'),winner:fd.has('winner')?Number(fd.get('winner')):undefined})
  const duration=elapsedTime(s.timers?.game,Date.now()),boxes=s.boxes||s.boxLabels||g.expansions.filter(b=>b.id!=='base'&&s.expansions.includes(b.id)).map(b=>b.name)
  const record={id:uid(),game:g.id,title:g.name,date:fd.get('date'),note:fd.get('note').trim(),boxes,...resolved,...(duration?{duration}:{})}
  return change(db=>{
   remember(db,resolved.players.filter(p=>!g.draft?.soloBot||p.role!==g.draft.soloBot.id));db.matches.unshift(record)
   delete db.trackers[g.id];delete db.sessions[g.id]
  },'journal/'+g.id,'Партия записана')
 },{guardEdits:true})
}
on({
 draftSetupAll:(_,b)=>draftSetup(b,null),draftSetupOne:(key,b)=>draftSetup(b,Number(key)),
 draftLiveOne:key=>command('draft',{seat:Number(key)}),
 widgetStep:key=>{const [id,seat,step]=key.split(':');return command('counter',{id,seat:Number(seat),step:Number(step)})},
 ruleStep:key=>{const [id,step]=key.split(':');return command('rule',{id,step:Number(step)})},
 bidStep:key=>{const [id,step]=key.split(':');return command('bid-step',{id,step:Number(step)})},
 widgetCommand:type=>command(type),undoWidget:()=>saveWidget(undoWidget),
 privateWidgetRoles:()=>privateRoles(),showWidgetRole:()=>privateRoles(true),
 passWidgetRole:async()=>{const shown=$('#private-role');if(shown)shown.textContent='';await command('role-next',{},true);privateRoles()},
 revealWidgetRole:key=>confirmAction('Раскрыть роль?','Роль будет видна всем участникам.','Раскрыть',()=>command('role-reveal',{seat:Number(key)})),
 finishWidgetTable:finishTable,
 abandonWidgetTable:()=>confirmAction('Завершить без записи?','Текущий стол будет закрыт.','Завершить без записи',()=>change(db=>{
  delete db.trackers[ctx.id];delete db.sessions[ctx.id]
 }))
})
document.addEventListener('change',guard(ev=>{
 const data=ev.target.dataset,value=ev.target.value
 let edit
 if(data.widgetBid)edit={type:'bid-seat',id:data.widgetBid,seat:value===''?null:Number(value)}
 if(data.widgetActor!=null)edit={type:'seat-actor',seat:Number(data.widgetActor),value}
 if(data.widgetScore){const [seat,index]=data.widgetScore.split(':').map(Number);edit={type:'score',seat,index,value:Number(value)}}
 if(data.widgetField)edit={type:'match-field',id:data.widgetField,value:ev.target.type==='number'?Number(value):value}
 if(edit)return persistTableInput(ctx.db.sessions[ctx.id]?'sessions':'trackers',ctx.id,applyWidget(ctx.game,session(),edit))
}))

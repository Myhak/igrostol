import {ctx,$,e,i,btn,ib,opt,field,select,submit,extras,namesList,heading,modal,change,on,guard,draft,today,uid,remember,requireNames,notify,
 confirmAction,takeDraftTimers,persistTableInput,gameTools} from './common.js'
import {copy,mark,matchLayout} from './design.js'
import {collectionFor} from '../storage/index.js'
import {hasTableWidgets} from '../engine/widget-config.js'
import {colors,progressionBoxes,visibleRoster,draftActors,initialWidgets,makeWidgetSession,applyWidget,undoWidget,sheetMarkCount,
 widgetCounter,counterSteps,resultForWidgets,tokenTotals,validateDraftSeats} from '../engine/table-widgets.js'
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
const layoutSetup=(g,d,draftOutside=false)=>{
 const selected=d?.extras||collectionFor(ctx.db,g)||[],count=d?.count||g.players.min
 const boxes=[...new Set([...selected,...progressionBoxes(g,d?.level)])]
 return `<form id="widget-setup" class="panel stack"><h2>Новая партия</h2>${field('Количество игроков','players',count,'number',`required min="${g.players.min}" max="${g.players.max}"`)}
  ${widgetExpansions(g,boxes,d?.level)}${namesList()}${setupSeats(g,count,d?.players,boxes,true)}
  ${g.draft&&!draftOutside?btn('draftSetupAll',g.draft.label,'shuffle'):''}
  ${g.draft?.soloBot?'<p class="muted">В одиночной партии к столу добавляется '+e(g.draft.soloBot.name)+'.</p>':''}${submit('Начать партию')}</form>`
}

export function newDeckWidgets(g,form,count,boxes){
 if(!hasTableWidgets(g))return null
 const rows=readWidgetSeats(new FormData(form),count)
 for(const row of rows)if(row.actor&&!visibleRoster(g,boxes).some(r=>r.id===row.actor))throw Error('Выберите персонажей из подключённых коробок')
 validateDraftSeats(g,rows)
 return initialWidgets(g,rows)
}
export function counterControls(s,def,seat,{value,max},compact){
 const participant=seat>=0?' · '+nameOf(s.widgets.seats[seat],seat):''
 return counterSteps(def).map(step=>{
  const prefix=step<0?'−':'+',label=prefix+Math.abs(step)
  return btn('widgetStep',compact&&Math.abs(step)===1?prefix:label,'','',`${def.id}:${seat}:${step}`,
   `aria-label="${e(def.label+' '+label+participant)}" ${(step<0&&value<=def.min||step>0&&value===(max??Number.MAX_SAFE_INTEGER))?'disabled':''}`)
 }).join('')
}
function counterMarkup(s,def,seat=-1,visual=null){
 const counter=widgetCounter(s,def,seat),{value,max,alert,danger,goal}=counter
 const participant=seat>=0?' · '+nameOf(s.widgets.seats[seat],seat):''
 const controls=counterControls(s,def,seat,counter,Boolean(visual))
 const icon=visual?.counterIcons?.[def.id],label=visual?.counterLabels?.[def.id]||def.label
 const track=visual?.counterTrack===def.id&&counterSteps(def).length===2&&max-def.min>0&&max-def.min<=12
 const valueOnly=Array.isArray(visual?.counterValueOnly)&&visual.counterValueOnly.includes(def.id)
 const displayed=valueOnly&&value>0?'+'+value:value
 const output=`<output aria-live="polite" aria-label="${e(def.label+participant)}">${displayed}${max==null||valueOnly||visual?.matchLayout==='poster'?'':' / '+max}</output>`
 if(visual?.deckLayout==='stone-quest')return `<details class="quest-counter" data-counter="${e(def.id)}">
  <summary>${icon?i(icon,24):''}<span>${e(label)} ${output}</span>${i('down',16)}</summary>
  <div class="inline quest-counter__controls">${controls}</div></details>`
 return `<div class="widget-counter" data-counter="${e(def.id)}" ${track?'data-counter-track':''} ${alert?'data-alert="true"':''} ${danger?'data-danger="true"':''}>
  <span>${icon?i(icon,21):''}${e(label)}</span>${output}
  ${track?`<div class="counter-markers" aria-hidden="true">${Array.from({length:max-def.min},(_,index)=>`<span ${index<value-def.min?'data-filled':''}></span>`).join('')}</div>`:''}
  ${goal?`<small>${value>=goal?'Цель достигнута':'Цель · '+goal}</small>`:''}<div class="inline widget-buttons">${controls}</div></div>`
}
const phaseSteps=(def,p)=>`<ol class="phase-list">${def.steps.map((step,i)=>
 `<li ${!p.done&&p.step===i?'aria-current="step"':''}>${e(step)}</li>`).join('')}</ol>`
const advancePhase=p=>btn('widgetCommand','Следующая фаза','right','','phase',p.done?'disabled':'')
function phaseMarkup(g,w){
 const p=w.phase
 if(!g.phases||!p)return ''
 const def=g.phases
 return section('Этап партии',`<strong>${e(def.roundLabel)} ${p.round} / ${def.rounds}</strong>${phaseSteps(def,p)}
  ${p.done?'<p role="status">Последняя фаза завершена.</p>':''}${advancePhase(p)}`)
}
function ruleCards(g,w,printed=false){
 return g.liveRules.map(rule=>{
  const value=w.rules[rule.id]??rule.default,index=rule.values.indexOf(value)
  return `<div class="widget-counter"><span>${e(rule.label)}</span><div class="inline widget-buttons">
  ${ib('ruleStep',printed?'minus':'back','Уменьшить: '+rule.label,rule.id+':-1',index<=0?'disabled':'')}
  <output aria-live="polite" aria-label="${e(rule.label)}">${e(value)}</output>
  ${ib('ruleStep',printed?'plus':'right','Увеличить: '+rule.label,rule.id+':1',index>=rule.values.length-1?'disabled':'')}</div></div>`
 }).join('')
}
function ruleMarkup(g,w){
 if(!g.liveRules?.length)return ''
 return section('Активные правила',`<div class="widget-grid">${ruleCards(g,w)}</div>${btn('widgetCommand','Сброс к базовым правилам','undo','','reset-rules')}`)
}
function auctionEntries(g,w){
 const {order,bids}=w.auction
 return order.flatMap(id=>{
  const god=g.auction.gods.find(god=>god.id===id),bid=bids[id]
  if(!god)return []
  const opts=opt('','Свободно')+w.seats.map((seat,i)=>opt(i,nameOf(seat,i),bid?.seat===i)).join('')
  const player=select('Игрок','auction-'+id,opts,`aria-label="${e('Игрок · '+god.name)}" data-widget-bid="${e(id)}"`)
  const seat=bid?w.seats[bid.seat]:null,amount=`<output aria-live="polite" aria-label="${e('Ставка: '+god.name)}">${bid?.value??'—'}</output>`
  const less=ib('bidStep','minus','Уменьшить ставку: '+god.name,id+':-1',!bid||bid.value<=1?'disabled':'')
  const more=ib('bidStep','plus','Увеличить ставку: '+god.name,id+':1',bid?'':'disabled')
  return [{god,seat,name:seat?nameOf(seat,bid.seat):'',player,amount,less,more}]
 })
}
function auctionMarkup(g,w){
 if(!g.auction||!w.auction)return ''
 const rows=auctionEntries(g,w).map(({god,player,amount,less,more})=>`<div class="auction-row"><strong>${e(god.name)}</strong>${player}
  ${god.fixedLast?'<small>Без ставки</small>':`<div class="inline widget-buttons">${less}${amount}${more}</div>`}</div>`).join('')
 return section('Аукцион · раунд '+w.auction.round,rows+btn('widgetCommand','Новый раунд (перемешать богов)','shuffle','','auction-round'))
}
function liveActor(g,s,seat,index,label){
 return select(label,'live-actor-'+index,rosterOptions(g,s.expansions,seat.actor),`data-widget-actor="${index}"`)
}
const scoreFields=(g,seat,index,labels=g.scores)=>labels.map((label,n)=>field(label,'widget-score-'+index+'-'+n,seat.scores[n],'number',
 `step="1" data-widget-score="${index}:${n}"`)).join('')
function playerMarkup(g,s){
 const w=s.widgets,counters=(g.counters||[]).filter(c=>c.scope==='player'),hp=counters.find(c=>c.id===g.roleDeal?.healthCounter)
 if(!counters.length&&!g.roster.length&&!g.scores.length&&!g.roleDeal)return ''
 const cards=w.seats.map((seat,i)=>{
  const eliminated=hp&&widgetCounter(s,hp,i).value<=hp.eliminateAt
  const role=g.roleDeal?.roles.find(row=>row.id===w.roles?.assignments[i]),visible=role&&(role.public||w.roles.revealed.includes(i))
  const row=g.roster.find(r=>r.id===seat.actor),options=g.roster.length&&!seat.bot?liveActor(g,s,seat,i,'Роль или персонаж'):''
  const points=scoreFields(g,seat,i)
  return `<section class="panel stack widget-player" ${eliminated?'data-eliminated="true"':''}><h3><span class="seat-swatch" style="--seat-color:${e(seat.color)}"></span> ${e(nameOf(seat,i))}</h3>
  ${eliminated?'<strong>Выбыл</strong>':''}${options}${row?.note?'<p class="muted">'+e(row.note)+'</p>':''}
  ${g.draft?.allowRerollOne&&!seat.bot?btn('draftLiveOne','Перебросить','shuffle','',i):''}
  ${role?`<p>${visible?e(role.name):'Роль скрыта'}</p>${!visible&&eliminated?btn('revealWidgetRole','Раскрыть роль','eye','',i):''}`:''}
  ${counters.map(def=>counterMarkup(s,def,i)).join('')}${points}${points?'<strong>Итого · '+seat.scores.reduce((n,v)=>n+v,0)+'</strong>':''}</section>`
 }).join('')
 return section('Участники',(g.draft?btn('widgetCommand',g.draft.label,'shuffle','','draft'):'')+
  (w.roles&&w.roles.next<w.roles.assignments.length?btn('privateWidgetRoles','Раздать роли тайно','users'):'')+`<div class="widget-grid">${cards}</div>`)
}
function matchFields(g,s,required=false){
 return (g.matchFields||[]).map(def=>{
  const id='widget-field-'+def.id
  const suggestions=def.suggest?[...new Set(ctx.db.matches.filter(m=>m.game===g.id).flatMap(m=>(m.tableFields||[])
   .filter(f=>f.id===def.id&&typeof f.value==='string'&&f.value).map(f=>f.value)))]:[]
  return field(def.label,id,s.widgets.fields[def.id],def.type,`data-widget-field="${e(def.id)}" ${required&&def.required?'required ':''}`+
   (def.type==='number'?'step="1" '+(def.min==null?'':`min="${def.min}"`):'maxlength="500" '+(suggestions.length?`list="${id}-list"`:'')))+
   (suggestions.length?`<datalist id="${id}-list">${suggestions.map(value=>opt(value,value)).join('')}</datalist>`:'')
 }).join('')
}
function fieldsMarkup(g,s){
 if(!g.matchFields?.length)return ''
 const scores=g.matchResult?.type==='tokens'?`<div role="status">${tokenTotals(g,s.widgets).map(side=>e(side.label)+' · '+side.total).join(' / ')}</div>`:''
 return section('Результат на столе',matchFields(g,s)+scores)
}
export function widgetCounters(g,s,placement,visual=null){
 if(!s?.widgets)return ''
 const counters=(g.counters||[]).filter(c=>c.scope!=='player'&&(c.placement||'header')===placement)
 if(Array.isArray(visual?.counterOrder)){
  const priority=new Map(visual.counterOrder.map((id,index)=>[id,index]))
  counters.sort((a,b)=>(priority.get(a.id)??priority.size)-(priority.get(b.id)??priority.size))
 }
 return counters.length?`<div class="widget-grid">${counters.map(def=>counterMarkup(s,def,-1,visual)).join('')}</div>`:''
}
export function widgetPanels(g,s,placement='header'){
 if(!s?.widgets)return ''
 const counters=widgetCounters(g,s,placement)
 const group=counters?section('Счётчики',counters):''
 if(placement==='ledger')return group
 return group+phaseMarkup(g,s.widgets)+ruleMarkup(g,s.widgets)+auctionMarkup(g,s.widgets)+playerMarkup(g,s)+fieldsMarkup(g,s)
}

const portraits={
 detective:'M25 76 10 84 4 98h92L88 84 72 76 59 94 50 79 41 94zM32 56q-8 2-9 16t10 9l7-5m28-20q8 2 9 16t-10 9l-7-5M33 49l5 19 5 5h14l5-5 5-19M40 59l4-2m12 0 4 2m-15 5 5 5 5-5zm3 10 2 4 2-4M19 45q5-5 15-7l7-19 16-2 9 21q10 2 14 7-31 12-61 0zm15-7q14 4 32 0m-42 42 7 9 6-5m39-4-7 9-6-5',
 wolf:'M30 72 13 82 4 98h92L87 82 70 72 58 94 50 80 42 94zm0 0-8 13 13 2m35-15 8 13-13 2M25 43l3-25 17 17h10l17-17 3 25 7 12-10 2 4 6-14 1-7 12H45l-7-12-14-1 4-6-10-2zm9-15-1 12m33-12 1 12M34 50l10 3-4 4m26-7-10 3 4 4m-16 7 6 6 6-6zm-5-5 5 5m17-5-5 5M33 66l3 8m31-8-3 8'
}
function widgetBar(g,page,layout,tools,{table='Матч',middle='',stats=true,brandIcon='',log=copy(g,'log','Журнал')}={}){
 const tab=(id,label,path)=>btn('go',label,'','',path,page===id?'aria-current="page"':'')
 return `<header class="game-bar ${layout}-bar">
  ${btn('go','Игростол',brandIcon,'game-brand','','aria-label="Игростол · Мои игры"')}
  <nav aria-label="${e(g.name)}">${tab('game',table,'game/'+g.id)}${middle}${tab('journal',log,'journal/'+g.id)}${stats?tab('stats','Статистика','stats/'+g.id):''}</nav>
  <div class="${layout}-tools">${tools||ib('siteMenu','grid','Разделы')}</div>
  ${page==='game'?`<div class="widget-utilities" aria-label="Утилиты стола">${gameTools()}</div>`:''}
 </header>`
}
function posterBar(g,page,s){
 return widgetBar(g,page,'poster',page==='game'&&s?widgetCounters(g,s,'header',g.visual)+ib('siteMenu','grid','Разделы'):'')
}
function posterRoles(g,s,side){
 const seats=s.widgets.seats.map((seat,index)=>({seat,index})).filter(({seat})=>side.roles.includes(seat.actor))
 return seats.length?seats.map(({seat,index})=>`<li><span>${e(g.roster.find(row=>row.id===seat.actor)?.name||'Игрок')}</span><strong>${e(nameOf(seat,index))}</strong></li>`).join(''):'<li>Роли не назначены</li>'
}
function posterSide(g,s,side,total){
 const portrait=Object.hasOwn(portraits,g.visual.sideMarks?.[side.id])?portraits[g.visual.sideMarks[side.id]]:''
 const fields=side.fields.map(id=>{
  const def=g.matchFields.find(field=>field.id===id),icon=g.visual.fieldIcons?.[id]
  return `<label class="poster-token"><span>${e(g.visual.fieldLabels?.[id]||def.label)}</span><span class="poster-token__value">
   <input type="number" step="1" ${def.min==null?'':`min="${def.min}"`} name="widget-field-${e(id)}" aria-label="${e(def.label)}"
   data-widget-field="${e(id)}" value="${e(s.widgets.fields[id])}">${icon?i(icon,28):''}</span></label>`
 }).join('')
 return `<section class="poster-side" data-poster-side="${e(side.id)}"><h2>${e(side.label)}</h2>
  ${portrait?`<svg class="poster-portrait" viewBox="0 12 100 88" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${portrait}"/></svg>`:''}
  <ul class="poster-roles">${posterRoles(g,s,side)}</ul>
  <div class="poster-tokens">${fields}</div><p class="poster-total" aria-live="polite">Всего жетонов · ${total}</p>
 </section>`
}
function posterTable(g,s){
 const file=ctx.db.matches.filter(m=>m.game===g.id).length+1
 const totals=s?.widgets?tokenTotals(g,s.widgets):[]
 return posterBar(g,'game',s)+`<section class="poster-table">
  <header class="poster-title"><h1>${e(copy(g,'header',g.name))}</h1><span class="poster-file">Дело № ${file}</span></header>
  ${!s?.widgets?layoutSetup(g,ctx.db.drafts[draftKey(g.id)]):`<div class="poster-sides">${g.matchResult.sides.map((side,index)=>posterSide(g,s,side,totals[index].total)).join('')}</div>
  <div class="poster-actions">${btn('finishWidgetTable',copy(g,'save','Завершить партию'),'','primary')}</div>
  <details class="poster-controls"><summary>Распределение ролей и действия</summary>${playerMarkup(g,s)}
   ${btn('undoWidget','Отменить действие','undo','','',s.history.length?'':'disabled')}</details>`}
 </section>`
}
function cinemaBar(g,page,s){
 const label=copy(g,'draft',g.draft?.label||'Случайный драфт')
 const tools=page==='game'&&g.draft
  ? s?btn('widgetCommand',label,'shuffle','cinema-draft','draft'):
   btn('draftSetupAll',label,'shuffle','cinema-draft','','form="widget-setup"'):''
 return widgetBar(g,page,'cinema',tools,{log:'Журнал'})
}
function cinemaTable(g,s,def){
 const title=copy(g,'header',g.name)
 const tickets=s?.widgets?.seats.map((seat,index)=>{
  const actor=g.roster.find(row=>row.id===seat.actor)
  const character=seat.bot?'Бот':actor?.name.split(' · ')[0]||'Монстр не выбран'
  const head=`<h2><span>${e(nameOf(seat,index))}</span><small>${e(character)}</small></h2>`
  return `<article class="cinema-ticket"><div class="cinema-ticket__body">
   ${seat.bot?`<header>${head}</header>`:`<details class="cinema-ticket__casting"><summary title="Сменить монстра">${head}${i('down',16)}</summary>
    ${liveActor(g,s,seat,index,'Монстр')}${g.draft?.allowRerollOne?btn('draftLiveOne','Перебросить','shuffle','',index):''}
    ${actor?.note?`<p>${e(actor.note)}</p>`:''}</details>`}
   ${counterMarkup(s,def,index)}
  </div></article>`
 }).join('')
 return cinemaBar(g,'game',s)+`<section class="cinema-table">
  <header class="cinema-marquee"><h1>${e(title)}</h1></header>
  ${s?.widgets?`<div class="cinema-tickets" aria-label="Участники">${tickets}</div>
   <footer class="cinema-actions">${btn('finishWidgetTable',copy(g,'save','Завершить партию'),'','primary')}
    <div class="inline">${btn('undoWidget','Отменить действие','undo','','',s.history.length?'':'disabled')}${ib('siteMenu','grid','Разделы')}</div></footer>`:
   layoutSetup(g,ctx.db.drafts[draftKey(g.id)],true)}
 </section>`
}
function warrantBar(g,page){
 return widgetBar(g,page,'warrant','',{table:'Трекер',middle:btn('warrantRoles','Роли')})
}
function contractBar(g,page,s){
 const phase=s?.widgets?.phase
 return widgetBar(g,page,'contract',phase?`<strong class="contract-era">${e(g.phases.roundLabel)} ${phase.round} / ${g.phases.rounds}</strong>`:'')
}
function atlasBar(g,page,s){
 return widgetBar(g,page,'atlas',widgetCounters(g,s,'header',g.visual),{brandIcon:'dice'})
}
function storybookBar(g,page){
 return widgetBar(g,page,'storybook','',{table:'Стол'})
}
function marbleBar(g,page,s){
 const round=s?.widgets?.auction?.round
 return widgetBar(g,page,'marble',round?`<strong class="marble-round">Раунд ${round}</strong>`:'',{table:'Аукцион',brandIcon:'amphora'})
}
export function widgetReportBar(g,page,s){
 const layout=matchLayout(g)
 if(layout==='poster')return posterBar(g,page,s)
 if(layout==='cinema')return cinemaBar(g,page)
 if(layout==='warrant')return warrantBar(g,page)
 if(layout==='contract')return contractBar(g,page,s)
 if(layout==='atlas')return atlasBar(g,page)
 if(layout==='storybook')return storybookBar(g,page)
 if(layout==='marble-auction')return marbleBar(g,page,s)
 return ''
}
function publicRole(g,w,index){
 const role=g.roleDeal.roles.find(row=>row.id===w.roles?.assignments[index])
 return role&&(role.public||w.roles.revealed.includes(index))?role:null
}
function tableActions(g,s,layout){
 return `<footer class="${layout}-actions">${btn('finishWidgetTable',copy(g,'save','Завершить партию'),layout==='contract'?'seal':'','primary')}
  ${btn('undoWidget','Отменить действие','undo','','',s.history.length?'':'disabled')}</footer>`
}
function warrantRange(s,def,index){
 const counter=widgetCounter(s,def,index),value=counter.value>0?'+'+counter.value:counter.value
 const label=def.label+' · '+nameOf(s.widgets.seats[index],index)
 return `<details class="warrant-range"><summary>${i('target',23)}<span>Дальность</span>
  <output aria-live="polite" aria-label="${e(label)}">${value}</output>${i('down',16)}</summary>
  <div class="inline warrant-range__controls">${counterControls(s,def,index,counter,true)}</div></details>`
}
function warrantTable(g,s,health){
 const w=s?.widgets,range=g.counters.find(c=>c.id==='range')
 const remaining=g.counters.filter(c=>c.scope==='player'&&c!==health&&c!==range)
 const seats=w?.seats.map((seat,index)=>{
  const role=publicRole(g,w,index),eliminated=widgetCounter(s,health,index).value<=health.eliminateAt
  const name=nameOf(seat,index)
  return `<article class="warrant-card" ${eliminated?'data-eliminated="true"':''}><div class="warrant-sheet">
   <div class="warrant-emblem">${i(role?.public?'marshal-star':'warrant-hood',76)}</div>
   <h2>${e(name)} <span>· ${e(role?.name||'Скрытая роль')}</span></h2>
   <div class="warrant-values">${[health,...remaining].map(def=>counterMarkup(s,def,index,g.visual)).join('')}
    ${range?warrantRange(s,range,index):''}</div>
   ${eliminated?`<div class="warrant-out"><strong>Выбыл</strong>${!role?btn('revealWidgetRole','Раскрыть роль','eye','',index):''}</div>`:''}
  </div></article>`
 }).join('')
 return warrantBar(g,'game')+`<section class="warrant-table">
  <header class="warrant-heading"><h1>${e(copy(g,'header',g.name))}</h1>
   ${w?.roles?.next<w?.seats.length?btn('privateWidgetRoles','Раздать роли','lock','warrant-deal'):''}</header>
  ${w?`<div class="warrant-players" aria-label="Участники">${seats}</div>${tableActions(g,s,'warrant')}`:
   layoutSetup(g,ctx.db.drafts[draftKey(g.id)])}
 </section>`
}
const contractTotal=seat=>seat.scores.reduce((total,value)=>total+value,0)
function contractTable(g,s){
 const w=s?.widgets,p=w?.phase
 const sheets=w?.seats.map((seat,index)=>{
  const actor=g.roster.find(row=>row.id===seat.actor),icon=actor&&g.visual.roleIcons?.[actor.id]
  const name=nameOf(seat,index)
  return `<article class="contract-sheet">
   <details class="contract-casting"><summary title="Изменить роль">
    <h2>${icon?i(icon,30):''}${e(name)} <span>· ${e(actor?.name||'Роль не выбрана')}</span></h2>${i('down',17)}
   </summary>${liveActor(g,s,seat,index,'Роль')}</details>
   <div class="contract-fields">${scoreFields(g,seat,index)}</div>
   <div class="contract-total"><span>Итого</span><output aria-live="polite" aria-label="${e('Итого · '+name)}">${contractTotal(seat)}</output></div>
  </article>`
 })
 const others=w?.seats.slice(2).map((seat,index)=>`<span>${e(nameOf(seat,index+2))} <b>${contractTotal(seat)}</b></span>`).join('')
 return contractBar(g,'game',s)+`<section class="contract-table">
  <header class="contract-heading"><h1>${e(copy(g,'header',g.name))}</h1></header>
  ${w?`<section class="contract-phases" aria-label="Фазы эпохи">${phaseSteps(g.phases,p)}
   ${p.done?'<p role="status">Последняя фаза завершена.</p>':ib('widgetCommand','right','Следующая фаза','phase')}</section>
   <div class="contract-players" aria-label="Контракты участников">${sheets.slice(0,2).join('')}</div>
   ${others?`<details class="contract-pair"><summary><span>Ещё контракты</span>${others}${i('down',17)}</summary>
    <div class="contract-players">${sheets.slice(2).join('')}</div></details>`:''}
   ${tableActions(g,s,'contract')}`:
   layoutSetup(g,ctx.db.drafts[draftKey(g.id)])}
 </section>`
}
function atlasTable(g,s){
 const w=s?.widgets,count=sheetMarkCount(g)
 const sheets=w?.seats.map((seat,index)=>{
  const actor=g.roster.find(row=>row.id===seat.actor),name=nameOf(seat,index)
  const marks=Array.from({length:count},(_,cell)=>`<input type="checkbox" data-widget-mark="${index}:${cell}"
   aria-label="${e(name+' · отметка '+(cell+1))}" ${seat.marks?.includes(cell)?'checked':''}>`).join('')
  return `<article class="atlas-sheet">
   <details class="atlas-casting"><summary title="Изменить фракцию">
    <h2>${e(name)} <span>· ${e(actor?.name||'Фракция не выбрана')}</span></h2></summary>
    <div>${liveActor(g,s,seat,index,'Фракция')}
    ${g.draft?.allowRerollOne?btn('draftLiveOne','Перебросить','shuffle','',index):''}</div></details>
   <div class="atlas-sheet__body">
    ${count?`<fieldset class="atlas-marks"><legend>Отметки</legend><div>${marks}</div></fieldset>`:''}
    <div class="atlas-points">${i('aether-gate',50)}${scoreFields(g,seat,index,g.scores.length===1?['Итого']:g.scores)}</div>
   </div>
   ${actor?.note?`<p class="atlas-trait"><strong>Особенность</strong> ${e(actor.note)}</p>`:''}
  </article>`
 }).join('')
 const deal=g.draft?w?btn('widgetCommand',g.draft.label,'dice','atlas-draft','draft'):
  btn('draftSetupAll',g.draft.label,'dice','atlas-draft','','form="widget-setup"'):''
 return atlasBar(g,'game',s)+`<section class="atlas-table">
  <header class="atlas-heading"><h1>${e(copy(g,'header',g.name))}</h1>${g.visual.edition?`<span>Компаньон<br>${e(g.visual.edition)}</span>`:''}</header>
  ${deal?`<div class="atlas-tools-row">${deal}</div>`:''}
  ${w?`<div class="atlas-players" aria-label="Планшеты участников">${sheets}</div>${tableActions(g,s,'atlas')}`:
   layoutSetup(g,ctx.db.drafts[draftKey(g.id)],Boolean(deal))}
 </section>`
}
const suitLine=()=>`<div class="storybook-suits" aria-hidden="true">${['spade','heart','club','diamond'].map(name=>i(name,16)).join('')}</div>`
function storybookTable(g,s){
 const w=s?.widgets
 return storybookBar(g,'game')+`<div class="storybook-binding"><section class="storybook-page">
  <div class="storybook-corners" aria-hidden="true">${['cards','pocket-watch','pocket-watch','keyhole'].map(icon=>`<span>${i(icon,31)}</span>`).join('')}</div>
  <div class="storybook-margins" aria-hidden="true">${suitLine()}${suitLine()}</div>
  ${suitLine()}<header class="storybook-title"><h1>${e(copy(g,'header',g.name))}</h1></header>
  ${w?`<section class="storybook-rulebook" aria-label="Активные правила">
    <div class="storybook-rules">${ruleCards(g,w,true)}</div>
    ${btn('widgetCommand','Сброс к базе','undo','storybook-reset','reset-rules')}
   </section>
   <form id="storybook-result">
    <div class="storybook-outcome">${select('Победитель','winner',opt('','Выберите игрока',w.winner==null)+
     w.seats.map((seat,index)=>opt(index,nameOf(seat,index),index===w.winner)).join(''),'required aria-label="Победитель" data-widget-winner')}
     ${matchFields(g,s,true)}</div>
    ${submit(copy(g,'save','Записать партию'))}
   </form>`:
   layoutSetup(g,ctx.db.drafts[draftKey(g.id)])}
  ${suitLine()}
 </section></div>${w?`<div class="storybook-actions inline">${btn('undoWidget','Отменить действие','undo','','',s.history.length?'':'disabled')}${ib('gameUtilities','dice','Утилиты')}</div>`:''}`
}
const marbleChip=seat=>`<span class="marble-chip" aria-hidden="true" ${seat?`style="--seat-color:${e(seat.color)}"`:''}></span>`
function marbleTable(g,s,def){
 const w=s?.widgets
 const gods=w?auctionEntries(g,w).map(({god,seat,name,player,amount,less,more})=>`<li class="marble-bid" data-auction-god="${e(god.id)}">
  <details id="marble-god-${e(god.id)}">
   <summary><span class="marble-god">${i(g.visual.godIcons?.[god.id],35)}${e(god.name)}</span>
    <span class="marble-pledge">${god.fixedLast?'Без ставки':`Ставка ${amount}`}${name?` <span>· ${e(name)}</span>`:''}</span>
    ${marbleChip(seat)}</summary>
   <div class="marble-editor">${player}${god.fixedLast?'':`<div class="inline widget-buttons">${less}${more}</div>`}</div>
  </details></li>`).join(''):''
 const metropolises=w?.seats.map((seat,index)=>{
  const counter=widgetCounter(s,def,index),{value,goal,max}=counter,name=nameOf(seat,index)
  return `<details class="marble-city" id="marble-city-${index}">
   <summary><span>${marbleChip(seat)}${e(name)}</span>
    <output aria-live="polite" aria-label="${e(def.label+' · '+name)}">${value} / ${goal??max}</output></summary>
   <div class="marble-city__controls">${goal&&value>=goal?'<small>Цель достигнута</small>':''}
    <div class="inline widget-buttons">${counterControls(s,def,index,counter,true)}</div></div>
  </details>`
 }).join('')
 return marbleBar(g,'game',s)+`<section class="marble-table">
  <header class="marble-heading"><h1>${e(copy(g,'header',g.name))}</h1>
   ${w?btn('widgetCommand','Перемешать богов','shuffle','marble-shuffle','auction-round','title="Новый раунд · сбросить текущие ставки"'):''}</header>
  ${w?`<div class="marble-board">
   <ol class="marble-auction" aria-label="Порядок богов и ставки">${gods}</ol>
   <aside class="marble-metros"><h2>${e(def.label)}</h2>${metropolises}</aside>
  </div>${tableActions(g,s,'marble')}`:layoutSetup(g,ctx.db.drafts[draftKey(g.id)])}
 </section>`
}
export function widgetTable(game){
 const s=ctx.db.trackers[game.id],journal=btn('go','Журнал','book','','journal/'+game.id)+btn('go','Статистика','chart','','stats/'+game.id)
 const layout=matchLayout(game)
 if(layout==='poster'&&game.matchResult?.type==='tokens')return posterTable(game,s)
 if(layout==='cinema'){
  const def=game.counters?.find(c=>c.scope==='player'&&c.id===game.matchResult?.counter)
  if(def)return cinemaTable(game,s,def)
 }
 if(layout==='warrant'&&game.roleDeal){
  const health=game.counters?.find(c=>c.scope==='player'&&c.id===game.roleDeal.healthCounter)
  if(health)return warrantTable(game,s,health)
 }
 if(layout==='contract'&&game.phases&&game.scores.length)return contractTable(game,s)
 if(layout==='atlas')return atlasTable(game,s)
 if(layout==='storybook'&&game.matchResult?.type==='manual'&&game.liveRules?.length)return storybookTable(game,s)
 if(layout==='marble-auction'&&game.auction){
  const def=game.counters?.find(c=>c.scope==='player'&&c.id===game.matchResult?.counter)
  if(def)return marbleTable(game,s,def)
 }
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
function cinemaMissingName(form){
 if(matchLayout(ctx.game)!=='cinema')return false
 const missing=[...form.querySelectorAll('input[name^="widget-name-"]:not(:disabled)')].find(input=>!input.value.trim())
 if(!missing)return false
 notify('Укажите имя каждого игрока, чтобы начать партию.',true)
 missing.focus()
 return true
}
document.addEventListener('invalid',ev=>{
 const form=ev.target.form
 if(form?.id==='widget-setup'&&ev.target.name.startsWith('widget-name-')&&cinemaMissingName(form))ev.preventDefault()
},true)
document.addEventListener('submit',guard(async ev=>{
 const form=ev.target
 if(form.id==='storybook-result'){
  ev.preventDefault()
  if(!form.reportValidity())return
  return finishTable(Number(new FormData(form).get('winner')))
 }
 if(form.id!=='widget-setup')return
 ev.preventDefault()
 if(cinemaMissingName(form))return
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
 const form=button.form||button.closest('form'),game=ctx.game,count=countOf(form),fd=new FormData(form)
 const boxes=readWidgetBoxes(game,fd),players=readWidgetSeats(fd,count)
 const results=draftActors(game,count,boxes,players.map(p=>p.actor),slot)
 for(const [i,id] of results.entries())form.elements['widget-actor-'+i].value=id
 form.dispatchEvent(new Event('input',{bubbles:true}))
 if(slot===null)cinemaMissingName(form)
}
function privateRoles(show=false){
 const s=session(),w=s.widgets,idx=w.roles.next,seat=w.seats[idx]
 if(!seat){modal('Раздача завершена','<p>Все роли розданы.</p>');return}
 const role=show?ctx.game.roleDeal.roles.find(row=>row.id===w.roles.assignments[idx]):null
 modal('Тайная раздача ролей',role?`<p id="private-role">${e(seat.name)} · <strong>${e(role.name)}</strong></p>${btn('passWidgetRole','Скрыть и передать дальше','right','primary')}`:
  `<p>Передайте устройство игроку ${idx+1} · ${e(seat.name)}.</p>${btn('showWidgetRole','Показать роль','eye','primary')}`)
}
function warrantRoles(){
 const g=ctx.game,w=session()?.widgets
 if(w?.roles&&w.roles.next<w.seats.length)return privateRoles()
 if(!w?.roles)return modal('Роли партии','<p>Тайная раздача начнётся после создания партии.</p>'+
  `<ul>${g.roleDeal.roles.map(role=>`<li>${e(role.name)}</li>`).join('')}</ul>`)
 modal('Роли партии',`<ul>${w.seats.map((seat,index)=>`<li>${e(nameOf(seat,index))} · ${e(publicRole(g,w,index)?.name||'Скрытая роль')}</li>`).join('')}</ul>`)
}
function finishTable(selectedWinner=null){
 const g=ctx.game,s=session(),w=s.widgets,rule=g.matchResult||{type:'manual'}
 modal('Итоги партии',field('Дата','date',today(),'date','required')+
  (rule.type==='side'?select('Победившая сторона','side',opt('','Выберите сторону')+rule.sides.map(side=>opt(side.id,side.label)).join(''),'required'):
   selectedWinner==null&&(rule.type==='manual'||rule.chooseWinner)?select('Победитель','winner',opt('','Выберите игрока')+w.seats.map((p,i)=>opt(i,nameOf(p,i))).join(''),'required'):'')+
  '<label>Заметка<textarea name="note" maxlength="1000" rows="3"></textarea></label>'+submit('Записать в журнал')+
  btn('abandonWidgetTable','Завершить без записи','trash','danger'),fd=>{
  const resolved=resultForWidgets(g,s,{side:fd.get('side'),winner:selectedWinner??(fd.has('winner')?Number(fd.get('winner')):undefined)})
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
 draftLiveOne:key=>{
  const seat=Number(key),apply=()=>command('draft',{seat})
  if(matchLayout(ctx.game)==='cinema'&&session()?.widgets?.seats[seat]?.actor)
   return confirmAction('Перебросить монстра?','Текущий монстр этого игрока будет заменён.','Перебросить',apply)
  return apply()
 },
 widgetStep:key=>{const [id,seat,step]=key.split(':');return command('counter',{id,seat:Number(seat),step:Number(step)})},
 ruleStep:key=>{const [id,step]=key.split(':');return command('rule',{id,step:Number(step)})},
 bidStep:key=>{const [id,step]=key.split(':');return command('bid-step',{id,step:Number(step)})},
 widgetCommand:type=>{
  if(type==='draft'&&matchLayout(ctx.game)==='cinema')
   return confirmAction('Перебросить всех монстров?','Текущий выбор монстров будет заменён.','Перебросить',()=>command(type))
  if(type==='auction-round'&&Object.keys(session()?.widgets?.auction?.bids||{}).length)
   return confirmAction('Начать новый раунд?','Текущие ставки будут сброшены.','Начать раунд',()=>command(type))
  return command(type)
 },undoWidget:()=>saveWidget(undoWidget),
 privateWidgetRoles:()=>privateRoles(),showWidgetRole:()=>privateRoles(true),warrantRoles,
 passWidgetRole:async()=>{const shown=$('#private-role');if(shown)shown.textContent='';await command('role-next',{},true);privateRoles()},
 revealWidgetRole:key=>confirmAction('Раскрыть роль?','Роль будет видна всем участникам.','Раскрыть',()=>command('role-reveal',{seat:Number(key)})),
 finishWidgetTable:()=>finishTable(),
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
 if(data.widgetMark){const [seat,index]=data.widgetMark.split(':').map(Number);edit={type:'sheet-mark',seat,index,value:ev.target.checked}}
 if(data.widgetWinner!=null)edit={type:'winner',value:value===''?null:Number(value)}
 if(edit){
  const before=session()
  try{
   return persistTableInput(ctx.db.sessions[ctx.id]?'sessions':'trackers',ctx.id,applyWidget(ctx.game,before,edit))
  }catch(err){
   if(edit.type==='seat-actor')ev.target.value=before.widgets.seats[edit.seat].actor
   throw err
  }
 }
}))

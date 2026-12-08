import {cardFor,shuffle,uniform,undo} from './decks.js'
import {scored} from './records.js'
import {clampCounter,readCounter,counterSteps,initialCounters,tableCounters,tableReadings,setCounterReading} from './counters.js'
export {counterSteps} from './counters.js'

const check=(valid,message)=>{if(!valid)throw Error(message)}
const defaults=(rows,key)=>Object.fromEntries((rows||[]).map(row=>[row.id,row[key]]))
const direction=value=>value===1||value===-1
const playersOf=session=>session.widgets?.seats.length?session.widgets.seats.filter(seat=>!seat.bot).length:session.players
export const colors=['#c94c44','#467bd4','#368e5c','#bc831e','#9258af','#888f9b','#44a5a4']
export const maxSheetMarks=16
export function sheetMarkCount(game){
 const count=game.visual?.sheetMarks
 return Number.isSafeInteger(count)&&count>0&&count<=maxSheetMarks?count:0
}

export function progressionBoxes(game,through){
 const all=game.progression?.expansions||[],index=all.indexOf(through)
 return all.slice(0,index<0?1:index+1)
}
export const visibleRoster=(game,boxes=[])=>game.roster.filter(r=>!r.expansion||r.expansion==='base'||boxes.includes(r.expansion))
const draftKey=(rule,row)=>rule.uniqueBy?row?.[rule.uniqueBy]:row?.id
const uniqueDraft=rule=>Boolean(rule?.unique||rule?.uniqueBy)
export function validateDraftSeats(game,seats){
 const rule=game.draft
 if(!uniqueDraft(rule))return
 const keys=seats.filter(seat=>!seat.bot).map(seat=>draftKey(rule,game.roster.find(row=>row.id===seat.actor))).filter(Boolean)
 check(new Set(keys).size===keys.length,rule.uniqueBy==='faction'?'Выберите разные фракции':'Выберите разных персонажей')
}
export function draftActors(game,count,boxes,current=[],slot=null,random){
 const rule=game.draft,roster=visibleRoster(game,boxes).filter(r=>count!==1||r.id!==rule?.soloBot?.exclude)
 check(rule&&Number.isSafeInteger(count)&&count>=1,'Для этой игры нужен состав драфта')
 const identity=row=>draftKey(rule,row),unique=uniqueDraft(rule)
 const picks=Array.from({length:count},(_,i)=>current[i]||'')
 if(slot!=null){
  check(rule.allowRerollOne&&Number.isInteger(slot)&&slot>=0&&slot<count,'Выберите игрока для переброса')
  const used=new Set(picks.filter((_,i)=>i!==slot).map(id=>identity(roster.find(r=>r.id===id))).filter(Boolean))
  const pool=roster.filter(r=>r.id!==picks[slot]&&(!unique||!used.has(identity(r))))
  check(pool.length,'Нет свободного варианта для переброса')
  picks[slot]=pool[uniform(pool.length,random)].id
  return picks
 }
 const pool=new Map()
 for(const row of roster){
  const name=identity(row)
  if(!pool.has(name))pool.set(name,[])
  pool.get(name).push(row.id)
 }
 const groups=[...pool.values()]
 check(groups.length&&(!unique||groups.length>=count),'В выбранных коробках не хватает вариантов драфта')
 const selected=unique?shuffle(groups,random).slice(0,count):Array.from({length:count},()=>groups[uniform(groups.length,random)])
 return selected.map(group=>group[uniform(group.length,random)])
}
export function dealRoles(config,count,random){
 const counts=config?.counts[count]
 check(counts&&Object.values(counts).reduce((sum,n)=>sum+n,0)===count,'Нет состава ролей для такого числа игроков')
 return shuffle(config.roles.flatMap(role=>Array.from({length:counts[role.id]||0},()=>role.id)),random)
}
export function initialWidgets(game,rows,random){
 const bot=rows.length===1?game.draft?.soloBot:null
 const seats=(bot?[...rows,{name:bot.name,actor:bot.id,bot:true}]:rows).map((row,i)=>({
  name:String(row.name||'').trim(),actor:row.actor||'',color:/^#[0-9a-f]{6}$/i.test(row.color)?row.color:colors[i%colors.length],
  bot:row.bot===true,counters:defaults(game.counters?.filter(c=>c.scope==='player'),'initial'),scores:(game.scores||[]).map(()=>0)
 }))
 const order=(game.auction?.gods||[]).slice().sort((a,b)=>Number(Boolean(a.fixedLast))-Number(Boolean(b.fixedLast))).map(god=>god.id)
 return {seats,counters:initialCounters(tableCounters(game)),rules:defaults(game.liveRules,'default'),
  fields:Object.fromEntries((game.matchFields||[]).map(f=>[f.id,f.type==='number'?Math.max(0,f.min||0):''])),
  ...(game.phases?{phase:{round:1,step:0,done:false}}:{}),
  ...(game.auction?{auction:{round:1,order,bids:{}}}:{}),
  ...(game.roleDeal?{roles:{assignments:dealRoles(game.roleDeal,rows.length,random),revealed:[],next:0}}:{})}
}
export function makeWidgetSession(game,rows,expansions=[],random){
 check(rows.length>=game.players.min&&rows.length<=game.players.max,'Проверьте число участников')
 validateDraftSeats(game,rows)
 if(rows.length===1&&game.draft?.soloBot?.exclude)check(rows[0].actor!==game.draft.soloBot.exclude,'Выберите другого персонажа для партии против бота')
 return {kind:'widgets',game:game.id,players:rows.length,expansions:['base',...expansions.filter(id=>id!=='base')],
  boxes:game.expansions.filter(box=>box.id!=='base'&&expansions.includes(box.id)).map(box=>box.name),widgets:initialWidgets(game,rows,random),history:[]}
}
const opened=(session,deck)=>cardFor(session,session.decks?.find(d=>d.id===deck)?.open)
export function counterMax(session,def){
 const cap=def.cardLimit&&opened(session,def.cardLimit.deck)?.[def.cardLimit.field]
 return typeof cap==='number'?Math.max(def.min,Math.min(def.max??cap,cap)):def.max
}
export function widgetCounter(session,def,seat){
 const counters=def.scope==='player'?session.widgets?.seats[seat]?.counters:tableReadings(session)
 const max=counterMax(session,def)
 const value=readCounter(counters,def,max)
 const danger=def.dangerAt!=null&&value>=def.dangerAt||Boolean(def.cardLimit&&max!=null&&value===max)
 return {value,max,danger,alert:danger||def.warnAt!=null&&value>=def.warnAt||def.warnBelow!=null&&value<=def.warnBelow,
  goal:def.goalByPlayers?.[playersOf(session)]}
}

function changeCounter(session,game,{id,seat,step}){
 const def=game.counters?.find(c=>c.id===id),entry=session.widgets?.seats[seat]
 check(def&&counterSteps(def).includes(step)&&(def.scope!=='player'||entry),'Неверная команда счётчика')
 const {value,max}=widgetCounter(session,def,seat)
 const next=clampCounter(def,value+step,max)
 if(value===next)return null
 return [def.label,next,setCounterReading(session.widgets,def,next,seat)]
}
function nextPhase(widgets,{phases}){
 const p=widgets.phase
 check(phases&&p,'Фазы недоступны')
 if(p.done)return null
 if(p.step+1<phases.steps.length)p.step++
 else if(p.round<phases.rounds){p.round++;p.step=0}
 else p.done=true
 return [phases.roundLabel,p.done?'Завершено':p.round+' · '+phases.steps[p.step]]
}
function changeRule(widgets,{liveRules},command){
 if(command.type==='reset-rules'){
  check(liveRules?.length,'Активные правила недоступны')
  widgets.rules=defaults(liveRules,'default')
  return ['Активные правила','Сброс к базовым значениям']
 }
 const rule=liveRules?.find(r=>r.id===command.id)
 check(rule&&direction(command.step),'Выберите правило')
 const current=rule.values.indexOf(widgets.rules[rule.id]),index=Math.max(0,Math.min(rule.values.length-1,current+command.step))
 if(index===current)return null
 widgets.rules[rule.id]=rule.values[index]
 return [rule.label,rule.values[index]]
}
function changeAuction(widgets,{auction},command,random){
 const state=widgets.auction,god=auction?.gods.find(g=>g.id===command.id)
 check(auction&&state,'Аукцион недоступен')
 if(command.type==='auction-round'){
  state.order=[...shuffle(auction.gods.filter(g=>!g.fixedLast).map(g=>g.id),random),...auction.gods.filter(g=>g.fixedLast).map(g=>g.id)]
  state.bids={};state.round++
  return ['Аукцион','Раунд '+state.round]
 }
 check(god,'Выберите бога')
 if(command.type==='bid-seat'){
  if(command.seat===null){delete state.bids[god.id];return [god.name,'Ставка снята']}
  check(Number.isInteger(command.seat)&&widgets.seats[command.seat],'Выберите игрока')
  for(const id of state.order)if(id!==god.id&&state.bids[id]?.seat===command.seat)delete state.bids[id]
  const prev=state.bids[god.id]
  state.bids[god.id]={seat:command.seat,value:god.fixedLast?0:prev?.seat===command.seat?prev.value:1}
  return [god.name,widgets.seats[command.seat].name]
 }
 check(state.bids[god.id]&&!god.fixedLast&&direction(command.step),'Ставка недоступна')
 const bet=state.bids[god.id],amount=Math.max(1,Math.min(Number.MAX_SAFE_INTEGER,bet.value+command.step))
 if(amount===bet.value)return null
 bet.value=amount
 return [god.name,amount]
}
function changeRoles(widgets,game,command){
 const roles=widgets.roles
 check(game.roleDeal&&roles,'Раздача ролей недоступна')
 if(command.type==='role-next'){
  if(roles.next>=roles.assignments.length)return null
  roles.next++
  return ['Передача устройства',roles.next]
 }
 const seat=widgets.seats[command.seat],def=game.counters?.find(c=>c.id===game.roleDeal.healthCounter)
 check(seat&&(!def||seat.counters[def.id]<=def.eliminateAt),'Раскрыть роль можно после выбывания')
 if(roles.revealed.includes(command.seat))return null
 roles.revealed.push(command.seat)
 return ['Раскрыта роль',seat.name]
}
function changeRecords(widgets,session,game,command,random){
 const seats=widgets.seats,seat=seats[command.seat]
 if(command.type==='draft'){
  const count=playersOf(session)
  const actors=draftActors(game,count,session.expansions??[],seats.map(row=>row.actor),command.seat??null,random)
  actors.forEach((id,i)=>{seats[i].actor=id})
  return [game.draft.label,command.seat==null?'Все игроки':seats[command.seat].name]
 }
 if(command.type==='seat-actor'){
  const row=visibleRoster(game,session.expansions).find(r=>r.id===command.value)
  check(seat&&!seat.bot&&(!command.value||row),'Персонаж недоступен в выбранных коробках')
  if(playersOf(session)===1&&game.draft?.soloBot?.exclude)check(row?.id!==game.draft.soloBot.exclude,'Выберите другого персонажа для партии против бота')
  if(seat.actor===command.value)return null
  if(row&&uniqueDraft(game.draft)){
   const rule=game.draft,key=draftKey(rule,row)
   const taken=seats.some((other,i)=>i!==command.seat&&!other.bot&&draftKey(rule,game.roster.find(r=>r.id===other.actor))===key)
   check(!taken,rule.uniqueBy==='faction'?'Эта фракция уже выбрана':'Этот персонаж уже выбран')
  }
  seat.actor=command.value
  return ['Участник',row?.name||'Персонаж снят']
 }
 if(command.type==='score'){
  const label=game.scores[command.index]
  check(label&&seat&&Number.isSafeInteger(command.value),'Введите целое число очков')
  if(seat.scores[command.index]===command.value)return null
  seat.scores[command.index]=command.value
  return [label,command.value]
 }
 if(command.type==='sheet-mark'){
  const {index,value}=command
  check(seat&&Number.isSafeInteger(index)&&index>=0&&index<sheetMarkCount(game)&&typeof value==='boolean','Отметка недоступна')
  const marks=seat.marks||[]
  if(marks.includes(index)===value)return null
  seat.marks=value?[...marks,index]:marks.filter(mark=>mark!==index)
  return ['Отметка · '+seat.name,value?'Поставлена':'Снята']
 }
 if(command.type==='winner'){
  const {value}=command
  check(game.matchResult?.type==='manual'&&(value===null||Number.isSafeInteger(value)&&value>=0&&value<seats.length),'Выберите победителя')
  if((widgets.winner??null)===value)return null
  widgets.winner=value
  return ['Победитель',value===null?'Выбор снят':seats[value].name]
 }
 const field=game.matchFields?.find(f=>f.id===command.id),value=command.value
 check(field&&(field.type==='number'?Number.isSafeInteger(value)&&(field.min==null||value>=field.min):typeof value==='string'&&value.length<=500),'Проверьте значение поля')
 if(widgets.fields[field.id]===value)return null
 widgets.fields[field.id]=value
 return [field.label,value]
}
export function applyWidget(game,session,command,random){
 const type=command.type
 const widgets=type==='counter'?session.widgets:structuredClone(session.widgets)
 const info=type==='counter'?changeCounter(session,game,command):
  type==='phase'?nextPhase(widgets,game):['rule','reset-rules'].includes(type)?changeRule(widgets,game,command):
  ['auction-round','bid-seat','bid-step'].includes(type)?changeAuction(widgets,game,command,random):
  ['role-next','role-reveal'].includes(type)?changeRoles(widgets,game,command):
  ['draft','seat-actor','score','match-field','sheet-mark','winner'].includes(type)?changeRecords(widgets,session,game,command,random):null
 if(!info)return session
 const [label,value,next=widgets]=info
 const entry={command:'widget',beforeTable:{field:'widgets',value:session.widgets},events:[{kind:'counter',label,value}]}
 if(session.selected)entry.deck=session.selected
 return {...session,widgets:next,history:[...session.history,entry]}
}
export function undoWidget(session){
 if(session.decks)return undo(session)
 const last=session.history.at(-1)
 return last?{...session,widgets:last.beforeTable.value,history:session.history.slice(0,-1)}:session
}
export function syncCardWidgets(game,before,after){
 if(!before?.widgets||!after?.widgets||after.history.length<=before.history.length)return after
 const last=after.history.at(-1),affected=(game.counters||[]).filter(c=>c.cardLimit?.reset&&
  last.events.some(event=>event.kind==='draw'&&(event.deck||last.deck)===c.cardLimit.deck))
 if(!affected.length)return after
 const counters={...after.widgets.counters}
 for(const def of affected)counters[def.id]=def.initial
 return {...after,widgets:{...after.widgets,counters},history:[...after.history.slice(0,-1),{...last,beforeWidgets:before.widgets}]}
}

export function tokenTotals(game,widgets){
 return (game.matchResult?.sides||[]).map(side=>({...side,total:side.fields.reduce((n,id)=>n+widgets.fields[id],0)}))
}
export function resolveWidgetSide(game,fields,selected){
 const rule=game.matchResult
 if(rule?.type==='tokens'){
  const scores=tokenTotals(game,{fields})
  return [...scores].sort((a,b)=>b.total-a.total||Number(b.id===rule.tie)-Number(a.id===rule.tie))[0]
 }
 if(rule?.type==='side'){
  const side=rule.sides.find(row=>row.id===selected)
  check(side,'Укажите победившую сторону')
  return side
 }
}
const seatDefinition=(game,seat)=>seat.bot?game.draft?.soloBot:game.roster.find(row=>row.id===seat.actor)
export function resultForWidgets(game,session,selection={}){
 const w=session.widgets,rule=game.matchResult||{type:'manual'}
 const counter=game.counters?.find(c=>c.id===rule.counter)
 const labels=counter?[counter.label]:rule.type==='points'?game.scores:[]
 for(const def of game.matchFields||[])if(def.required)check(String(w.fields[def.id]).trim()!=='','Заполните поле «'+def.label+'»')
 const seats=w.seats.map((seat,i)=>{
  const role=w.roles?.assignments[i],definition=role?game.roleDeal.roles.find(r=>r.id===role):seatDefinition(game,seat)
  if(rule.requireActor)check(definition,'Укажите роль или персонажа каждого участника')
  const hp=game.roleDeal&&game.counters?.find(c=>c.id===game.roleDeal.healthCounter)
  return {name:seat.name,actor:definition?.name||'',source:definition?.source||'',color:seat.color,role:role||seat.actor,
   win:i===selection.winner,points:counter?[widgetCounter(session,counter,i).value]:rule.type==='points'?seat.scores:[],
   ...(hp?{survived:widgetCounter(session,hp,i).value>hp.eliminateAt}:{})}
 })
 for(const row of game.roster){
  const count=seats.filter(seat=>seat.role===row.id).length
  check((row.minSeats==null||count>=row.minSeats)&&(row.maxSeats==null||count<=row.maxSeats),'Проверьте распределение ролей: '+row.name)
 }
 validateDraftSeats(game,w.seats)
 const side=resolveWidgetSide(game,w.fields,selection.side)
 if(side)for(const p of seats)p.win=side.roles.includes(p.role)
 const manual=rule.type==='manual'||rule.chooseWinner
 const players=labels.length?scored(seats).map((p,i)=>manual?{...p,win:seats[i].win}:p):seats
 check(players.some(p=>p.win),'Отметьте победителя')
 return {players,labels,tableFields:(game.matchFields||[]).map(def=>({id:def.id,label:def.label,value:w.fields[def.id]})),
  ...(side?{tableSide:side.label}:{}),summary:[...(game.counters||[]).filter(c=>c.scope!=='player').map(def=>({label:def.label,value:widgetCounter(session,def).value})),
   ...(game.phases?[{label:game.phases.roundLabel,value:w.phase.round}]:[]),...(w.auction?[{label:'Раунд аукциона',value:w.auction.round}]:[])]}
}

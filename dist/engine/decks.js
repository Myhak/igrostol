import {setupRules,limit,validPick,normalizeCard} from './config.js'
import {tableCounters,tableReadings,legacyCounter,clampCounter,readCounter,counterWidgets,initialCounters,
 migrateCounterSession,setCounterReading} from './counters.js'
// Pure session transitions. A physical copy has its own integer key.
// The last array element is the top of the stack.
const check = (ok, message) => { if (!ok) throw new Error(message) }
const uint32 = () => globalThis.crypto.getRandomValues(new Uint32Array(1))[0]
export function uniform(bound, random = uint32) {
  check(Number.isInteger(bound) && bound > 0 && bound <= 2 ** 32, 'Неверный диапазон')
  const limit = 2 ** 32 - (2 ** 32 % bound)
  let n
  do { n = random() } while (n >= limit)
  return n % bound
}
export function shuffle(items, random) {
  const result = [...items]
  for (let i = result.length - 1; i > 0; --i) {
    const j = uniform(i + 1, random)
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}
export const rollDice=(count,sides,random)=>Array.from({length:count},()=>uniform(sides,random)+1)
export function rollCustomDice(def,count,random){
 check(Number.isInteger(count)&&count>=1&&count<=def.max,'Проверьте количество кубиков')
 const faces=rollDice(count,def.faces.length,random).map(value=>def.faces[value-1])
 return {faces,successes:faces.reduce((count,face)=>count+(face.success||0),0)}
}
export function scale(card, players) {
  return card.scaling?.type === 'per-player' ? card.scaling.text.replaceAll('{N}', String(players)) : null
}
export function createSession(game, options = {}, random) {
  const {players = game.players.min, expansions = [], active = game.decks.map(d => d.id), ordered = false} = options
  check(game.modules.includes('decks'), 'В игре нет модуля колод')
  const rules=setupRules(game,players,expansions,options.setupOptions)
  check(Number.isInteger(players) && players >= game.players.min && players <= limit(game,expansions), 'Проверьте число игроков')
  const enabled = new Set(['base', ...expansions])
  const cards = [], copies = [], decks = []
  for (const def of rules.decks.filter(d => active.includes(d.id))) {
    check(!decks.some(d => d.id === def.id), 'Повтор колоды')
    const pile = []
    for (const source of game.cards.filter(c => c.game === game.id && c.deck === def.id && enabled.has(c.expansion))) {
      const card=normalizeCard(source)
      check(Number.isSafeInteger(card.count) && card.count >= 0, 'Некорректное число копий')
      check(!cards.some(c => c.id === card.id), 'Повтор карты')
      const index = cards.push(structuredClone(card)) - 1
      for (let i = 0; i < card.count; ++i) pile.push(copies.push(index) - 1)
    }
    decks.push({...structuredClone(def), pile:ordered || def.ordered ? pile.reverse() : shuffle(pile,random), discard:[], open:null, choice:null})
  }
  check(decks.length, 'Выберите хотя бы одну колоду')
  const session={version:1,game:game.id,limits:rules.limits,setupOptions:rules.enabled,availableDecks:rules.decks.map(d=>d.id),players,expansions:[...enabled],cards,copies,decks,selected:decks[0].id,history:[]}
  session.limits.max=Math.min(session.limits.max,...decks.map(d=>d.maxPlayers||100))
  const counters=tableCounters(game)
  if(counters.length)session.widgets=counterWidgets(null,initialCounters(counters,options.counters??options.counterValues))
  if(game.dangerTrack)session.danger='blue'
  if(game.resultMode==='outer-rim'){
    session.fameGoal=[8,10,12].includes(options.fameGoal)?options.fameGoal:10
    session.seats=outerSeats(session).map((seat,index)=>({...seat,...seatIdentity(options.seats?.[index])}))
  }
  if(options.timers)session.timers=structuredClone(options.timers)
  return session
}
export const cardFor = (s, key) => key == null ? null : s.cards[s.copies[key]]
export const current = s => s.decks.find(d => d.id === s.selected)
export function select(s, id) {
  check(s.decks.some(d => d.id === id), 'Нет такой колоды')
  const {roundSheet,...state}=s
  return {...state,selected:id}
}
export function setPlayers(s,n) {
  check(Number.isInteger(n) && n >= s.limits.min && n <= s.limits.max,'Проверьте число игроков')
  return {...s,players:n}
}
export const dangerLevels={blue:'Синий',yellow:'Жёлтый',orange:'Оранжевый',red:'Красный'}
const counterDefinition=def=>def.initial==null?legacyCounter(def):def
export function counterValue(s,def){
  return readCounter(tableReadings(s),counterDefinition(def))
}
const rememberWidgets=s=>s.widgets??counterWidgets(null,{})
function tableChange(s,field,value,event){
  return {...s,[field]:value,history:[...s.history,{deck:s.selected,command:event.kind,beforeTable:{field,value:s[field]},events:[event]}]}
}
export function adjustCounter(s,def,direction){
  check(direction===1||direction===-1,'Неверное изменение счётчика')
  const old=counterValue(s,def)
  const value=clampCounter(def,old+direction*(def.step||1))
  return setCounter(s,def,value)
}
export function setCounter(s,def,value){
  def=counterDefinition(def)
  check(Number.isSafeInteger(value)&&value===clampCounter(def,value),'Проверьте пределы счётчика')
  if(value===counterValue(s,def))return s
  if(Object.hasOwn(s,'counterValues'))s=migrateCounterSession(s)
  return tableChange({...s,widgets:rememberWidgets(s)},'widgets',setCounterReading(s.widgets,def,value),{kind:'counter',label:def.label,value})
}
export function setDanger(s,level){
  check(Object.hasOwn(dangerLevels,level),'Неизвестный уровень опасности')
  return (s.danger||'blue')===level?s:tableChange(s,'danger',level,{kind:'danger',value:dangerLevels[level]})
}
export const outerFactions={hutt:'Хатты',empire:'Империя',rebel:'Повстанцы',syndicate:'Синдикат'}
export const reputationNames={[-1]:'Негативная',0:'Нейтральная',1:'Позитивная'}
const seatColors=['#9dcfea','#f4bc70','#9fd5a4','#e0a9d5']
const seatIdentity=seat=>!seat?{}:{name:String(seat.name||'').trim().slice(0,80),...(/^#[\da-f]{6}$/i.test(seat.color)?{color:seat.color}:{})}
export function outerSeats(s){
 return Array.from({length:s.players},(_,index)=>{
  const saved=s.seats?.[index]
  return {name:'',color:seatColors[index%seatColors.length],fame:saved?.fame??(index===0?Math.min(10,s.widgets?.counters.fame??s.counterValues?.fame??0):0),
   reputation:saved?.reputation||{},...seatIdentity(saved)}
 })
}
export function setOuterSeat(s,index,updates){
 const seats=outerSeats(s),seat=seats[index]
 check(seat&&Number.isInteger(index),'Выберите игрока')
 const next={...seat,...seatIdentity(updates.identity)}
 if(updates.fame!=null){
  check(Number.isInteger(updates.fame)&&updates.fame>=0&&updates.fame<=Math.max(10,s.fameGoal||10),'Проверьте значение славы')
  next.fame=updates.fame
 }
 if(updates.faction!=null){
  check(Object.hasOwn(outerFactions,updates.faction)&&[-1,0,1].includes(updates.reputation),'Проверьте значение репутации')
  next.reputation={...next.reputation,[updates.faction]:updates.reputation}
 }
 seats[index]=next
 const value=updates.faction!=null?outerFactions[updates.faction]+' · '+reputationNames[updates.reputation]:updates.fame!=null?'Слава · '+updates.fame:'Имя и цвет'
 return tableChange(s,'seats',seats,{kind:'counter',label:next.name||'Игрок '+(index+1),value})
}
export const influenceTracks={throne:'Железный трон',fiefdoms:'Вотчины',court:'Королевский двор'}
export function availableHouses(game,s){
 const expansion=s.expansions.includes('x1'),targaryen=expansion&&s.setupOptions?.includes('targaryen')
 return game.roster.filter(row=>(row.id!=='arryn'||expansion)&&(row.id!=='targaryen'||targaryen))
}
export function activeHouses(game,s){
 const houses=availableHouses(game,s),targaryen=s.setupOptions?.includes('targaryen')
 const actual=houses.filter(row=>s.houses?.includes(row.id))
 if(actual.length===s.players)return actual
 return targaryen?[...houses.filter(row=>row.id!=='targaryen').slice(0,s.players-1),houses.find(row=>row.id==='targaryen')].filter(Boolean):houses.slice(0,s.players)
}
export function setHouses(game,s,ids){
 const houses=availableHouses(game,s)
 check(ids.length===s.players&&new Set(ids).size===ids.length&&ids.every(id=>houses.some(row=>row.id===id)),
  'Отметьте ровно '+s.players+' активных домов')
 return tableChange(s,'houses',[...ids],{kind:'counter',label:'Активные дома',value:ids.map(id=>houses.find(row=>row.id===id).name).join(', ')})
}
export function influenceOrder(game,s,track){
 const ids=activeHouses(game,s).map(h=>h.id),saved=s.influence?.[track]||[]
 return [...saved.filter(id=>ids.includes(id)),...ids.filter(id=>!saved.includes(id))]
}
export function moveInfluence(game,s,track,index,step){
 check(Object.hasOwn(influenceTracks,track)&&[-1,1].includes(step),'Выберите трек и направление')
 const order=influenceOrder(game,s,track),other=index+step
 check(Number.isInteger(index)&&index>=0&&index<order.length&&other>=0&&other<order.length,'Дом уже в конце или начале списка')
 ;[order[index],order[other]]=[order[other],order[index]]
 return tableChange(s,'influence',{...s.influence,[track]:order},{kind:'counter',label:influenceTracks[track],value:order.map(id=>game.roster.find(h=>h.id===id).name).join(' → ')})
}
export function peekKeys(s,count){
 const {pile}=current(s)
 check(Number.isInteger(count)&&count>=1&&count<=Math.min(5,pile.length),'Укажите от 1 до 5 карт из стопки')
 return pile.slice(-count).reverse()
}
export function preparePick(s,random,rule=current(s).scenario.pick){
 const source=current(s)
 check(validPick(rule)&&source.open==null,'Сначала уберите открытую карту')
 check(source.pile.length+(source.finite?0:source.discard.length)>=rule.draw,'Для выбора не хватает карт')
 const recycled=source.finite?null:(source.pile.length<rule.draw?shuffle(source.discard,random):null)
 return {source,rule,recycled,keys:[...(recycled||[]),...source.pile].slice(-rule.draw).reverse()}
}
const beforeDeck=deck=>({pile:deck.pile,discard:deck.discard,open:deck.open,choice:deck.choice,
 ...(Object.hasOwn(deck,'exiled')?{exiled:deck.exiled}:{})})
function restoreDeck(deck,before){
 const restored={...deck,...before}
 if(!Object.hasOwn(before,'exiled'))delete restored.exiled
 return restored
}
// One press = one undo transaction. Sub-events remain visible in order.
// The pre-image only stores mutable fields of the affected deck, never card texts.
export function act(s, command, random) {
  if(command.reset&&Object.hasOwn(s,'counterValues'))s=migrateCounterSession(s)
  const original = current(s)
  const before = beforeDeck(original)
  const deck = {...original,pile:[...before.pile],discard:[...before.discard]}
  const events = []
  let widgets=s.widgets
  function mix(recycle) {
    if (recycle) {
      check(!deck.finite,'Эта колода закончилась. Сброс остаётся вне игры.')
      check(!deck.pile.length && deck.discard.length, 'Сброс пока нельзя вернуть')
      deck.pile = deck.discard
      deck.discard = []
    }
    check(deck.pile.length, 'Нет карт для перемешивания')
    deck.pile = shuffle(deck.pile,random)
    events.push({kind:'shuffle',recycle})
  }
  function put() {
    check(deck.open != null,'Сначала откройте карту')
    events.push({kind:'discard',key:deck.open,choice:deck.choice,players:s.players})
    deck.discard.push(deck.open)
    deck.open = null
    deck.choice = null
  }
  function resolveOpen() {
    if(deck.returnTo==='bottom'||deck.returnTo==='hold'){
      const key=deck.open
      check(key!=null,'Сначала откройте карту')
      if(deck.returnTo==='hold'){
        deck.exiled=[...(deck.exiled||[]),key]
        events.push({kind:'exile',key})
      }else{
        deck.pile.unshift(key)
        events.push({kind:'put-bottom',key})
      }
      deck.open=null;deck.choice=null
    }else put()
  }
  function take() {
    check(!deck.privatePick,'Эти карты выбирает капитан')
    check(!deck.manual,'Карты этой партии лежат на столе')
    check(!deck.holdLimit||(deck.exiled?.length||0)<deck.holdLimit,'Сначала завершите одну из активных карт')
    check(deck.open == null,'Сначала сбросьте открытую карту')
    if(command.tag){
      const matches=key=>cardFor(s,key)?.tags?.includes(command.tag)
      if(!deck.finite&&!deck.pile.some(matches)&&deck.discard.some(matches)){
        deck.pile=[...shuffle(deck.discard,random),...deck.pile];deck.discard=[];events.push({kind:'shuffle',recycle:true})
      }
      const index=deck.pile.findLastIndex(matches)
      check(index>=0,'Для этого места нет доступных карт')
      deck.open=deck.pile.splice(index,1)[0]
    }else{
      if(!deck.pile.length&&deck.discard.length)mix(true)
      check(deck.pile.length,'В колоде и сбросе нет карт')
      deck.open=deck.pile.pop()
    }
    events.push({kind:'draw',key:deck.open,players:s.players})
  }
  switch (command.type) {
    case 'draw': take(); break
    case 'leaveDungeon': check(deck.id==='dungeons'&&deck.returnTo==='hold','Нет активного подземелья'); put(); break
    case 'discard': resolveOpen(); break
    case 'next': resolveOpen(); take(); break
    case 'shuffle': check(!deck.ordered,'У этой колоды фиксированный порядок'); mix(!deck.pile.length); break
    case 'put-top':
    case 'put-bottom':
    case 'exile': {
      check(deck.open!=null,'Сначала откройте карту')
      const key=deck.open
      if(command.type==='put-top')deck.pile.push(key)
      else if(command.type==='put-bottom')deck.pile.unshift(key)
      else deck.exiled=[...(deck.exiled||[]),key]
      events.push({kind:command.type,key})
      deck.open=null;deck.choice=null
      break
    }
    case 'restore': {
      const {key,destination}=command
      check(deck.exiled?.includes(key)&&['discard','top','bottom'].includes(destination),'Выберите изъятую карту и место возврата')
      deck.exiled=deck.exiled.filter(value=>value!==key)
      if(destination==='discard')deck.discard.push(key)
      if(destination==='top')deck.pile.push(key)
      if(destination==='bottom')deck.pile.unshift(key)
      events.push({kind:'restore',key,destination})
      break
    }
    case 'peek': {
      const rows=command.rows,keys=peekKeys(s,rows.length)
      check(new Set(rows.map(row=>row.key)).size===keys.length&&rows.every(row=>keys.includes(row.key)&&['top','bottom','discard'].includes(row.destination)),'Список подсмотренных карт изменился')
      const to=destination=>rows.filter(row=>row.destination===destination).map(row=>row.key)
      deck.pile=[...to('bottom').reverse(),...deck.pile.slice(0,-keys.length),...to('top').reverse()]
      deck.discard.push(...to('discard').reverse())
      events.push({kind:'peek',cards:structuredClone(rows)})
      break
    }
    case 'pick': {
      const {plan,key,reset}=command,rule=plan?.rule
      check(!deck.holdLimit||(deck.exiled?.length||0)<deck.holdLimit,'Сначала завершите одну из активных карт')
      check(plan?.source===original&&validPick(rule)&&deck.open==null,'Колода изменилась. Откройте выбор заново')
      if(plan.recycled){
        check(plan.recycled.length===deck.discard.length&&new Set(plan.recycled).size===deck.discard.length&&plan.recycled.every(k=>deck.discard.includes(k)),'Некорректная стопка сброса')
        deck.pile=[...plan.recycled,...deck.pile];deck.discard=[]
      }
      const keys=deck.pile.splice(-rule.draw).reverse()
      check(keys.length===rule.draw&&keys.includes(key)&&keys.every((k,i)=>k===plan.keys[i]),'Выберите одну из открытых карт')
      const rest=keys.filter(k=>k!==key).reverse()
      if(rule.restTo==='discard')deck.discard.push(...rest);else deck.pile.unshift(...rest)
      deck.open=key
      if(reset){const def=counterDefinition(reset);widgets=setCounterReading(widgets,def,def.initial)}
      events.push({kind:'pick',keys,key,destination:rule.restTo}, {kind:'draw',key,players:s.players})
      break
    }
    case 'choose': {
      const i = command.index
      check(Number.isInteger(i) && !!cardFor(s,deck.open)?.choices?.[i], 'Нет такого варианта')
      check(i !== deck.choice, 'Вариант уже выбран')
      deck.choice = i
      events.push({kind:'choose',key:deck.open,choice:i})
      break
    }
    default: throw new Error('Неизвестное действие')
  }
  const changed=widgets!==s.widgets
  const extra=changed?{widgets}:{}
  const counterUndo=changed?{beforeWidgets:rememberWidgets(s)}:{}
  return {...s,...extra,decks:s.decks.map(d=>d===original?deck:d),
    history:[...s.history,{deck:deck.id,command:command.type,before,events,...counterUndo}]}
}
export function restoreExiled(s,deck,key,destination){
 check(s.decks.some(d=>d.id===deck),'Нет такой колоды')
 const result=act({...s,selected:deck},{type:'restore',key,destination})
 const history=result.history.slice(0,-1).concat({...result.history.at(-1),previousSelected:s.selected})
 return {...result,history,selected:s.selected}
}
export function commitPick(s,plan,key,reset){
 const next=act({...s,selected:plan.source.id},{type:'pick',plan,key,reset})
 if(s.selected===next.selected)return next
 const history=next.history.slice(0,-1).concat({...next.history.at(-1),previousSelected:s.selected})
 return {...next,history}
}
export function undo(s) {
  if(Object.hasOwn(s,'counterValues')||s.history.at(-1)?.beforeTable?.field==='counterValues'||
    Object.hasOwn(s.history.at(-1)?.beforeRound??{},'counterValues'))s=migrateCounterSession(s)
  const last = s.history.at(-1)
  if (!last) return s
  if(last.beforeWidgets)s={...s,widgets:last.beforeWidgets}
  if(last.beforeTable){
    const {field,value}=last.beforeTable
    const restored={...s,selected:last.deck,history:s.history.slice(0,-1)}
    if(value==null)delete restored[field]
    else restored[field]=value
    return restored
  }
  if(last.beforeRound){
    const {decks,roundSheet}=last.beforeRound
    const saved=new Map(decks.map(d=>[d.deck,d.before]))
    const restored={...s,selected:last.previousSelected||last.deck,history:s.history.slice(0,-1),
      decks:s.decks.map(d=>saved.has(d.id)?restoreDeck(d,saved.get(d.id)):d)}
    if(roundSheet==null)delete restored.roundSheet
    else restored.roundSheet=roundSheet
    return restored
  }
  if(last.beforeSheet){
    const {sheet,choice}=last.beforeSheet
    return {...s,selected:last.deck,roundSheet:sheet,history:s.history.slice(0,-1),
      decks:Object.hasOwn(last.beforeSheet,'choice')?s.decks.map(d=>d.id===last.deck?{...d,choice}:d):s.decks}
  }
  return {...s,selected:last.previousSelected||last.deck,history:s.history.slice(0,-1),
    decks:s.decks.map(d => d.id === last.deck ? restoreDeck(d,last.before) : d)}
}
// Project a visit per draw (a recycled copy may appear many times).
export function visits(s) {
  const list = [], active = new Map()
  for (const entry of s.history) for (const e of entry.events) {
    const deck=e.deck||entry.deck
    if (e.kind === 'draw') {
      const row = {deck,key:e.key,players:e.players,choice:null,discarded:false}
      list.push(row)
      active.set(deck,row)
    } else if (e.kind === 'choose') active.get(deck).choice = e.choice
    else if (e.kind === 'choose-round'&&list[e.visit])list[e.visit].choice=e.choice
    else if(e.kind==='discard'){const row=active.get(deck);if(row)Object.assign(row,{discarded:true,players:e.players});active.delete(deck)}
    else if(['put-top','put-bottom','exile'].includes(e.kind)){
      const row=active.get(deck);if(row)row.destination=e.kind
      active.delete(deck)
    }
  }
  return list.reverse()
}
// The host signals a boundary. Each task is confirmed at the table, so a
// choice is never silently skipped when multiple cards are requested.
export function schedule(s, when) {
  return s.decks.flatMap(d => d.scenario?.when === when
    ? Array.from({length:d.scenario.count ?? 1},(_,i)=>({deck:d.id,ordinal:i+1})) : [])
}
export function roundOptions(s){
  const decks=s.decks.filter(d=>d.scenario?.when&&(d.pile.length||d.discard.length||d.open!=null))
  if(!decks.length||decks.length===1&&decks[0].scenario.count<2)return []
  const phases=new Map()
  for(const d of decks){
    const phase=d.scenario.when
    if(!phases.has(phase))phases.set(phase,{phase,label:d.timing||d.name,decks:[]})
    phases.get(phase).decks.push(d.name)
  }
  const available=[...phases.values()]
  const round=available.filter(p=>['westeros','round-start','round-end'].includes(p.phase))
  if(round.length)return round
  const multiple=available.filter(p=>p.decks.length>1)
  return multiple.length?multiple:available
}
export const tableCounter=(game,id)=>tableCounters(game).find(def=>def.id===id)
export const phaseCounter=(game,phase)=>tableCounter(game,game.deckPlay?.phaseCounters?.[phase])
export function activeSpawn(game,s){
 if(game.deckPlay?.manualDraws)return null
 const spawn=game.deckPlay?.spawn
 return spawn&&tableCounter(game,spawn.zones)&&s.decks.some(deck=>deck.id===spawn.deck)?spawn:null
}
export function tableNotices(game,s){
 const rules=game.deckPlay?.notices||[]
 const matches=({counter,min,max})=>{
  const def=tableCounter(game,counter)
  if(!def)return false
  const value=counterValue(s,def)
  return (min==null||value>=min)&&(max==null||value<=max)
 }
 const visible=rules.filter(rule=>(!rule.any||rule.any.some(matches))&&(!rule.all||rule.all.every(matches)))
 return visible.some(rule=>rule.kind==='loss')?visible.filter(rule=>rule.kind!=='win'):visible
}
export function nextRound(s,when,roundDef,random){
  check(roundOptions(s).some(p=>p.phase===when),'Нет активных колод для этого этапа')
  return drawSeries(s,schedule(s,when),{roundDef,random})
}
export function drawSeries(s,tasks,{roundDef,random,label}={}){
  if(Object.hasOwn(s,'counterValues'))s=migrateCounterSession(s)
  const before=new Map(),events=[],cards=[]
  let working=s
  if(roundDef){
    roundDef=counterDefinition(roundDef)
    const value=counterValue(s,roundDef)
    const next=clampCounter(roundDef,value+(roundDef.step||1))
    check(value<next,'Достигнут последний раунд')
    working={...s,widgets:setCounterReading(s.widgets,roundDef,next)}
    events.push({kind:'counter',label:roundDef.label,value:next})
  }
  for(const {deck,page} of tasks){
    const selected=select(working,deck),d=current(selected)
    if(!d.pile.length&&!d.discard.length&&d.open==null)continue
    const next=act(selected,{type:d.open==null?'draw':'next'},random),entry=next.history.at(-1)
    if(!before.has(deck))before.set(deck,entry.before)
    events.push(...entry.events.map(e=>({...e,deck})))
    cards.push({deck,key:current(next).open,...(page?{page}:{})})
    working={...next,history:s.history}
  }
  check(cards.length,'Для этого этапа нет карт')
  const beforeRound={decks:[...before].map(([deck,before])=>({deck,before})),roundSheet:s.roundSheet}
  return {...working,selected:cards[0].deck,roundSheet:{cards,index:0,...(label?{label}:{})},
    history:[...s.history,{deck:s.selected,command:'round',beforeRound,events,
     ...(roundDef?{beforeWidgets:rememberWidgets(s)}:{}),...(label?{label}:{})}]}
}
export function turnRoundPage(s,direction){
  const sheet=s.roundSheet
  check(sheet&&[1,-1].includes(direction),'Неверная страница раунда')
  const index=Math.max(0,Math.min(sheet.cards.length-1,sheet.index+direction))
  return {...s,selected:sheet.cards[index].deck,roundSheet:{...sheet,index}}
}
export function chooseRoundCard(s,choice){
  const sheet=s.roundSheet,page=sheet?.cards[sheet.index],d=current(s)
  check(page&&Number.isInteger(choice)&&!!cardFor(s,page.key)?.choices?.[choice],'Нет такого варианта')
  const stillOpen=!sheet.cards.slice(sheet.index+1).some(c=>c.deck===d.id)&&d.open===page.key
  const previous=page.choice??(stillOpen?d.choice:null)
  if(previous===choice)return s
  const roundIndex=s.history.findLastIndex(entry=>entry.command==='round')
  check(roundIndex>=0,'Лист раунда не найден')
  const drawCount=s.history.slice(0,roundIndex).reduce((n,entry)=>n+entry.events.filter(e=>e.kind==='draw').length,0)
  const cards=sheet.cards.map((c,index)=>index===sheet.index?{...c,choice}:c)
  return {...s,roundSheet:{...sheet,cards},
    decks:stillOpen?s.decks.map(x=>x===d?{...x,choice}:x):s.decks,
    history:[...s.history,{deck:d.id,command:'choose-round',beforeSheet:{sheet,...(stillOpen?{choice:d.choice}:{})},
      events:[{kind:'choose-round',visit:drawCount+sheet.index,key:page.key,choice}]}]}
}
export function example(game) {
  const demo = game.example
  let s = createSession(game,{...demo,ordered:true})
  for (const command of demo.actions) s = act(select(s,command.deck),command)
  return s
}

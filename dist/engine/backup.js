import {bookKey,validBook,restoreEntry} from './legend.js'
import {inspect} from './config.js'
import {visits,current,cardFor} from './decks.js'
import {maxSheetMarks} from './table-widgets.js'
import {dungeonModes,dungeonStatuses} from './dungeon-campaign.js'
import {cycladesColors,cycladesFormats} from './cyclades.js'
const object=x=>x&&typeof x==='object'&&!Array.isArray(x)
const strings=x=>Array.isArray(x)&&x.every(n=>typeof n==='string')
const require=(ok,label)=>{if(!ok)throw Error('Некорректная копия · '+label)}
const nonnegative=n=>Number.isSafeInteger(n)&&n>=0
const clock=t=>object(t)&&nonnegative(t.elapsed)&&(t.startedAt==null||nonnegative(t.startedAt))
const validTimers=t=>t==null||object(t)&&clock(t.game)&&clock(t.turn)&&nonnegative(t.turn.duration)&&t.turn.duration>=5000&&t.turn.duration<=3600000&&typeof t.turn.sound==='boolean'
const optionalText=value=>value==null||typeof value==='string'
const optionalCount=value=>value==null||nonnegative(value)
const validHealth=h=>h==null||object(h)&&optionalCount(h.hp)&&optionalCount(h.deck)&&optionalCount(h.tokens)&&
 Array.isArray(h.sidekicks)&&h.sidekicks.every(s=>typeof s.name==='string'&&optionalCount(s.hp))
const intValues=values=>object(values)&&Object.values(values).every(Number.isSafeInteger)
const validMarks=marks=>marks==null||Array.isArray(marks)&&marks.every(n=>nonnegative(n)&&n<maxSheetMarks)&&new Set(marks).size===marks.length
const validSeats=s=>Array.isArray(s)&&s.every(p=>object(p)&&typeof p.name==='string'&&typeof p.actor==='string'&&
 /^#[\da-f]{6}$/i.test(p.color)&&typeof p.bot==='boolean'&&intValues(p.counters)&&Array.isArray(p.scores)&&p.scores.every(Number.isSafeInteger)&&validMarks(p.marks))
function validWidgets(w){
 if(!object(w)||!validSeats(w.seats)||!intValues(w.counters)||!object(w.rules)||!object(w.fields))return false
 if(!Object.values(w.rules).every(value=>typeof value==='string')||!Object.values(w.fields).every(value=>typeof value==='string'||Number.isSafeInteger(value)))return false
 if(w.winner!=null&&(!nonnegative(w.winner)||w.winner>=w.seats.length))return false
 if(w.phase&&(!nonnegative(w.phase.round)||!nonnegative(w.phase.step)||typeof w.phase.done!=='boolean'))return false
 if(w.auction&&(!nonnegative(w.auction.round)||!strings(w.auction.order)||!object(w.auction.bids)||
  !Object.values(w.auction.bids).every(b=>nonnegative(b.seat)&&b.seat<w.seats.length&&nonnegative(b.value))))return false
 if(w.roles&&(!strings(w.roles.assignments)||w.roles.assignments.length!==w.seats.filter(seat=>!seat.bot).length||!Array.isArray(w.roles.revealed)||
  !w.roles.revealed.every(index=>nonnegative(index)&&index<w.seats.length)||!nonnegative(w.roles.next)||w.roles.next>w.seats.length))return false
 return true
}
export function verify(db){
 require(db?.version===3&&Array.isArray(db.games)&&db.games.length,'формат базы')
 const r=inspect(db.games)
 require(r.games.length===db.games.length,'идентификаторы игр')
 require(strings(db.profiles)&&Array.isArray(db.matches),'профили или матчи')
 for(const k of ['photos','sessions','trackers','drafts'])require(object(db[k]),k)
 if(db.collections!=null)require(object(db.collections)&&Object.values(db.collections).every(strings),'коллекции коробок')
 if(db.catalogReferences!=null)require(object(db.catalogReferences)&&Object.values(db.catalogReferences).every(rows=>
  Array.isArray(rows)&&rows.every(row=>object(row)&&typeof row.title==='string'&&strings(row.steps))),'памятки каталога')
 for(const data of Object.values(db.photos))require(typeof data==='string'&&/^data:image\/(jpeg|webp|png);base64,[a-zA-Z0-9+/=]+$/.test(data),'фотография')
 for(const m of db.matches){
  require(typeof m.id==='string'&&typeof m.date==='string'&&/^\d{4}-\d\d-\d\d$/.test(m.date)&&strings(m.boxes)&&Array.isArray(m.players)&&m.players.length,'запись матча')
  require(m.players.every(p=>typeof p.name==='string'&&typeof p.win==='boolean'),'участники матча')
  require((!m.labels||strings(m.labels)&&m.players.every(p=>Array.isArray(p.points)))&&(!m.battles||Array.isArray(m.battles)),'детали матча')
  require((m.note==null||typeof m.note==='string')&&(m.duration==null||nonnegative(m.duration))&&
   (m.firstPlayer==null||nonnegative(m.firstPlayer)&&m.firstPlayer<m.players.length)&&
   (m.summary==null||Array.isArray(m.summary)&&m.summary.every(r=>typeof r.label==='string'&&Number.isFinite(r.value)))&&
   (m.outcome==null||['win','loss'].includes(m.outcome))&&[m.faction,m.mission,m.teamWinner].every(optionalText)&&optionalCount(m.tiles)&&
   (m.adventure==null||object(m.adventure)&&typeof m.adventure.villain==='string'&&strings(m.adventure.minions))&&
   optionalText(m.tableSide)&&(m.tableFields==null||Array.isArray(m.tableFields)&&m.tableFields.every(f=>object(f)&&typeof f.id==='string'&&typeof f.label==='string'&&(typeof f.value==='string'||Number.isSafeInteger(f.value))))&&
   m.players.every(p=>validHealth(p.health)&&optionalCount(p.fame)&&optionalCount(p.remainingResources)&&
    (p.survived==null||typeof p.survived==='boolean')),'итоги матча')
  if(m.legend!=null)require(validBook(restoreEntry(m))&&m.players.every(p=>Number.isFinite(p.total)&&Array.isArray(p.points)),'летопись')
  if(m.dungeonQuest!=null){
   const q=m.dungeonQuest
   require(object(q)&&typeof q.book==='string'&&nonnegative(q.number)&&q.number>0&&
    typeof q.title==='string'&&typeof q.overlord==='string'&&Object.hasOwn(dungeonModes,q.mode)&&Object.hasOwn(dungeonStatuses,q.status)&&
    m.players.every(p=>nonnegative(p.xp)&&nonnegative(p.gold)&&typeof p.equipment==='string'&&typeof p.talents==='string'),'попытка подземелья')
  }
  if(m.cyclades!=null){
   const c=m.cyclades,format=cycladesFormats[c.format]
   require(object(c)&&Object.hasOwn(cycladesFormats,c.format)&&format.mode===c.mode&&format.size===m.players.length&&
    object(c.gold)&&Object.values(c.gold).every(nonnegative)&&m.players.every(p=>nonnegative(p.points?.[0])&&
     strings(p.colors)&&p.colors.length===(c.mode==='duel'?2:1)&&p.colors.every(color=>Object.hasOwn(cycladesColors,color))&&
     Array.isArray(p.cycladesHeroes)&&p.cycladesHeroes.every(hero=>object(hero)&&typeof hero.id==='string'&&typeof hero.name==='string')),
    'партия Киклад')
  }
 }
 for(const [id,t] of Object.entries(db.trackers)){
  if(t.kind==='widgets'){
   require(t.game===id&&Number.isInteger(t.players)&&strings(t.boxes)&&strings(t.expansions)&&validTimers(t.timers)&&validWidgets(t.widgets)&&
    Array.isArray(t.history)&&t.history.every(x=>x.beforeTable?.field==='widgets'&&validWidgets(x.beforeTable.value)),'игровой стол')
   continue
  }
  require(Array.isArray(t.battles)&&strings(t.boxes)&&Array.isArray(t.players)&&t.players.every(p=>typeof p.name==='string'&&Number.isFinite(p.level)&&Number.isFinite(p.bonus))&&validTimers(t.timers),'счёт')
  if(t.dungeon)verifySession(id,t.dungeon)
 }
 if(db.drafts[bookKey]!=null)require(validBook(db.drafts[bookKey]),'черновик летописи')
 for(const d of Object.values(db.drafts))require(Array.isArray(d.players)&&strings(d.extras)&&d.players.every(p=>typeof p.name==='string'&&(!d.date||Array.isArray(p.points)))&&validTimers(d.timers),'черновик')
 for(const [id,s] of Object.entries(db.sessions))verifySession(id,s)
 return r.errors
}
function verifySession(id,s){
  require(s.game===id&&Array.isArray(s.decks)&&current(s)&&Array.isArray(s.history)&&Array.isArray(s.copies)&&Array.isArray(s.cards)&&Number.isInteger(s.players)&&strings(s.expansions),'текущая партия')
  require(s.decks.every(d=>Array.isArray(d.pile)&&Array.isArray(d.discard)&&(d.exiled==null||Array.isArray(d.exiled))&&Number.isInteger(d.scenario?.count))&&validTimers(s.timers),'колоды партии')
  require(s.widgets==null||validWidgets(s.widgets),'виджеты партии')
  require((s.houses==null||strings(s.houses))&&(s.boxLabels==null||strings(s.boxLabels))&&
   (s.seats==null||Array.isArray(s.seats)&&s.seats.every(p=>typeof p.name==='string'&&/^#[\da-f]{6}$/i.test(p.color)&&nonnegative(p.fame))), 'участники партии')
  const hasDeck=id=>s.decks.some(d=>d.id===id)
  const piles=before=>Array.isArray(before?.pile)&&Array.isArray(before?.discard)&&(before.exiled==null||Array.isArray(before.exiled))
  const cardKey=key=>Number.isInteger(key)&&cardFor(s,key)
  const targets=['top','bottom','discard']
  const eventData=e=>{
   if(e.kind==='peek')return Array.isArray(e.cards)&&e.cards.length>=1&&e.cards.length<=5&&e.cards.every(row=>cardKey(row.key)&&targets.includes(row.destination))
   if(e.kind==='pick')return Array.isArray(e.keys)&&e.keys.every(cardKey)&&e.keys.includes(e.key)&&['bottom','discard'].includes(e.destination)
   if(e.kind==='restore')return cardKey(e.key)&&targets.includes(e.destination)
   if(['put-top','put-bottom','exile'].includes(e.kind))return cardKey(e.key)
   return true
  }
  const sheet=value=>Array.isArray(value.cards)&&Number.isInteger(value.index)&&value.index>=0&&value.index<value.cards.length&&
   value.cards.every(c=>hasDeck(c.deck)&&Number.isInteger(c.key)&&cardFor(s,c.key)&&(c.choice==null||cardFor(s,c.key).choices?.[c.choice]))
  require(!s.roundSheet||sheet(s.roundSheet),'лист раунда')
  require(s.history.every(x=>hasDeck(x.deck)&&(!x.previousSelected||hasDeck(x.previousSelected))&&(!x.beforeWidgets||validWidgets(x.beforeWidgets))&&Array.isArray(x.events)&&x.events.every(e=>e&&(!e.deck||hasDeck(e.deck))&&eventData(e))&&
   (x.beforeRound?Array.isArray(x.beforeRound.decks)&&x.beforeRound.decks.every(d=>hasDeck(d.deck)&&piles(d.before))&&
    (!x.beforeRound.roundSheet||sheet(x.beforeRound.roundSheet)):
    x.beforeTable?(x.beforeTable.field==='widgets'?validWidgets(x.beforeTable.value):['counterValues','danger','influence','seats','houses'].includes(x.beforeTable.field)):
     x.beforeSheet?sheet(x.beforeSheet.sheet):piles(x.before))),'история действий')
  const keys=s.decks.flatMap(d=>[...d.pile,...d.discard,...(d.exiled||[]),...(d.open==null?[]:[d.open])])
  require(keys.length===s.copies.length&&new Set(keys).size===keys.length&&keys.every(k=>Number.isInteger(k)&&cardFor(s,k)),'копии карт')
  require(visits(s).every(v=>cardFor(s,v.key)&& (v.choice==null||cardFor(s,v.key).choices?.[v.choice])),'история карт')
}

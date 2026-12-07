import {inspect} from './config.js'
import {visits,current,cardFor} from './decks.js'
const object=x=>x&&typeof x==='object'&&!Array.isArray(x)
const strings=x=>Array.isArray(x)&&x.every(n=>typeof n==='string')
const require=(ok,label)=>{if(!ok)throw Error('Некорректная копия · '+label)}
export function verify(db){
 require(db?.version===3&&Array.isArray(db.games)&&db.games.length,'формат базы')
 const r=inspect(db.games)
 require(r.games.length===db.games.length,'идентификаторы игр')
 require(strings(db.profiles)&&Array.isArray(db.matches),'профили или матчи')
 for(const k of ['photos','sessions','trackers','drafts'])require(object(db[k]),k)
 if(db.collections!=null)require(object(db.collections)&&Object.values(db.collections).every(strings),'коллекции коробок')
 for(const data of Object.values(db.photos))require(typeof data==='string'&&/^data:image\/(jpeg|webp|png);base64,[a-zA-Z0-9+/=]+$/.test(data),'фотография')
 for(const m of db.matches){
  require(typeof m.id==='string'&&typeof m.date==='string'&&/^\d{4}-\d\d-\d\d$/.test(m.date)&&strings(m.boxes)&&Array.isArray(m.players)&&m.players.length,'запись матча')
  require(m.players.every(p=>typeof p.name==='string'&&typeof p.win==='boolean'),'участники матча')
  require((!m.labels||strings(m.labels)&&m.players.every(p=>Array.isArray(p.points)))&&(!m.battles||Array.isArray(m.battles)),'детали матча')
 }
 for(const t of Object.values(db.trackers))require(Array.isArray(t.battles)&&strings(t.boxes)&&Array.isArray(t.players)&&t.players.every(p=>typeof p.name==='string'&&Number.isFinite(p.level)&&Number.isFinite(p.bonus)),'счёт')
 for(const d of Object.values(db.drafts))require(Array.isArray(d.players)&&strings(d.extras)&&d.players.every(p=>typeof p.name==='string'&&(!d.date||Array.isArray(p.points))),'черновик')
 for(const [id,s] of Object.entries(db.sessions)){
  require(s.game===id&&Array.isArray(s.decks)&&current(s)&&Array.isArray(s.history)&&Array.isArray(s.copies)&&Array.isArray(s.cards)&&Number.isInteger(s.players)&&strings(s.expansions),'текущая партия')
  require(s.decks.every(d=>Array.isArray(d.pile)&&Array.isArray(d.discard)&&Number.isInteger(d.scenario?.count)),'колоды партии')
  const hasDeck=id=>s.decks.some(d=>d.id===id)
  const piles=before=>Array.isArray(before?.pile)&&Array.isArray(before?.discard)
  const sheet=value=>Array.isArray(value.cards)&&Number.isInteger(value.index)&&value.index>=0&&value.index<value.cards.length&&
   value.cards.every(c=>hasDeck(c.deck)&&Number.isInteger(c.key)&&cardFor(s,c.key)&&(c.choice==null||cardFor(s,c.key).choices?.[c.choice]))
  require(!s.roundSheet||sheet(s.roundSheet),'лист раунда')
  require(s.history.every(x=>hasDeck(x.deck)&&Array.isArray(x.events)&&x.events.every(e=>!e.deck||hasDeck(e.deck))&&
   (x.beforeRound?Array.isArray(x.beforeRound.decks)&&x.beforeRound.decks.every(d=>hasDeck(d.deck)&&piles(d.before))&&
    (!x.beforeRound.roundSheet||sheet(x.beforeRound.roundSheet)):
    x.beforeTable?['counterValues','danger'].includes(x.beforeTable.field):
     x.beforeSheet?sheet(x.beforeSheet.sheet):piles(x.before))),'история действий')
  const keys=s.decks.flatMap(d=>[...d.pile,...d.discard,...(d.open==null?[]:[d.open])])
  require(keys.length===s.copies.length&&new Set(keys).size===keys.length&&keys.every(k=>Number.isInteger(k)&&cardFor(s,k)),'копии карт')
  require(visits(s).every(v=>cardFor(s,v.key)&& (v.choice==null||cardFor(s,v.key).choices?.[v.choice])),'история карт')
 }
 return r.errors
}

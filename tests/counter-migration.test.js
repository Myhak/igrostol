import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {verify} from '../dist/engine/backup.js'
import {validate} from '../dist/engine/config.js'
import {act,adjustCounter,commitPick,counterValue,createSession,nextRound,outerSeats,preparePick,select,turnRoundPage,undo} from '../dist/engine/decks.js'
import {applyWidget,initialWidgets,widgetCounter} from '../dist/engine/table-widgets.js'
import {upgradeCatalog} from '../dist/data/upgrades.js'

const catalog=name=>JSON.parse(readFileSync(new URL('../dist/data/'+name+'.json',import.meta.url)))
const serialized=value=>JSON.parse(JSON.stringify(value))
const backup=(game,session)=>({version:3,games:[game],sessions:{[game.id]:session},trackers:{},matches:[],profiles:[],photos:{},drafts:{}})

test('Старая копия Вестероса сохраняет настройки, страницу раунда и последовательность отмены',()=>{
 const fresh=catalog('thrones'),[round,threat]=fresh.counters
 const {counters,...game}=fresh
 const installed={...game,catalogVersion:6,tableCounters:[
  {id:round.id,name:'Мой раунд',min:1,max:10,start:1},
  {id:threat.id,name:threat.label,min:0,max:12,start:2,warning:12,warningHigh:true}
 ]}
 const initial=createSession(installed,{players:4,ordered:true})
 const stepped=adjustCounter(initial,threat,1)
 const drawn=turnRoundPage(nextRound(stepped,'westeros',round,()=>0),1)
 const {widgets,history:[step,draw],...state}=drawn
 const db=serialized(backup(installed,{...state,counterValues:widgets.counters,history:[
  {...step,beforeTable:{field:'counterValues',value:initial.widgets.counters}},
  {...draw,beforeWidgets:undefined,beforeRound:{...draw.beforeRound,counterValues:stepped.widgets.counters}}
 ]}))
 assert.deepEqual(verify(db),[])
 assert.ok(upgradeCatalog(db,[fresh]))
 assert.equal(upgradeCatalog(db,[fresh]),false)
 assert.deepEqual(verify(db),[])
 assert.doesNotMatch(JSON.stringify(db),/"(?:tableCounters|counterValues)"/)
 assert.equal(db.games[0].counters[0].label,'Мой раунд')
 assert.equal(db.games[0].counters[1].warnAt,12)
 const restored=serialized(db.sessions[fresh.id])
 assert.equal(restored.roundSheet.index,1)
 assert.deepEqual(restored.widgets.counters,drawn.widgets.counters)
 assert.deepEqual(undo(restored),stepped)
 assert.deepEqual(undo(undo(restored)),initial)
})

test('Старая копия прыжка сохраняет отмену выбора и состояние других виджетов',()=>{
 const fresh=catalog('unfathomable'),def=fresh.counters.find(c=>c.id===fresh.deckPlay.jump.counter)
 const meter={id:'custom',label:'Дополнительный счётчик',min:0,max:10,initial:0}
 const game={...fresh,counters:[meter,...fresh.counters.filter(row=>row.id!==def.id)],
  tableCounters:[{id:def.id,name:def.label,min:def.min,max:def.max,start:def.initial}]}
 const validated=validate(game)
 assert.deepEqual(validated.errors,[])
 assert.ok(!Object.hasOwn(validated.game,'tableCounters'))
 const base=createSession(fresh,{ordered:true})
 const start=select({...base,widgets:initialWidgets(game,[{name:'Анна'}])},fresh.deckPlay.jump.deck)
 const advanced=applyWidget(game,start,{type:'counter',id:meter.id,step:1})
 const before={...advanced,widgets:{...advanced.widgets,counters:{...advanced.widgets.counters,[def.id]:def.max}}}
 const plan=preparePick(before,()=>0)
 const after=commitPick(before,plan,plan.keys[0],def)
 const {beforeWidgets,before:deckBefore,...pick}=after.history.at(-1)
 const {widgets,history:ignored,...state}=after
 const onlyModern={...widgets,counters:{custom:1}}
 const legacy={...state,widgets:onlyModern,counterValues:{[def.id]:0},history:[
  {...advanced.history[0],beforeTable:{field:'widgets',value:{...start.widgets,counters:{custom:0}}}},
  {...pick,beforeRound:{decks:[{deck:pick.deck,before:deckBefore}],counterValues:{[def.id]:def.max}}}
 ]}
 const db=serialized(backup(fresh,legacy))
 assert.deepEqual(verify(db),[])
 assert.ok(upgradeCatalog(db,[fresh]))
 assert.deepEqual(verify(db),[])
 const restored=undo(db.sessions[fresh.id])
 assert.equal(counterValue(restored,def),def.max)
 assert.equal(widgetCounter(restored,meter).value,1)
 assert.deepEqual(restored.widgets.seats,[start.widgets.seats[0]])
 assert.deepEqual(restored.decks,before.decks)
 assert.equal(widgetCounter(undo(restored),meter).value,0)
 assert.equal(counterValue(undo(restored),def),def.max)
})

test('Старый общий счётчик славы остаётся доступен в партиях Outer Rim без мест игроков',()=>{
 const game=catalog('outer-rim'),{seats,...deck}=act(createSession(game),{type:'draw'})
 const db=backup(game,{...deck,counterValues:{fame:7}})
 assert.ok(upgradeCatalog(db,[game]))
 assert.deepEqual(verify(db),[])
 assert.equal(outerSeats(db.sessions[game.id])[0].fame,7)
 assert.equal(outerSeats(undo(db.sessions[game.id]))[0].fame,7)
 assert.ok(!Object.hasOwn(db.sessions[game.id],'counterValues'))
})

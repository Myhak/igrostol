import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {deckPlan,startDeckGame} from '../dist/engine/deck-plan.js'
import {act,createSession,current,undo,restoreExiled,preparePick,commitPick} from '../dist/engine/decks.js'

const file=name=>JSON.parse(readFileSync(new URL('../dist/data/'+name+'.json',import.meta.url)))
const zero=()=>0

test('Режим «Играем с коробкой» не подменяет физические карты пустой случайной колодой',()=>{
 const game=file('game')
 const plan=deckPlan(game,{players:4,expansions:[],mode:'box',inputs:{}},game)
 assert.equal(plan.mode,'box')
 assert.ok(plan.decks.length>0)
 const session=startDeckGame(game,{players:4,expansions:[],mode:'box',inputs:{}},game,zero)
 assert.equal(session.playMode,'box')
 assert.deepEqual(session.decks.map(deck=>deck.id),['physical-table'])
 assert.equal(session.decks[0].manual,true)
})

test('Конечная стопка не возвращает сброс автоматически',()=>{
 const game=file('game')
 const finite={...game,decks:[{...game.decks[0],id:'finite',finite:true}],cards:game.cards.slice(0,1).map(card=>({...card,deck:'finite',count:1}))}
 const session={...createSession(finite,{players:2,ordered:true}),selected:'finite'}
 const first=act(session,{type:'draw'},zero)
 const discarded=act(first,{type:'discard'},zero)
 assert.throws(()=>act(discarded,{type:'draw'},zero),/Эта колода закончилась|Нет карт для выдачи|Нет карт для перемешивания|нет карт/i)
})

test('План колод сохраняет условие Таргариенов и не включает Вестерос IV без него',()=>{
 const game=file('thrones')
 const base=deckPlan(game,{players:4,expansions:['x1'],setupOptions:[],mode:'box',inputs:{}},game)
 assert.equal(base.decks.some(row=>row.d.id==='w3'),false)
 const targ=deckPlan(game,{players:5,expansions:['x1'],setupOptions:['targaryen'],mode:'box',inputs:{}},game)
 assert.equal(targ.decks.some(row=>row.d.id==='w3'),true)
})

function numbers(name,settings={}){
 const g=file(name)
 return startDeckGame(g,{players:4,mode:'numbers',ordered:true,...settings},g,zero)
}
test('Белая смерть и Дикий Запад используют разные диапазоны появления',()=>{
 for(const [s,first,last] of [[numbers('game'),429,484],[numbers('game',{expansions:['x1'],inputs:{advanced:true}}),485,540],[numbers('zombicide-undead-or-alive'),1,37]]){
  assert.deepEqual(s.cards.map(c=>c.physicalNumber),Array.from({length:last-first+1},(_,i)=>first+i))
 }
})
test('Одичалые возвращаются вниз, отмена восстанавливает верхнюю карту',()=>{
 const s=numbers('thrones',{active:['wildlings']})
 const next=act(act(s,{type:'draw'}),{type:'discard'})
 assert.equal(current(next).pile[0],current(s).pile.at(-1))
 assert.deepEqual(current(undo(undo(next))),current(s))
})
test('Шесть планетных стопок независимы, ИИ доступен только в соло',()=>{
 for(const players of [1,3]){
  const s=numbers('outer-rim',{players})
  assert.equal(s.decks.filter(d=>d.id.startsWith('planet-')&&d.pile.length===10).length,6)
  assert.equal(s.decks.some(d=>d.id==='ai-deck'),players===1)
 }
})
test('Капитан выбирает из двух, вторая карта уходит вниз, первая остаётся на столе',()=>{
 const s=numbers('unfathomable',{active:['waypoints']})
 assert.throws(()=>act(s,{type:'draw'}),/капитан/)
 const plan=preparePick(s)
 const after=act(commitPick(s,plan,plan.keys[1]),{type:'discard'})
 assert.equal(current(after).pile[0],plan.keys[0])
 assert.deepEqual(current(after).exiled,[plan.keys[1]])
})
test('Находки расходуются по цветам и не возвращаются из сброса',()=>{
 const s=numbers('maximum-apocalypse',{inputs:{find0:1,find1:2,find2:3}})
 const after=act(act(s,{type:'draw'}),{type:'discard'})
 assert.deepEqual(after.decks.map(d=>d.pile.length),[0,2,3])
 assert.throws(()=>act(after,{type:'draw'}),/закончилась/)
})
test('Машины заменяются парами без изменения размера стопки',()=>{
 for(let difficulty=0;difficulty<=6;difficulty++){
  const ids=numbers('defenders-of-the-wild',{inputs:{difficulty}}).cards.map(c=>c.physicalNumber)
  assert.equal(ids.filter(n=>n>7).length,difficulty)
  assert.deepEqual(ids.map(n=>n>7?n-7:n),[1,2,3,4,5,6,7])
 }
})
test('На первом году Хогвартса десять событий, локации и злодеи остаются на столе',()=>{
 const s=numbers('hogwarts-battle',{expansions:['y1']})
 assert.deepEqual(s.decks.map(d=>[d.id,d.pile.length]),[['dark-arts',10]])
})
test('Мор ограничивает число миссий до четырёх и позволяет завершить одну',()=>{
 let s=numbers('pathologic')
 for(let i=0;i<4;i++)s=act(act(s,{type:'draw'}),{type:'discard'})
 assert.throws(()=>act(s,{type:'draw'}),/завершите/)
 const after=restoreExiled(s,'missions',current(s).exiled[0],'discard')
 assert.equal(current(act(after,{type:'draw'})).pile.length,10)
 assert.deepEqual(current(undo(after)),current(s))
})
test('Подземелья открываются вместе и закрываются по отдельности',()=>{
 const g=file('munchkin')
 const s=createSession({...g,modules:['decks'],decks:[{...g.decks[0],returnTo:'hold'}],cards:g.cards.filter(c=>c.sample)},{expansions:['x5','x19'],ordered:true})
 const both=act(act(s,{type:'draw'}),{type:'next'})
 assert.equal(current(both).exiled.length,1)
 const left=act(both,{type:'leaveDungeon'})
 assert.equal(current(left).open,null)
 assert.deepEqual(current(undo(left)),current(both))
})

test('Мои карты исключают примеры и несверенные записи каталога',()=>{
 const g=file('thrones')
 const settings={mode:'own',players:4,active:['wildlings']}
 assert.throws(()=>startDeckGame(g,settings,g),/Нет карт/)
 const edited=structuredClone(g)
 for(const c of edited.cards)if(c.deck==='wildlings')c.verified=true
 const s=startDeckGame(edited,settings,g,zero)
 assert.equal(s.cards.length,9)
 assert.ok(s.cards.every(c=>c.verified&&!c.sample))
})

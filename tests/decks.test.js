import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {act,cardFor,createSession,current,example,scale,schedule,select,setPlayers,shuffle,undo,uniform,visits,peekKeys,preparePick,commitPick,restoreExiled,drawSeries} from '../dist/engine/decks.js'
const game=JSON.parse(readFileSync(new URL('../dist/data/game.json',import.meta.url)))
const fresh=()=>createSession(game,{players:2,ordered:true})
const run=(s,type,index)=>act(s,{type,index},()=>0)
const reload=s=>JSON.parse(JSON.stringify(s))
const sorted=a=>[...a].sort((a,b)=>a-b)
function all(s) {
  return sorted(s.decks.flatMap(d=>[...d.pile,...d.discard,...(d.exiled||[]),...(d.open==null?[]:[d.open])]))
}
test('Подсмотренные карты переставляются и расходятся по трём стопкам одним действием',()=>{
 const s=fresh(),d=current(s),[first,second,third,fourth]=peekKeys(s,4)
 const next=act(s,{type:'peek',rows:[{key:second,destination:'top'},{key:first,destination:'top'},
  {key:third,destination:'bottom'},{key:fourth,destination:'discard'}]})
 assert.deepEqual(peekKeys(next,2),[second,first]);assert.equal(current(next).pile[0],third)
 assert.deepEqual(current(next).discard,[fourth]);assert.deepEqual(all(next),all(s))
 assert.deepEqual(next.history.at(-1).events.map(e=>e.kind),['peek'])
 assert.deepEqual(undo(reload(next)),s)
 assert.throws(()=>act(s,{type:'peek',rows:[{key:fourth,destination:'top'}]}))
})
test('Возврат открытой карты сохраняет ключ, а изъятие переживает переработку сброса',()=>{
 const s=act(fresh(),{type:'draw'}),key=current(s).open
 for(const [type,index] of [['put-top',-1],['put-bottom',0]]){
  const next=act(s,{type})
  assert.equal(current(next).open,null);assert.equal(current(next).pile.at(index),key)
  assert.deepEqual(undo(reload(next)),s)
 }
 let exiled=act(s,{type:'exile'})
 assert.deepEqual(undo(reload(exiled)),s)
 while(current(exiled).pile.length){exiled=act(exiled,{type:'draw'});exiled=act(exiled,{type:'discard'})}
 exiled=act(exiled,{type:'draw'},()=>0)
 assert.deepEqual(current(exiled).exiled,[key]);assert.ok(!current(exiled).pile.includes(key));assert.notEqual(current(exiled).open,key)
 const other=select(exiled,exiled.decks[1].id),restored=restoreExiled(other,current(exiled).id,key,'discard')
 assert.equal(restored.selected,other.selected);assert.ok(restored.decks[0].discard.includes(key))
 assert.deepEqual(undo(reload(restored)),other)
})
test('Выбор двух карт из другой колоды с переработкой сброса и счётчиком отменяется целиком',()=>{
 const config={...game,decks:game.decks.map((d,i)=>i===1?{...d,scenario:{...d.scenario,pick:{draw:2,keep:1,restTo:'bottom'}}}:d),
  tableCounters:[{id:'travel',name:'Переход',min:0,max:3,start:0,setup:true}]}
 const def=config.tableCounters[0],initial=createSession(config,{counterValues:{travel:3},ordered:true})
 let s=select(initial,initial.decks[1].id)
 while(current(s).pile.length){s=act(s,{type:'draw'});s=act(s,{type:'discard'})}
 const before=select(s,initial.selected),plan=preparePick(s,()=>0)
 const next=commitPick(before,plan,plan.keys[1],def)
 assert.equal(current(next).open,plan.keys[1]);assert.equal(current(next).pile[0],plan.keys[0]);assert.equal(current(next).discard.length,0)
 assert.equal(next.widgets.counters.travel,0);assert.equal(next.history.length,before.history.length+1);assert.deepEqual(all(next),all(before))
 assert.deepEqual(undo(reload(next)),before)
})
test('Именованные страницы зоны и боя сохраняют последовательность и откатывают всю серию',()=>{
 const s=fresh(),deck=s.decks[1].id
 const next=drawSeries(s,[{deck,page:'Атакующий'},{deck,page:'Защитник'}],{label:'Бой'})
 assert.deepEqual(next.roundSheet.cards.map(c=>c.page),['Атакующий','Защитник'])
 assert.deepEqual(undo(reload(next)),s)
 assert.deepEqual(all(next),all(s))
})
test('Каждая копия физически уникальна, включая экземпляры одной карты',()=>{
  const s=fresh()
  assert.deepEqual(all(s),s.copies.map((_,i)=>i))
  assert.ok(s.cards.length<s.copies.length)
  assert.equal(cardFor(s,0).id,'alarm')
})
test('Исчерпание и 30 полных циклов без потерь, повторов и касания соседней колоды',()=>{
  let s=fresh()
  const initial=structuredClone(s), n=current(s).pile.length
  for(let round=0;round<30;round++){
    const seen=new Set()
    for(let j=0;j<n;j++){
      s=act(s,{type:'draw'})
      assert.deepEqual(s.history.at(-1).events.map(e=>e.kind),round>0 && !j?['shuffle','draw']:['draw'])
      seen.add(current(s).open)
      s=run(s,'discard')
      assert.deepEqual(all(s),all(initial))
    }
    assert.equal(seen.size,n)
    assert.deepEqual(s.decks[1],initial.decks[1])
  }
})
test('Фишер — Йетс даёт все 6 перестановок трёх элементов по одному разу',()=>{
  const seen=new Set(), source=[1,2,3]
  for(let a=0;a<3;a++)for(let b=0;b<2;b++){
    const stream=[a,b]
    seen.add(shuffle(source,()=>stream.shift()).join(''))
  }
  assert.equal(seen.size,6)
  assert.deepEqual(source,[1,2,3])
})
test('Отбрасывается смещённый хвост 32-битного диапазона',()=>{
  const stream=[0xffffffff,5]
  assert.equal(uniform(3,()=>stream.shift()),2)
  assert.equal(stream.length,0)
})
test('Отмена каждого шага после сериализации восстанавливает полное состояние',()=>{
  let s=fresh()
  const snapshots=[]
  for(const [type,index] of [['draw'],['next'],['choose',1],['choose',0],['shuffle'],['discard'],['draw'],...Array.from({length:32},()=>['next'])]){
    const before=structuredClone(s)
    snapshots.push(before)
    const next=run(s,type,index)
    assert.deepEqual(s,before)
    s=next
  }
  while(snapshots.length){
    s=undo(reload(s))
    assert.deepEqual(s,snapshots.pop())
  }
  assert.equal(undo(s),s)
})
test('Единственная карта, составное действие, автоматическая пересборка и отмена',()=>{
  const g={...game,cards:[game.cards[1]]}
  const s=run(run(createSession(g),'draw'),'choose',1)
  const t=run(s,'next')
  assert.deepEqual(t.history.at(-1).events.map(e=>e.kind),['discard','shuffle','draw'])
  assert.equal(current(t).open,0)
  assert.equal(current(t).choice,null)
  assert.deepEqual(visits(t).map(v=>v.choice),[null,1])
  assert.deepEqual(undo(reload(t)),s)
})
test('Ручное перемешивание оставляет открытую карту и сброс на месте',()=>{
  const s=run(run(fresh(),'draw'),'next'), t=run(s,'shuffle')
  assert.notDeepEqual(current(t).pile,current(s).pile)
  assert.deepEqual(current(t).discard,current(s).discard)
  assert.equal(current(t).open,current(s).open)
  assert.deepEqual(undo(t),s)
})
test('Общая отмена возвращает к изменённой колоде, включая выбор',()=>{
  const s=run(run(fresh(),'draw'),'next')
  const t=select(run(s,'choose',0),'spawn')
  const u=run(t,'draw')
  assert.deepEqual(undo(u),t)
  assert.deepEqual(undo(t),s)
})
test('Ошибочные команды не меняют состояние, две пустые стопки не зацикливаются',()=>{
  const s=fresh(), before=structuredClone(s)
  assert.throws(()=>run(s,'discard'))
  assert.throws(()=>run(run(s,'draw'),'draw'))
  assert.throws(()=>run(s,'choose',0))
  assert.throws(()=>run(run(run(s,'draw'),'next'),'choose',2))
  assert.throws(()=>run(createSession({...game,cards:[]}),'draw'))
  assert.throws(()=>setPlayers(s,0))
  assert.throws(()=>select(s,'absent'))
  assert.deepEqual(s,before)
})
test('Подстановка числа игроков заменяет все метки, обычную карту не меняет',()=>{
  assert.equal(scale({scaling:{type:'per-player',text:'{N} и {N}'}},4),'4 и 4')
  assert.equal(scale(game.cards[0],3),null)
  assert.equal(scale(game.cards[3],2),'2 зомби')
})
test('История хранит состав при сбросе, смену варианта и отдельные появления',()=>{
  const s=example(game)
  assert.equal(cardFor(s,current(s).open).id,'storm')
  assert.deepEqual(visits(s).filter(v=>v.discarded).map(v=>v.choice),[null,0,null])
  assert.equal(visits(run(setPlayers(s,3),'discard'))[0].players,3)
})
test('Независимый конфиг определяет активные колоды, допы и N карт на границе хода',()=>{
  const g={...game,id:'other',decks:[{id:'a',scenario:{when:'turn-end',count:3}},{id:'b'}],
    cards:['base','more'].map((expansion,j)=>({game:'other',deck:'a',id:String(j),expansion,count:2}))}
  const s=createSession(g,{active:['a']})
  assert.equal(s.decks.length,1)
  assert.equal(s.copies.length,2)
  assert.equal(createSession(g,{expansions:['more']}).copies.length,4)
  assert.deepEqual(schedule(s,'turn-end'),[1,2,3].map(ordinal=>({deck:'a',ordinal})))
  assert.deepEqual(schedule(s,'round-end'),[])
})

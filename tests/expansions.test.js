import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {validate,setupRules,isPhysical} from '../dist/engine/config.js'
import {createSession,act,select,undo,schedule,setPlayers} from '../dist/engine/decks.js'
import {upgradeCatalog} from '../dist/data/upgrades.js'

const file=name=>JSON.parse(readFileSync(new URL('../dist/data/'+name+'.json',import.meta.url)))
const g=file('thrones'), opts=['targaryen']
const create=(players,expansions,setupOptions)=>createSession(g,{players,expansions,setupOptions,ordered:true})
for(const [players,extras,choice,expected] of [
 [4,[],opts,false],[4,['x2'],opts,false],[3,['x1'],opts,false],
 [4,['x1'],[],false],[4,['x1'],opts,true],[7,['x1'],[],false],
 [7,['x1','x2'],opts,true],[8,['x1'],[],true]
]){
 test('Вестерос IV · '+players+' игроков · '+extras+' · '+choice+' → '+expected,()=>{
  const s=create(players,extras,choice)
  assert.equal(s.decks.some(d=>d.id==='w3'),expected)
  assert.deepEqual(schedule(s,'westeros').map(x=>x.deck),expected?['w0','w1','w2','w3']:['w0','w1','w2'])
  assert.equal(s.cards.filter(isPhysical).length,expected?10:0)
  assert.equal(s.decks.find(d=>d.id==='w3')?.pile.length||0,expected?10:0)
 })
}
test('Смена состава в партии не обходит ограничения дома',()=>{
 assert.throws(()=>create(8,[],opts))
 assert.throws(()=>setPlayers(create(4,['x1'],opts),3))
 assert.throws(()=>setPlayers(create(7,['x1'],[]),8))
 assert.equal(setPlayers(create(8,['x1'],[]),4).players,4)
 assert.equal(setupRules(g,4,[],opts).options.length,0)
 assert.equal(setupRules(g,3,['x1'],opts).options[0].available,false)
 assert.equal(setupRules(g,8,['x1']).options[0].required,true)
})
test('Десять разных номеров, возврат сброса и отмена в IV не меняют I–III',()=>{
 let s=select(create(5,['x1'],opts),'w3')
 const initial=structuredClone(s.decks.slice(0,3)),numbers=[]
 for(let j=0;j<10;j++){
  s=act(s,{type:j?'next':'draw'})
  numbers.push(s.cards[s.copies[s.decks[3].open]].physicalNumber)
 }
 assert.deepEqual(numbers,[1,2,3,4,5,6,7,8,9,10])
 const next=act(s,{type:'next'})
 assert.deepEqual(undo(next),s)
 assert.deepEqual(next.decks.slice(0,3),initial)
 assert.equal(isPhysical({...s.cards.at(-1),photo:'my-photo'}),false)
})
test('Неизвестное условие не подключает зависимую колоду',()=>{
 const r=validate({...g,setupOptions:[]})
 assert.ok(r.errors.some(x=>x.includes('неизвестное условие')))
 assert.equal(r.game.decks.length,3)
})
test('Старая база получает новые настройки один раз, сохраняя фото, ростер, матчи и открытые партии',()=>{
 const old=structuredClone(g),u=file('unmatched'),c=file('city')
 for(const x of [old,u,c]){delete x.catalogVersion;delete x.allowFanCharacters;delete x.showExpansions}
 old.decks.pop();old.cards=old.cards.slice(0,4);delete old.setupOptions
 old.cards[0].photo='pic'
 u.roster.push({id:'custom',name:'Мой боец',source:'Моя коробка'})
 const db={games:[old,u,c],sessions:{thrones:create(4,[],[])},matches:[{boxes:['Старая коробка']}],photos:{pic:'data'},drafts:{'city-match':{extras:['x1']}}}
 const before=structuredClone(db),defaults=[g,file('unmatched'),file('city')]
 assert.ok(upgradeCatalog(db,defaults))
 assert.equal(old.cards[0].photo,'pic')
 assert.equal(old.cards.filter(isPhysical).length,10)
 assert.equal(u.allowFanCharacters,true);assert.equal(c.allowFanCharacters,false)
 assert.equal(c.showExpansions,false);assert.equal(u.showExpansions,false)
 assert.equal(u.roster.at(-1).id,'custom')
 assert.deepEqual(db.drafts['city-match'].extras,[])
 for(const k of ['matches','sessions','photos'])assert.deepEqual(db[k],before[k])
 old.cards.pop()
 assert.equal(upgradeCatalog(db,defaults),false)
 assert.equal(old.cards.filter(isPhysical).length,9)
})
test('Пользовательская четвёртая колода сохраняется без новых дубликатов',()=>{
 const old=structuredClone(g);delete old.catalogVersion
 old.decks[3]={...old.decks[3],id:'custom',name:'Вестерос 4',requiresOption:null}
 old.cards=[...old.cards.slice(0,4),{...old.cards[0],id:'local',deck:'custom'}]
 upgradeCatalog({games:[old]},[g])
 assert.equal(old.decks.length,4);assert.equal(old.decks[3].requiresOption,'targaryen')
 assert.equal(old.cards.length,5)
})

test('Новое оформление обновляет установленную тему без замены её колод и карт',()=>{
 const old=structuredClone(g)
 delete old.designVersion;delete old.visual
 old.theme={bg:'#666'}
 old.cards[0].photo='local-photo'
 const priorCards=structuredClone(old.cards)
 const db={games:[old],sessions:{thrones:create(5,['x1'],opts)}}
 const session=structuredClone(db.sessions.thrones)
 assert.ok(upgradeCatalog(db,[g]))
 assert.deepEqual(old.theme,g.theme)
 assert.deepEqual(old.visual,g.visual)
 assert.deepEqual(old.cards,priorCards)
 assert.deepEqual(db.sessions.thrones,session)
 assert.equal(upgradeCatalog(db,[g]),false)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {upgradeCatalog} from '../dist/data/upgrades.js'
import {verify} from '../dist/engine/backup.js'
import {createSession,current,restoreExiled} from '../dist/engine/decks.js'
import {activeAttempt,attemptsFor,completedQuests,dungeonAttempt,dungeonBooks,dungeonDraft,explorationSearch,
 questStatus,resolveExploration} from '../dist/engine/dungeon-campaign.js'

const game=JSON.parse(readFileSync(new URL('../dist/data/dungeon-saga-origins.json',import.meta.url),'utf8'))
const id=game.id
const date='2026-12-10'
const catalogCard={id:'own',game:id,deck:'exploration',name:'Тестовая карта',effectText:'Тест',expansion:'base',type:'event',count:2}
const makeDB=()=>({version:3,games:[structuredClone(game)],profiles:[],sessions:{},trackers:{},matches:[],photos:{},drafts:{}})

test('Книги и герои издания, повторные попытки и снимок листов героев',()=>{
 assert.deepEqual(dungeonBooks(game).map(book=>book.questCount),[10,10,10,10,3])
 assert.equal(game.roster.length,10)
 const d=dungeonDraft(game,null,date)
 d.players.push({id:'madriga',name:''})
 d.solo='Саша'
 d.heroes.rordin={xp:3,gold:5,equipment:'Верёвка',talents:'Бдительность'}
 const failed=dungeonAttempt(game,d,'failed','first')
 d.heroes.rordin.xp=4
 const active=dungeonAttempt(game,d,'active','second')
 const passed=dungeonAttempt(game,d,'passed','second')
 assert.deepEqual(passed.players.map(p=>p.name),['Саша','Саша'])
 assert.deepEqual([failed.players[0].xp,passed.players[0].xp],[3,4])
 assert.equal(activeAttempt([active,failed]),active)
 assert.equal(questStatus([failed,passed]),'passed')
 assert.equal(completedQuests(attemptsFor([failed,passed],id,'base')),1)
 const db=makeDB()
 db.matches=[passed,failed]
 db.drafts[id+'-campaign']=d
 assert.deepEqual(verify(JSON.parse(JSON.stringify(db))),[])
})

test('Владыка записывается отдельно, а герой сохраняет развитие вне отряда',()=>{
 const d=dungeonDraft(game,null,date)
 d.mode='overlord'
 d.players[0].name='Алёна'
 d.overlord='Алёна'
 assert.throws(()=>dungeonAttempt(game,d,'passed','try'),/имя Владыки/)
 d.overlord='Саша'
 d.heroes.madriga={xp:7,gold:15,equipment:'Фонарь',talents:''}
 assert.equal(dungeonAttempt(game,d,'passed','try').dungeonQuest.overlord,'Саша')
 const next=dungeonDraft(game,{...d,number:2},date)
 assert.equal(next.heroes.madriga.xp,7)
 assert.ok(!next.players.some(hero=>hero.id==='madriga'))
})

test('Обыск сундука открывает карты по очереди, сброс возвращается в колоду',()=>{
 let s=createSession({...game,cards:[catalogCard]},{ordered:true})
 s=explorationSearch(s,2)
 const first=current(s).open
 assert.equal(s.explorationRemaining,1)
 s=resolveExploration(s,true)
 const second=current(s).open
 assert.notEqual(first,second)
 assert.deepEqual(current(s).exiled,[first])
 s=resolveExploration(s,false)
 assert.equal(current(s).open,null)
 assert.deepEqual(current(s).discard,[second])
 s=explorationSearch(s,1)
 assert.equal(current(s).open,second)
 s=restoreExiled(s,'exploration',first,'discard')
 assert.deepEqual(current(s).discard,[first])
 const db=makeDB()
 db.games[0].cards=[catalogCard]
 db.sessions[id]=s
 assert.deepEqual(verify(JSON.parse(JSON.stringify(db))),[])
})

test('Обновление один раз удаляет прежние данные только Dungeon Saga Origins',()=>{
 const db=makeDB(),other='unmatched'
 db.games[0]={...db.games[0],catalogVersion:1,cards:[{...catalogCard,photo:'old'},{...catalogCard,photo:'shared'}],
  counters:[{id:'bossHp'}]}
 db.games.push({id:other,cards:[{photo:'shared'}]})
 db.photos={old:'photo',shared:'photo',unrelated:'photo'}
 db.matches=[{game:id},{game:other}]
 db.sessions[id]={cards:[{photo:'old'}]}
 db.drafts[id+'-start']={}
 db.drafts[other+'-match']={}
 assert.equal(upgradeCatalog(db,[game]),true)
 assert.deepEqual(db.matches,[{game:other}])
 assert.deepEqual(db.drafts,{[other+'-match']:{}})
 assert.deepEqual(db.photos,{shared:'photo',unrelated:'photo'})
 assert.deepEqual(db.games[0].cards,[])
 assert.ok(!db.sessions[id])
 assert.ok(!db.games[0].counters)
 db.games[0].cards.push(catalogCard)
 assert.equal(upgradeCatalog(db,[game]),false)
 assert.deepEqual(db.games[0].cards,[catalogCard])
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {upgradeCatalog} from '../dist/data/upgrades.js'
import {verify} from '../dist/engine/backup.js'
import {cycladesColors,cycladesFormats,cycladesGroups,cycladesMatch,cycladesStandings,cycladesStats} from '../dist/engine/cyclades.js'

const game=JSON.parse(readFileSync(new URL('../dist/data/cyclades.json',import.meta.url),'utf8'))
const data=(format,points,gold={})=>({
 format,date:'2026-12-10',extras:[],note:'',minutes:null,gold,
 players:points.map((number,index)=>({
  name:'Игрок '+(index+1),colors:Object.keys(cycladesColors).slice(format==='duel'?index*2:index,format==='duel'?index*2+2:index+1),
  points:[number],heroes:[]
 }))
})
const db=()=>({version:3,games:[structuredClone(game)],profiles:[],sessions:{},trackers:{},matches:[],photos:{},drafts:{}})

test('Легендарное издание поддерживает все штатные форматы и обе фракции в дуэли',()=>{
 assert.deepEqual(Object.values(cycladesFormats).map(({mode,size})=>[mode,size]),[
  ['duel',2],['standard',3],['standard',4],['standard',5],['teams',4],['teams',6]
 ])
 assert.deepEqual(cycladesGroups('teams6').map(g=>g.indices),[[0,1],[2,3],[4,5]])
 const duel=data('duel',[3,1])
 const match=cycladesMatch(game,duel)
 assert.deepEqual(match.players[0].colors,['yellow','green'])
 assert.deepEqual(match.players.map(p=>p.win),[true,false])
 assert.equal(game.roster.filter(hero=>hero.expansion==='base').length,9)
 assert.equal(game.roster.filter(hero=>hero.expansion==='maelstrom').length,7)
 duel.players[1].colors[0]='yellow'
 assert.throws(()=>cycladesMatch(game,duel),/разные цвета/)
})

test('Золото требуется только у лидеров, при повторном равенстве победа общая',()=>{
 const group=data('standard4',[3,3,2,0])
 assert.deepEqual(cycladesStandings(group).tied,['1','2'])
 assert.throws(()=>cycladesMatch(game,group),/золото у лидеров/)
 group.gold={'1':0,'2':0,'3':8}
 const shared=cycladesMatch(game,group)
 assert.deepEqual(shared.players.map(p=>p.win),[true,true,false,false])
 assert.deepEqual(shared.cyclades.gold,{'1':0,'2':0})
 group.gold['2']=2
 assert.deepEqual(cycladesMatch(game,group).players.map(p=>p.win),[false,true,false,false])
 group.players[3].points=[null]
 assert.throws(()=>cycladesMatch(game,group),/метрополии каждого/)
})

test('Командные метрополии суммируются, а статистика считает личные метрополии и победы',()=>{
 const team=data('teams6',[2,1,1,2,1,0],{'1':2,'2':0})
 team.extras=['maelstrom']
 team.minutes=95
 team.players[0].heroes=['heracles','pandora']
 const match=cycladesMatch(game,team)
 assert.deepEqual(match.players.map(p=>p.win),[true,true,false,false,false,false])
 assert.deepEqual(match.players[0].cycladesHeroes.map(p=>p.name),['Пандора','Геракл'])
 assert.deepEqual(match.boxes,['Мальстрём'])
 assert.equal(match.duration,95*60000)
 const again=cycladesMatch(game,data('standard3',[1,3,0]))
 assert.deepEqual(cycladesStats([match,again]).find(p=>p.name==='Игрок 1'),
  {name:'Игрок 1',played:2,wins:1,metropolises:3})
 const state=db()
 state.matches=[{...match,id:'one',game:game.id,title:game.name},{...again,id:'two',game:game.id,title:game.name}]
 state.drafts[game.id+'-match']=team
 assert.deepEqual(verify(JSON.parse(JSON.stringify(state))),[])
})

test('Миграция удаляет старые партии Киклад и сохраняет новые и данные других игр',()=>{
 const state=db(),id=game.id
 Object.assign(state.games[0],{catalogVersion:1,auction:{},counters:[],matchResult:{},players:{min:2,max:5}})
 state.matches=[{game:id},{game:'unmatched'}]
 state.profiles=['Саша']
 state.trackers[id]={}
 state.drafts[id+'-start']={}
 state.drafts['unmatched-match']={}
 assert.equal(upgradeCatalog(state,[game]),true)
 assert.deepEqual(state.matches,[{game:'unmatched'}])
 assert.deepEqual(state.trackers,{})
 assert.deepEqual(state.drafts,{'unmatched-match':{}})
 assert.deepEqual(state.profiles,['Саша'])
 assert.equal(state.games[0].players.max,6)
 assert.ok(!state.games[0].auction)
 state.matches.push({game:id})
 assert.equal(upgradeCatalog(state,[game]),false)
 assert.deepEqual(state.matches,[{game:'unmatched'},{game:id}])
})

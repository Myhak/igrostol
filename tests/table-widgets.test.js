import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {validate} from '../dist/engine/config.js'
import {createSession,act,select,undo} from '../dist/engine/decks.js'
import {verify} from '../dist/engine/backup.js'
import {upgradeCatalog} from '../dist/data/upgrades.js'
import {stats,freshTimers,heroesStandings} from '../dist/engine/records.js'
import {progressionBoxes,visibleRoster,draftActors,dealRoles,initialWidgets,makeWidgetSession,applyWidget,widgetCounter,
 undoWidget,resultForWidgets,syncCardWidgets} from '../dist/engine/table-widgets.js'

const load=name=>JSON.parse(readFileSync(new URL('../dist/data/'+name+'.json',import.meta.url),'utf8'))
const games=load('index').map(load)
const rows=(count,actors=[])=>Array.from({length:count},(_,i)=>({name:'Игрок '+(i+1),actor:actors[i]||''}))
const zero=()=>0
const roundTrip=value=>JSON.parse(JSON.stringify(value))
const step=(game,state,id,step=1,seat=-1)=>applyWidget(game,state,{type:'counter',id,step,seat})
const blank=()=>({version:3,games,profiles:[],sessions:{},trackers:{},matches:[],photos:{},drafts:{}})

test('Предел здоровья босса выдерживает сохранение, чтение и отмену',()=>{
 const def={id:'bossHp',label:'HP босса',min:0,initial:10,max:20}
 const g={...load('dungeon-saga-origins'),counters:[def]}
 let s={...createSession(g),widgets:initialWidgets(g,rows(2))}
 for(let i=0;i<25;i++)s=step(g,s,def.id)
 assert.equal(widgetCounter(s,def,-1).value,20)
 assert.equal(step(g,s,def.id),s)
 assert.equal(widgetCounter(undoWidget(roundTrip(s)),def,-1).value,19)
 const db=blank()
 db.drafts['pathologic-timers']={players:[],extras:[],timers:freshTimers()}
 assert.deepEqual(verify(roundTrip(db)),[])
})
test('Ручной выбор сохраняет уникальных персонажей и фракции',()=>{
 const cinema=load('spooktacular'),s=makeWidgetSession(cinema,rows(2,['charles','doctor']))
 assert.throws(()=>applyWidget(cinema,s,{type:'seat-actor',seat:1,value:'charles'}),/уже выбран/)
 assert.equal(s.widgets.seats[1].actor,'doctor')
 const forest=load('defenders-of-the-wild'),actor=forest.roster[0]
 const other=forest.roster.find(row=>row.faction===actor.faction&&row.id!==actor.id)
 const table={...createSession(forest),widgets:initialWidgets(forest,rows(2,[actor.id]))}
 assert.ok(other)
 assert.throws(()=>applyWidget(forest,table,{type:'seat-actor',seat:1,value:other.id}),/фракция уже выбрана/)
})

test('Счётчики соблюдают пределы, выделяют порог угрозы и точно отменяются в партии с колодой',()=>{
 const def={id:'hunger',label:'Голод',min:0,initial:0,max:10,warnAt:7}
 const g={...load('maximum-apocalypse'),counters:[{id:'day',label:'День',min:1,initial:1},def]}
 let state={...createSession(g),widgets:initialWidgets(g,rows(1))}
 const first=state
 assert.equal(step(g,state,'hunger',-1),state)
 for(let n=0;n<7;n++)state=step(g,state,'hunger')
 assert.deepEqual(widgetCounter(state,def),{value:7,max:10,danger:false,alert:true,goal:undefined})
 const saved=state
 for(let n=0;n<5;n++)state=step(g,state,'hunger')
 assert.equal(widgetCounter(state,def).value,10)
 assert.equal(step(g,state,'hunger'),state)
 for(let n=0;n<3;n++)state=undo(roundTrip(state))
 assert.deepEqual(state,saved)
 assert.equal(widgetCounter(first,g.counters[0]).max,undefined)
 const copy=blank();copy.sessions[g.id]=state
 assert.deepEqual(verify(roundTrip(copy)),[])
})

test('Смена локации устанавливает её лимит, сбрасывает метки и отменяется одной операцией',()=>{
 const g=load('hogwarts-battle'),def=g.counters[0]
 const start={...createSession(g,{ordered:true,players:2}),widgets:initialWidgets(g,rows(2))}
 let s=select(start,'locations')
 s=syncCardWidgets(g,s,act(s,{type:'draw'}))
 assert.equal(widgetCounter(s,def).max,4)
 s=step(g,step(g,s,'control'),'control')
 const moved=syncCardWidgets(g,s,act(s,{type:'next'}))
 assert.equal(widgetCounter(moved,def).max,5)
 assert.equal(widgetCounter(moved,def).value,0)
 assert.deepEqual(undo(roundTrip(moved)),s)
 assert.deepEqual(progressionBoxes(g,'y4'),['y1','y2','y3','y4'])
 assert.ok(!visibleRoster(g,['y1']).some(row=>row.id==='luna'))
 assert.ok(visibleRoster(g,['y1','x1']).some(row=>row.id==='luna'))
})

test('Фазы переходят к новой эпохе, останавливаются на четвёртой и поддерживают отмену',()=>{
 const g=load('deal-with-the-devil')
 g.phases={roundLabel:'Эпоха',rounds:4,steps:['А','Б','В','Г','Д']}
 const initial=makeWidgetSession(g,rows(4,['mortal','mortal','cultist','devil']))
 let s=initial
 for(let n=0;n<5;n++)s=applyWidget(g,s,{type:'phase'})
 assert.deepEqual(s.widgets.phase,{round:2,step:0,done:false})
 assert.deepEqual(undoWidget(s).widgets.phase,{round:1,step:4,done:false})
 for(let n=0;n<15;n++)s=applyWidget(g,s,{type:'phase'})
 assert.deepEqual(s.widgets.phase,{round:4,step:4,done:true})
 assert.equal(applyWidget(g,s,{type:'phase'}),s)
 const edited=applyWidget(g,s,{type:'score',seat:0,index:2,value:-3})
 assert.equal(resultForWidgets(g,edited).players[0].total,-3)
 assert.deepEqual(undoWidget(edited),s)
})

test('Контракты сохраняют результат по очкам и поддерживают отмену без фаз',()=>{
 const g=load('deal-with-the-devil'),s=makeWidgetSession(g,rows(4,['mortal','mortal','cultist','devil']))
 const edited=applyWidget(g,s,{type:'score',seat:3,index:0,value:15})
 const record=resultForWidgets(g,edited)
 assert.equal(edited.widgets.phase,undefined)
 assert.deepEqual(record.summary,[])
 assert.equal(record.players[3].total,15)
 assert.equal(record.players[3].win,true)
 assert.deepEqual(undoWidget(edited),s)
})

test('Драфт выбирает разные фракции, учитывает коробки и добавляет Электрона в соло',()=>{
 const defenders=load('defenders-of-the-wild'),factions=draftActors(defenders,4,[],[],null,zero)
 assert.equal(new Set(factions.map(id=>defenders.roster.find(row=>row.id===id).faction)).size,4)
 const newLeader=draftActors(defenders,4,[],factions,0,zero)
 assert.notEqual(newLeader[0],factions[0]);assert.deepEqual(newLeader.slice(1),factions.slice(1))
 const heroes=load('geroi-3'),bonus={id:'bonus',name:'Дополнительная фракция',source:'Герои',expansion:'x1'}
 const optional={...heroes,roster:[heroes.roster[0],bonus]}
 assert.throws(()=>draftActors(optional,2,[],[],null,zero),/не хватает/)
 assert.deepEqual(new Set(draftActors(optional,2,['x1'],[],null,zero)),new Set([heroes.roster[0].id,'bonus']))
 const rerolled=draftActors({...heroes,draft:{...heroes.draft,allowRerollOne:true}},2,[],['mushroom','lizards'],0,zero)
 assert.notEqual(rerolled[0],'mushroom');assert.notEqual(rerolled[0],'lizards');assert.equal(rerolled[1],'lizards')
 assert.equal(visibleRoster(heroes,[]).length,6)
 assert.equal(visibleRoster(heroes,['x1']).length,12)
 assert.equal(visibleRoster(heroes,['x1','x2']).length,18)
 const spook=load('spooktacular'),s=makeWidgetSession(spook,rows(1,['regoo']))
 assert.equal(s.widgets.seats[1].name,'Электрон');assert.ok(s.widgets.seats[1].bot)
 assert.throws(()=>makeWidgetSession(spook,rows(1,['killtron'])),/другого персонажа/)
 const pts=step(spook,s,'fear',5,1),record=resultForWidgets(spook,pts)
 assert.deepEqual(record.players.map(p=>[p.total,p.win]),[[0,false],[5,true]])
})

test('Правила Fluxx переключаются, возвращаются к базе и записывают выигравшую цель',()=>{
 const g=load('fluxx-alice'),s=makeWidgetSession(g,rows(2))
 const next=applyWidget(g,s,{type:'rule',id:'draw',step:1})
 assert.equal(next.widgets.rules.draw,'2')
 const reset=applyWidget(g,next,{type:'reset-rules'})
 assert.deepEqual(reset.widgets.rules,s.widgets.rules);assert.deepEqual(undoWidget(reset),next)
 assert.throws(()=>resultForWidgets(g,s,{winner:0}),/Выигравшая цель/)
 const withGoal=applyWidget(g,s,{type:'match-field',id:'goal',value:'Два чая'})
 assert.equal(resultForWidgets(g,withGoal,{winner:0}).tableFields[0].value,'Два чая')
})

test('Карандашные отметки и выбранный победитель сохраняются в копиях партии и отменяются',()=>{
 const heroes=load('geroi-3'),fluxx=load('fluxx-alice')
 heroes.visual.sheetMarks=16
 const campaign=makeWidgetSession(heroes,rows(2,['mushroom','dark-elves']))
 const marks={type:'sheet-mark',seat:0,index:2,value:true}
 const marked=applyWidget(heroes,campaign,marks)
 assert.deepEqual(marked.widgets.seats[0].marks,[2])
 assert.equal(applyWidget(heroes,marked,marks),marked)
 assert.deepEqual(undoWidget(roundTrip(marked)),campaign)
 assert.throws(()=>applyWidget(heroes,marked,{...marks,index:16}),/Отметка недоступна/)
 const story=makeWidgetSession(fluxx,rows(2))
 const selected=applyWidget(fluxx,story,{type:'winner',value:0})
 assert.equal(selected.widgets.winner,0)
 assert.deepEqual(undoWidget(roundTrip(selected)),story)
 assert.throws(()=>applyWidget(fluxx,selected,{type:'winner',value:2}),/Выберите победителя/)
 const copy=blank()
 copy.trackers[heroes.id]=marked
 copy.trackers[fluxx.id]=selected
 assert.deepEqual(verify(roundTrip(copy)),[])
})

test('Журнал Героев сравнивает остаток ресурсов только у лидеров с равными ПО',()=>{
 const scores=[{points:[9,1],remainingResources:2},{points:[10],remainingResources:null},{points:[9],remainingResources:100}]
 const unresolved=heroesStandings(scores)
 assert.deepEqual(unresolved.tied,[0,1])
 assert.equal(unresolved.needsResources,true)
 assert.ok(unresolved.players.every(p=>!p.win))
 scores[1].remainingResources=3
 assert.deepEqual(heroesStandings(scores).players.map(p=>p.win),[false,true,false])
 scores[1].remainingResources=2
 assert.deepEqual(heroesStandings(scores).players.map(p=>p.win),[true,true,false])
 scores[1].points=[11]
 scores[1].remainingResources=null
 assert.deepEqual(heroesStandings(scores).players.map(p=>p.win),[false,true,false])
})

test('Аукцион держит Аполлона последним, переносит игрока между богами и сбрасывает ставки',()=>{
 const g={...load('cyclades'),auction:{gods:[
  {id:'ares',name:'Арес'},{id:'poseidon',name:'Посейдон'},{id:'zeus',name:'Зевс'},
  {id:'athena',name:'Афина'},{id:'apollo',name:'Аполлон',fixedLast:true}
 ]},counters:[{id:'metropolises',label:'Метрополии',min:0,initial:0,max:3,scope:'player',goalByPlayers:{2:3,4:2}}]}
 const s=makeWidgetSession(g,rows(2))
 const bid=applyWidget(g,s,{type:'bid-seat',id:'ares',seat:0})
 const raised=applyWidget(g,bid,{type:'bid-step',id:'ares',step:1})
 assert.equal(raised.widgets.auction.bids.ares.value,2)
 const moved=applyWidget(g,raised,{type:'bid-seat',id:'zeus',seat:0})
 assert.deepEqual(moved.widgets.auction.bids,{zeus:{seat:0,value:1}})
 const again=applyWidget(g,moved,{type:'auction-round'},zero)
 assert.notDeepEqual(again.widgets.auction.order,s.widgets.auction.order)
 assert.equal(again.widgets.auction.order.at(-1),'apollo');assert.deepEqual(again.widgets.auction.bids,{})
 assert.deepEqual(undoWidget(again),moved)
 assert.equal(widgetCounter(s,g.counters[0],0).goal,3)
 assert.equal(widgetCounter(makeWidgetSession(g,rows(4)),g.counters[0],0).goal,2)
})

test('Тайная раздача сохраняет состав на 4–7 игроков и раскрывает роль после выбывания',()=>{
 const g=load('bang-star-wars')
 g.roleDeal.healthCounter='lives'
 g.counters=[{id:'lives',label:'Жизни',scope:'player',min:0,max:5,initial:4,eliminateAt:0}]
 for(const n of [4,5,6,7]){
  const roles=dealRoles(g.roleDeal,n,zero)
  assert.deepEqual(Object.fromEntries([...new Set(roles)].map(role=>[role,roles.filter(r=>r===role).length])),g.roleDeal.counts[n])
 }
 let s=makeWidgetSession(g,rows(4),[],zero)
 const seat=s.widgets.roles.assignments.indexOf('rebel')
 assert.throws(()=>applyWidget(g,s,{type:'role-reveal',seat}),/после выбывания/)
 for(let n=0;n<4;n++)s=step(g,s,'lives',-1,seat)
 s=applyWidget(g,s,{type:'role-reveal',seat})
 assert.deepEqual(s.widgets.roles.revealed,[seat])
 const next=applyWidget(g,s,{type:'role-next'}),copy=blank()
 copy.trackers[g.id]=next
 assert.deepEqual(verify(roundTrip(copy)),[])
 assert.deepEqual(undoWidget(next),s)
 assert.equal(resultForWidgets(g,next,{side:'rebels'}).players[seat].survived,false)
})

test('Равенство жетонов возвращает победу Ищейке, результаты агрегируются по сторонам',()=>{
 const g=load('sobakistan'),s=makeWidgetSession(g,rows(3,['hound','liaison','wolf']))
 const equal=resultForWidgets(g,s)
 assert.deepEqual(equal.players.map(p=>p.win),[true,false,false]);assert.equal(equal.tableSide,'Старшая Ищейка')
 const moved=applyWidget(g,s,{type:'match-field',id:'wolves-evidence',value:2}),wolves=resultForWidgets(g,moved)
 assert.deepEqual(wolves.players.map(p=>p.win),[false,true,true])
 assert.deepEqual(new Map(stats([equal,wolves]).sides),new Map([['Волчье Сопротивление',1],['Старшая Ищейка',1]]))
})

test('Все 21 конфига валидны, в колодах новых игр по 3–5 примеров',()=>{
 assert.equal(games.length,21)
 for(const g of games){assert.deepEqual(validate(g).errors,[],g.id);assert.ok(g.catalogVersion>=1,g.id)}
 for(const g of games.slice(9).filter(game=>game.modules.includes('decks')&&game.resultMode!=='dungeon-campaign')){
  for(const d of g.decks){
   const cards=g.cards.filter(c=>c.deck===d.id)
   assert.ok(cards.length>=3&&cards.length<=5,g.id+' · '+d.id)
   assert.ok(cards.every(c=>c.sample&&c.name&&c.effectText&&Number.isInteger(c.count)),d.id)
  }
 }
 const g=load('defenders-of-the-wild'),s=createSession(g)
 assert.equal(s.decks[0].pile.length,13)
})

test('Каталог добавляет 12 новых игр в старую базу без изменений её данных или дубликатов',()=>{
 const copy=blank(),previous=games.slice(0,9)
 copy.games=roundTrip(previous)
 copy.games[0].cards[0].effectText='Пользовательский текст';copy.games[0].cards[0].photo='my-photo'
 copy.games[5].roster.push({id:'mine',name:'Мой боец',source:'Домашняя коробка'})
 copy.photos['my-photo']='data:image/jpeg;base64,AA=='
 copy.sessions[previous[0].id]=createSession(previous[0])
 copy.profiles.push('Марина')
 copy.matches.push({id:'m1',game:'unmatched',title:'Unmatched',date:'2026-12-07',boxes:[],players:[{name:'Марина',win:true}]})
 const before=roundTrip(copy)
 assert.ok(upgradeCatalog(copy,games));assert.equal(copy.games.length,21)
 assert.deepEqual(copy.games.slice(0,9),before.games)
 for(const key of ['photos','sessions','matches','profiles','trackers','drafts'])assert.deepEqual(copy[key],before[key])
 assert.equal(upgradeCatalog(copy,games),false);assert.deepEqual(verify(roundTrip(copy)),[])
})

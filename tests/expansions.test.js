import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {validate,setupRules,isPhysical} from '../dist/engine/config.js'
import {createSession,act,select,undo,schedule,setPlayers,adjustCounter,counterValue,setDanger,visits,nextRound,roundOptions,turnRoundPage,rollDice,
 outerSeats,setOuterSeat,rollCustomDice,influenceOrder,moveInfluence} from '../dist/engine/decks.js'
import {upgradeCatalog,withSpawnLevels} from '../dist/data/upgrades.js'

const file=name=>JSON.parse(readFileSync(new URL('../dist/data/'+name+'.json',import.meta.url)))
const g=file('thrones'), opts=['targaryen']
const create=(players,expansions,setupOptions)=>createSession(g,{players,expansions,setupOptions,ordered:true})
test('Обновление Unmatched удаляет сохранённый HP только у отключённого трекера',()=>{
 const fresh=file('unmatched'),old=structuredClone(fresh),custom={...structuredClone(old),id:'custom-adventure'}
 old.catalogVersion=6
 delete old.adventure.trackHealth;delete custom.adventure.trackHealth
 const player={name:'Маша',health:{hp:9,sidekicks:[{name:'Помощник',hp:2}],deck:10,tokens:3},win:true,points:[5]}
 const matches=[{game:old.id,players:[structuredClone(player)]},{game:custom.id,players:[structuredClone(player)]}]
 const drafts={[old.id+'-match']:{players:[structuredClone(player)]}}
 const db={games:[old,custom],matches,drafts}
 assert.ok(upgradeCatalog(db,[fresh]))
 assert.equal(old.adventure.trackHealth,false)
 assert.equal(Object.hasOwn(matches[0].players[0],'health'),false)
 assert.equal(Object.hasOwn(drafts[old.id+'-match'].players[0],'health'),false)
 assert.deepEqual(matches[0].players[0].points,[5])
 assert.deepEqual(matches[1].players[0],player)
 assert.equal(upgradeCatalog(db,[fresh]),false)
})
for(const [players,extras,choice,expected] of [
 [4,[],opts,false],[4,['x2'],opts,false],[3,['x1'],opts,false],
 [4,['x1'],[],false],[4,['x1'],opts,true],[7,['x1'],[],false],
 [7,['x1','x2'],opts,true],[8,['x1'],[],true]
]){
 test('Вестерос IV · '+players+' игроков · '+extras+' · '+choice+' → '+expected,()=>{
  const s=create(players,extras,choice)
  assert.equal(s.decks.some(d=>d.id==='w3'),expected)
  assert.deepEqual(schedule(s,'westeros').map(x=>x.deck),expected?['w0','w1','w2','w3']:['w0','w1','w2'])
  assert.equal(s.cards.filter(c=>c.deck==='w3'&&isPhysical(c)).length,expected?10:0)
  assert.equal(s.decks.find(d=>d.id==='w3')?.pile.length||0,expected?10:0)
 })
}
test('Смена состава в партии не обходит ограничения дома',()=>{
 assert.throws(()=>create(8,[],opts))
 assert.throws(()=>setPlayers(create(4,['x1'],opts),3))
 assert.throws(()=>setPlayers(create(7,['x1'],[]),8))
 assert.equal(setPlayers(create(8,['x1'],[]),4).players,4)
 assert.ok(!setupRules(g,4,[],opts).options.some(o=>o.id==='targaryen'))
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
 assert.equal(isPhysical({...s.cards.find(isPhysical),photo:'my-photo'}),false)
})
test('Неизвестное условие не подключает зависимую колоду',()=>{
 const r=validate({...g,setupOptions:[]})
 assert.ok(r.errors.some(x=>x.includes('неизвестное условие')))
 assert.deepEqual(r.game.decks.map(d=>d.id),['w0','w1','w2','wildlings','objectives','iron-bank'])
})
test('Старая база получает новые настройки один раз, сохраняя фото, ростер, матчи и открытые партии',()=>{
 const old=structuredClone(g),u=file('unmatched'),c=file('city')
 for(const x of [old,u,c]){delete x.catalogVersion;delete x.allowFanCharacters;delete x.showExpansions}
 old.decks=old.decks.slice(0,3);old.cards=old.cards.slice(0,4);delete old.setupOptions
 old.cards[0].photo='pic'
 u.roster.push({id:'custom',name:'Мой боец',source:'Моя коробка'})
 const db={games:[old,u,c],sessions:{thrones:create(4,[],[])},matches:[{boxes:['Старая коробка']}],photos:{pic:'data'},drafts:{'city-match':{extras:['x1']}}}
 const before=structuredClone(db),defaults=[g,file('unmatched'),file('city')]
 assert.ok(upgradeCatalog(db,defaults))
 assert.equal(old.cards[0].photo,'pic')
 assert.equal(old.cards.filter(c=>c.deck==='w3'&&isPhysical(c)).length,10)
 assert.equal(u.allowFanCharacters,true);assert.equal(c.allowFanCharacters,false)
 assert.equal(c.showExpansions,false);assert.equal(u.showExpansions,false)
 assert.equal(u.roster.at(-1).id,'custom')
 assert.deepEqual(db.drafts['city-match'].extras,[])
 for(const k of ['matches','sessions','photos'])assert.deepEqual(db[k],before[k])
 old.cards.splice(old.cards.findIndex(c=>c.deck==='w3'&&isPhysical(c)),1)
 assert.equal(upgradeCatalog(db,defaults),false)
 assert.equal(old.cards.filter(c=>c.deck==='w3'&&isPhysical(c)).length,9)
})
test('Установленное досье получает официальные режимы и мотивы, сохраняя старые партии',()=>{
 const city=file('city'),old=structuredClone(city)
 old.catalogVersion=5
 delete old.caseOptions.modes
 old.caseOptions.scenarios=['Базовый','Сложный']
 old.caseOptions.maxRound=12
 old.caseOptions.motives=['Месть','Корысть','Киллер','Свой мотив']
 const caseFile={scenario:'Сложный',round:7,motive:'Месть'}
 const db={games:[old],matches:[{game:'city',caseFile}],drafts:{'city-match':{caseFile:{...caseFile}}}}
 assert.ok(upgradeCatalog(db,[city]))
 assert.deepEqual(old.caseOptions.modes,['Логика','Интуиция'])
 assert.deepEqual(old.caseOptions.motives,[...city.caseOptions.motives,'Свой мотив'])
 assert.equal(Object.hasOwn(old.caseOptions,'maxRound'),false)
 assert.equal(Object.hasOwn(old.caseOptions,'scenarios'),false)
 assert.deepEqual(db.matches[0].caseFile,caseFile)
 assert.deepEqual(db.drafts['city-match'].caseFile,caseFile)
 assert.equal(upgradeCatalog(db,[city]),false)
})
test('Установленный Каркассон отключает счётчик без потери записанных партий',()=>{
 const carcassonne=file('carcassonne'),old=structuredClone(carcassonne)
 old.catalogVersion=6
 delete old.trackTiles
 const matches=[{game:old.id,tiles:18,players:[{meepleColor:'#3988d5'}]}]
 const previous=structuredClone(matches)
 const db={games:[old],matches}
 assert.ok(upgradeCatalog(db,[carcassonne]))
 assert.equal(old.trackTiles,false)
 assert.equal(old.baseTiles,72)
 assert.deepEqual(matches,previous)
 assert.equal(upgradeCatalog(db,[carcassonne]),false)
})
test('Максимум Апокалипсис пополняет каталог и отключает колоду без потери старой партии',()=>{
 const fresh=file('maximum-apocalypse'),old=structuredClone(fresh)
 old.catalogVersion=1
 delete old.deckPlay
 old.expansions=old.expansions.slice(0,4)
 old.expansions.find(box=>box.id==='x2').name='Кайдзю'
 old.expansions.push({id:'x4',name:'Моя коробка'})
 old.counters=[{id:'day',initial:1},{id:'hunger',initial:0},{id:'custom',initial:2}]
 old.decks.push({...old.decks[0],id:'monsters',name:'Монстры'})
 old.cards.push({...old.cards[0],id:'own-monster',deck:'monsters',photo:'own-photo'})
 const id=fresh.id,session=createSession(old,{players:4,active:['events','monsters']})
 const db={games:[old],sessions:{[id]:session},photos:{'own-photo':'data'}}
 assert.ok(upgradeCatalog(db,[fresh]))
 assert.equal(old.expansions.find(box=>box.id==='x2').name,'Кайдзю атакуют!')
 assert.equal(old.expansions.find(box=>box.id==='x4').name,'Моя коробка')
 assert.ok(old.expansions.some(box=>box.name==='Жукогеддон'))
 assert.deepEqual(setupRules(old,4).decks.map(deck=>deck.id),['events','scavenge'])
 assert.deepEqual(old.counters.map(counter=>counter.id),['custom'])
 assert.equal(old.cards.find(card=>card.id==='own-monster').photo,'own-photo')
 assert.strictEqual(db.sessions[id],session)
 assert.equal(upgradeCatalog(db,[fresh]),false)
})
test('Установленный Собакистан скрывает счётчик раундов и сохраняет свои счётчики',()=>{
 const fresh=file('sobakistan'),old=structuredClone(fresh)
 old.catalogVersion=1
 old.counters=[{id:'round',label:'Раунд',min:1,initial:1},{id:'custom',label:'Свой счётчик',min:0,initial:0}]
 const table={widgets:{counters:{round:4,custom:2}}}
 const db={games:[old],trackers:{[fresh.id]:table}}
 assert.ok(upgradeCatalog(db,[fresh]))
 assert.deepEqual(old.counters.map(counter=>counter.id),['custom'])
 assert.deepEqual(db.trackers[fresh.id],{widgets:{counters:{round:4,custom:2}}})
 assert.equal(upgradeCatalog(db,[fresh]),false)
})
test('Пользовательская четвёртая колода сохраняется без новых дубликатов',()=>{
 const old=structuredClone(g);delete old.catalogVersion
 old.decks[3]={...old.decks[3],id:'custom',name:'Вестерос 4',requiresOption:null}
 old.cards=[...old.cards.slice(0,4),{...old.cards[0],id:'local',deck:'custom'}]
 upgradeCatalog({games:[old]},[g])
 assert.equal(old.decks.filter(d=>/^Вестерос/.test(d.name)).length,4);assert.equal(old.decks[3].requiresOption,'targaryen')
 assert.equal(old.cards.filter(c=>c.deck==='custom').length,1)
 assert.ok(old.cards.some(c=>c.id==='local'&&c.deck==='custom'))
})
test('Одичалые и опциональный Перевес получают 9 и 24 независимых копии',()=>{
 const plain=create(4,[],[]),tides=create(4,[],['tides'])
 assert.equal(plain.decks.find(d=>d.id==='wildlings').pile.length,9)
 assert.ok(!plain.decks.some(d=>d.id==='tides'))
 assert.equal(tides.decks.find(d=>d.id==='tides').pile.length,24)
 assert.deepEqual([...new Set(tides.cards.filter(c=>c.deck==='tides').map(c=>c.modifier))],[0,1,2,3])
 const [round,threat]=g.counters
 let s=plain
 for(let i=0;i<12;i++){s=adjustCounter(s,round,1);s=adjustCounter(s,threat,1)}
 assert.deepEqual(s.widgets.counters,{round:10,'wildling-threat':12})
 assert.equal(adjustCounter(s,threat,1),s)
})
test('Обновление Вестероса убирает штатные кнопки исхода, сохраняя значение угрозы',()=>{
 const old=structuredClone(g),freshOptions=[{label:'Дозор победил → 0',value:0},{label:'Одичалые победили → −2',delta:-2}]
 old.catalogVersion=7
 old.deckPlay.counterOutcome={counter:'wildling-threat',options:freshOptions}
 const threat=old.counters.find(def=>def.id==='wildling-threat')
 const session=adjustCounter(createSession(old,{players:4,ordered:true}),threat,1)
 const before=counterValue(session,threat)
 const db={games:[old],sessions:{[old.id]:session}}
 assert.ok(upgradeCatalog(db,[g]))
 assert.equal(old.deckPlay.counterOutcome,undefined)
 assert.equal(counterValue(db.sessions[old.id],threat),before)
 assert.deepEqual(validate(old).errors,[])
})
test('Дополнения открывают отдельные колоды, а счётчики сохраняются и отменяются',()=>{
 for(const [name,id] of [['unfathomable','boons-banes'],['outer-rim','ambitions']]){
  const game=file(name)
  assert.ok(!createSession(game).decks.some(d=>d.id===id))
  assert.ok(createSession(game,{expansions:['x1']}).decks.find(d=>d.id===id).pile.length)
 }
 const game=file('unfathomable'),fuel=game.counters.find(c=>c.id==='fuel')
 const session=createSession(game,{counters:{fuel:3}})
 assert.deepEqual(session.widgets.counters,{fuel:3,food:6,sanity:6,souls:6,distance:0,ritual:0,jump:0,hull:0})
 const s=adjustCounter(session,fuel,-1)
 assert.equal(counterValue(s,fuel),2)
 assert.deepEqual(undo(JSON.parse(JSON.stringify(s))),session)
 const old={...session};delete old.widgets
 assert.equal(counterValue(old,fuel),6)
 const restored=undo(JSON.parse(JSON.stringify(adjustCounter(old,fuel,-1))))
 assert.deepEqual(restored,{...old,widgets:{seats:[],counters:{},rules:{},fields:{}}})
})
for(const name of ['game','zombicide-undead-or-alive'])test(`${name} открывает карты вручную и сохраняет старую партию и историю`,()=>{
 const fresh=file(name),old=structuredClone(fresh),bounty=old.decks.find(d=>d.id==='bounty')
 old.catalogVersion=7;old.dangerTrack=true
 if(bounty)delete bounty.hideFromLedger
 old.deckPlay={spawn:{deck:'spawn',zones:'spawn-zones',round:'round'}}
 old.counters=[{id:'spawn-zones',label:'Зоны',min:1,max:8,initial:3},{id:'round',label:'Раунд',min:1,max:30,initial:1},
  {id:'custom',label:'Свой счётчик',min:0,max:10,initial:2}]
 const initial=createSession(old,{ordered:true}),red=setDanger(act(initial,{type:'draw'}),'red')
 const db={games:[old],sessions:{[fresh.id]:red}}
 assert.ok(upgradeCatalog(db,[fresh]))
 assert.deepEqual(validate(old).errors,[])
 assert.deepEqual(old.deckPlay,{manualDraws:true})
 assert.deepEqual(old.counters.map(def=>def.id),['custom'])
 assert.equal(db.sessions[fresh.id],red)
 assert.deepEqual(visits(red),visits(undo(JSON.parse(JSON.stringify(red)))))
 if(bounty){
  assert.equal(bounty.hideFromLedger,true)
  assert.ok(red.decks.some(d=>d.id==='bounty'&&!d.hideFromLedger&&d.pile.length))
 }
 const next=act(select(createSession(old,{expansions:['x1'],ordered:true}),'spawn'),{type:'draw'})
 assert.equal(next.danger,undefined)
 assert.equal(next.history.length,1)
 assert.ok(next.cards.some(c=>c.deck==='abominations'&&c.expansion==='x1'))
 assert.ok(next.cards.some(c=>c.deck==='spawn'&&c.levels?.red>c.levels?.blue))
})
test('Новые отметки примеров добавляются к штатным копиям, сохраняя пользовательские правки',()=>{
 for(const [name,prefix] of [['game','abominations'],['zombicide-undead-or-alive','abominations'],['outer-rim','nav-encounter'],['unfathomable','waypoints']]){
  const fresh=file(name),old=structuredClone(fresh)
  old.catalogVersion=4
  const cards=old.cards.filter(c=>c.id.startsWith(prefix+'-'))
  const [stock,edited,photographed]=cards
  for(const card of [stock,edited,photographed])delete card.sample
  edited.effectText='Мой вариант';photographed.photo='Снимок'
  const custom={...stock,id:'my-card',name:'Своя карта'}
  old.cards.push(custom)
  const active=createSession(old),db={games:[old],sessions:{[old.id]:active}}
  assert.ok(upgradeCatalog(db,[fresh]));assert.equal(stock.sample,true)
  assert.equal(edited.sample,undefined);assert.equal(photographed.sample,undefined);assert.equal(custom.sample,undefined)
  assert.equal(db.sessions[old.id],active);assert.equal(upgradeCatalog(db,[fresh]),false)
 }
})
test('У Внешнего кольца четыре колоды контактов, ИИ доступен в соло, трекеры игроков независимы',()=>{
 const rim=file('outer-rim'),solo=createSession(rim),s=createSession(rim,{players:2,fameGoal:12,seats:[{name:'Ада',color:'#ccddee'}]})
 assert.equal(s.decks.filter(d=>d.id.startsWith('contact-')).length,4)
 assert.ok(solo.decks.some(d=>d.id==='ai-deck'));assert.ok(!s.decks.some(d=>d.id==='ai-deck'))
 const increased=setOuterSeat(s,0,{fame:11}),rep=setOuterSeat(increased,1,{faction:'hutt',reputation:-1})
 assert.deepEqual(outerSeats(rep).map(p=>p.fame),[11,0]);assert.equal(outerSeats(rep)[0].name,'Ада')
 assert.equal(outerSeats(rep)[1].reputation.hutt,-1);assert.deepEqual(undo(rep),increased)
 const faces=[0,5,4],roll=rollCustomDice(rim.customDice[0],3,()=>faces.shift())
 assert.deepEqual(roll.faces.map(f=>f.label),['Промах','Крит','Успех']);assert.equal(roll.successes,2)
})
test('Перестановка домов на одном треке не меняет два других и точно отменяется',()=>{
 const s=create(4,['x1'],opts),before=influenceOrder(g,s,'throne')
 const next=moveInfluence(g,s,'throne',0,1)
 assert.deepEqual(influenceOrder(g,next,'throne'),[before[1],before[0],...before.slice(2)])
 assert.deepEqual(influenceOrder(g,next,'court'),before)
 assert.deepEqual(undo(next),s)
})
test('Миграция появления зомби правит штатные образцы, сохраняя пользовательские карты и снимки партий',()=>{
 for(const name of ['game','zombicide-undead-or-alive']){
  const fresh=file(name),saved=structuredClone(fresh)
  saved.catalogVersion=2
  const recreate=c=>{
   if(!c.legacySpawn)return c
   const {legacySpawn,levels,...card}=c
   return {...card,effectText:legacySpawn.effectText,
    ...(legacySpawn.scalingText?{scaling:{type:'per-player',text:legacySpawn.scalingText}}:{})}
  }
  saved.cards=saved.cards.map(recreate)
  const legacy=saved.cards.find(c=>c.deck==='spawn'&&!c.levels)
  const edited={...legacy,effectText:'Мой текст'}
  const photographed={...legacy,photo:'мой-снимок'}
  const custom={...legacy,id:'local'}
  assert.equal(withSpawnLevels(edited,fresh.cards),edited)
  assert.equal(withSpawnLevels(photographed,fresh.cards),photographed)
  assert.equal(withSpawnLevels(custom,fresh.cards),custom)
  saved.cards.push(custom)
  const s=createSession(saved,{active:['spawn'],ordered:true})
  const db={games:[saved],sessions:{[fresh.id]:s}},before=structuredClone(s)
  assert.ok(upgradeCatalog(db,[fresh]))
  const migrated=saved.cards.find(c=>c.id===legacy.id)
  assert.ok(migrated.levels.red>migrated.levels.blue)
  assert.equal(migrated.scaling,null)
  assert.deepEqual(db.sessions[fresh.id],before)
  assert.deepEqual(withSpawnLevels(s.cards.find(c=>c.id===legacy.id),fresh.cards).levels,migrated.levels)
  assert.deepEqual(saved.cards.at(-1),custom)
  assert.ok(fresh.cards.filter(c=>c.deck==='spawn').every(c=>c.levels))
  assert.equal(upgradeCatalog(db,[fresh]),false)
 }
})
test('Разделение встреч переносит штатные карты, сохраняя пользовательскую колоду и снимки',()=>{
 const fresh=file('outer-rim'),saved=structuredClone(fresh)
 delete saved.catalogVersion
 saved.decks=saved.decks.filter(d=>d.id==='contact')
 saved.decks.push({...saved.decks[0],id:'encounter',name:'Встречи'})
 saved.cards=saved.cards.filter(c=>/^outer-rim-\d+$/.test(c.id))
 for(const c of saved.cards.slice(1))c.deck='encounter'
 saved.cards[1].photo='ship'
 saved.cards.push({...saved.cards[1],id:'local',name:'Мой маршрут'})
 const db={games:[saved],sessions:{'outer-rim':createSession(saved)},photos:{ship:'scan'}}
 const active=structuredClone(db.sessions)
 assert.ok(upgradeCatalog(db,[fresh]))
 assert.equal(saved.cards.find(c=>c.id==='outer-rim-2').deck,'nav-encounter')
 assert.equal(saved.cards.find(c=>c.id==='outer-rim-2').photo,'ship')
 assert.equal(saved.cards.find(c=>c.id==='local').deck,'encounter')
 assert.deepEqual(db.sessions,active)
 assert.equal(upgradeCatalog(db,[fresh]),false)
})
test('Новый раунд открывает Вестерос в порядке колод и отменяется одной транзакцией',()=>{
 for(const [extras,options,expected] of [[[],[],['w0','w1','w2']],[['x1'],opts,['w0','w1','w2','w3']]]){
  const s=act(create(4,extras,options),{type:'draw'})
  const round=g.counters.find(c=>c.id==='round')
  assert.deepEqual(roundOptions(s).map(p=>p.phase),['westeros'])
  const next=nextRound(s,'westeros',round,()=>0)
  assert.equal(next.history.length,s.history.length+1)
  assert.deepEqual(next.roundSheet.cards.map(c=>c.deck),expected)
  assert.equal(counterValue(next,round),2)
  assert.equal(next.selected,'w0')
  const flipped=turnRoundPage(next,1)
  assert.equal(flipped.selected,'w1')
  assert.deepEqual(visits(flipped).slice(0,expected.length).map(v=>v.deck),[...expected].reverse())
  assert.deepEqual(undo(JSON.parse(JSON.stringify(flipped))),s)
 }
 const legacy=create(4,[],[]);delete legacy.widgets;delete legacy.availableDecks
 const next=nextRound(legacy,'westeros',g.counters[0],()=>0)
 assert.deepEqual(undo(JSON.parse(JSON.stringify(next))),{...legacy,widgets:{seats:[],counters:{},rules:{},fields:{}}})
 assert.equal(roundOptions(createSession(g,{active:['w1']})).length,0)
})
test('Сценарий соблюдает число карт из каждой колоды, а утилита не выходит за границы кубика',()=>{
 const game=structuredClone(g)
 game.decks[0].scenario.count=2
 const s=createSession(game,{ordered:true})
 const next=nextRound(s,'westeros',undefined,()=>0)
 assert.deepEqual(next.roundSheet.cards.map(c=>c.deck),['w0','w0','w1','w2'])
 assert.ok(visits(next).filter(v=>v.deck==='w0').some(v=>v.discarded))
 assert.deepEqual(undo(next),s)
 const results=[0,19]
 assert.deepEqual(rollDice(2,20,()=>results.shift()),[1,20])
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

test('Оформление добавляет памятку в установленный каталог без изменения счётчиков партии',()=>{
 const fresh=file('defenders-of-the-wild'),old=structuredClone(fresh)
 delete old.designVersion;delete old.visual;delete old.turnReference
 const session={widgets:{counters:{factories:3,pollution:4,camps:5}}}
 const db={games:[old],sessions:{[fresh.id]:session}}
 assert.ok(upgradeCatalog(db,[fresh]))
 assert.deepEqual(old.turnReference,fresh.turnReference)
 assert.notEqual(old.turnReference,fresh.turnReference)
 assert.equal(db.sessions[fresh.id],session)
 assert.deepEqual(session.widgets.counters,{factories:3,pollution:4,camps:5})
 assert.equal(upgradeCatalog(db,[fresh]),false)
})
test('Новая версия обновляет штатную памятку и сохраняет пользовательскую',()=>{
 const fresh=file('pathologic'),installed=structuredClone(fresh),db={games:[installed]}
 delete installed.catalogVersion
 installed.cards=installed.cards.filter(card=>!card.catalogSince)
 const sample=fresh.cards.find(card=>card.catalogSince)
 assert.equal(upgradeCatalog(db,[fresh]),true)
 assert.ok(installed.cards.some(card=>card.id===sample.id))
 const edited={...structuredClone(fresh),catalogVersion:fresh.catalogVersion+1,turnReference:[{title:'День',steps:['Новый шаг']} ]}
 assert.equal(upgradeCatalog(db,[edited]),true)
 assert.deepEqual(installed.turnReference,edited.turnReference)
 installed.turnReference=[{title:'Моя памятка',steps:['Мои правила']}]
 assert.equal(upgradeCatalog(db,[{...edited,catalogVersion:edited.catalogVersion+1}]),true)
 assert.equal(installed.turnReference[0].title,'Моя памятка')
})
test('Обновление «Мора» удаляет штатные счётчики и сохраняет действующую партию',()=>{
 const fresh=file('pathologic'),installed=structuredClone(fresh)
 const obsolete=['day','infected','saved']
 installed.catalogVersion=1
 installed.counters=[...obsolete,'custom'].map(id=>({id,label:id,min:0,initial:0}))
 installed.visual.counterSpotlight='day'
 installed.visual.counterSpotlightMax=true
 installed.visual.counterOrder=[...obsolete,'custom']
 installed.visual.counterLabels={infected:'Заражено',saved:'Спасено',custom:'Запасы'}
 const customStep={title:'Моя памятка',steps:['Мои правила']}
 installed.turnReference.unshift(
  {title:'День и районы',steps:['Отмечайте день, заражённые и спасённые районы по состоянию города.']},
  customStep
 )
 const session=act(createSession(installed),{type:'draw'})
 session.widgets.counters={day:5,infected:3,saved:2,custom:4}
 const db={games:[installed],sessions:{pathologic:session}},before=structuredClone(session)
 assert.equal(upgradeCatalog(db,[fresh]),true)
 assert.deepEqual(installed.counters.map(row=>row.id),['custom'])
 assert.equal(installed.visual.counterSpotlight,undefined)
 assert.deepEqual(installed.visual.counterOrder,['custom'])
 assert.deepEqual(installed.visual.counterLabels,{custom:'Запасы'})
 assert.deepEqual(installed.turnReference,[customStep,...fresh.turnReference])
 assert.deepEqual(db.sessions.pathologic,before)
 assert.equal(upgradeCatalog(db,[fresh]),false)
})
test('Переход к журналу удаляет только старые партии и черновики «Бэнга»',()=>{
 const fresh=file('bang-star-wars'),id=fresh.id,installed=structuredClone(fresh)
 installed.catalogVersion=1
 installed.modules.unshift('score-tracker')
 installed.counters=[{id:'lives'}]
 installed.visual.trackerLayout='warrant'
 installed.roleDeal.roles[0].name='Шериф'
 const other={game:'carcassonne'},old={game:id}
 const db={games:[installed],matches:[old,other],trackers:{[id]:old,carcassonne:other},sessions:{[id]:old},
  drafts:{[id+'-table']:old,[id+'-match']:old,[id+'-timers']:old,[id+'-start']:old,'carcassonne-match':other},
  profiles:['Анна']}
 assert.equal(upgradeCatalog(db,[fresh]),true)
 assert.deepEqual(installed.modules,['match-log'])
 assert.deepEqual(installed.roleDeal,fresh.roleDeal)
 assert.equal(installed.counters,undefined)
 assert.equal(installed.visual.trackerLayout,undefined)
 assert.deepEqual(db.matches,[other])
 assert.deepEqual(db.trackers,{carcassonne:other})
 assert.deepEqual(db.sessions,{})
 assert.deepEqual(db.drafts,{'carcassonne-match':other})
 assert.deepEqual(db.profiles,['Анна'])
 const created={game:id,tableSide:'Империя'}
 db.matches.push(created)
 db.drafts[id+'-match']={tableSide:'rebels'}
 assert.equal(upgradeCatalog(db,[fresh]),false)
 assert.deepEqual(db.matches,[other,created])
 assert.deepEqual(db.drafts[id+'-match'],{tableSide:'rebels'})
})
test('Обновление контрактов очищает «Сделку с дьяволом» один раз',()=>{
 const fresh=file('deal-with-the-devil'),id=fresh.id,installed=structuredClone(fresh)
 installed.catalogVersion=1
 installed.phases={roundLabel:'Эпоха',rounds:4,steps:['Доход']}
 const old={game:id},other={game:'carcassonne'}
 const db={games:[installed],matches:[old,other],trackers:{[id]:old},sessions:{[id]:old},
  drafts:{[id+'-table']:old,[id+'-timers']:old,'carcassonne-match':other}}
 assert.equal(upgradeCatalog(db,[fresh]),true)
 assert.deepEqual(installed.players,{min:4,max:4})
 assert.equal(installed.phases,undefined)
 assert.deepEqual(db.matches,[other])
 assert.deepEqual(db.trackers,{})
 assert.deepEqual(db.sessions,{})
 assert.deepEqual(db.drafts,{'carcassonne-match':other})
 const created={game:id,summary:[]}
 db.matches.push(created)
 db.trackers[id]=created
 assert.equal(upgradeCatalog(db,[fresh]),false)
 assert.deepEqual(db.matches,[other,created])
 assert.equal(db.trackers[id],created)
})
test('Переход Героев к журналу удаляет только старые партии Героев',()=>{
 const fresh=file('geroi-3'),id=fresh.id,installed=structuredClone(fresh)
 installed.catalogVersion=1
 installed.modules.push('score-tracker')
 installed.scores=['Очки']
 installed.counters=[{id:'round'}]
 installed.roster=installed.roster.filter(row=>!row.expansion)
 installed.expansions[1].name='Совместимость: Герои'
 const old={game:id},other={game:'carcassonne'}
 const db={games:[installed],matches:[old,other],trackers:{[id]:old},drafts:{[id+'-table']:old}}
 assert.equal(upgradeCatalog(db,[fresh]),true)
 assert.deepEqual(installed.modules,['match-log'])
 assert.deepEqual(installed.scores,fresh.scores)
 assert.deepEqual(installed.roster,fresh.roster)
 assert.equal(installed.expansions[1].name,'Герои')
 assert.equal(installed.counters,undefined)
 assert.deepEqual(db.matches,[other])
 assert.deepEqual(db.trackers,{})
 assert.deepEqual(db.drafts,{})
 const created={game:id,labels:fresh.scores}
 db.matches.push(created)
 assert.equal(upgradeCatalog(db,[fresh]),false)
 assert.deepEqual(db.matches,[other,created])
})

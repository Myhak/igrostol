// Rendering smoke tests use a tiny document stub. No browser APIs are simulated
// for layout, image decoding, IndexedDB or service-worker installation.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createSession,act,current,cardFor,select} from '../dist/engine/decks.js'
import {initialWidgets,makeWidgetSession,syncCardWidgets} from '../dist/engine/table-widgets.js'
import {hasDeckWidgets,hasTableWidgets} from '../dist/engine/widget-config.js'
const stub=()=>({innerHTML:'',addEventListener(){},removeAttribute(){},setAttribute(){},style:{setProperty(){}},contains(){return false},append(){},showModal(){this.open=true},close(){this.open=false}})
const nodes=Object.fromEntries(['#table','.bar','dialog','#warning','#toast'].map(n=>[n,stub()]))
const dialogEvents={}
nodes.dialog.addEventListener=(type,listener)=>dialogEvents[type]=listener
globalThis.document={...stub(),body:stub(),documentElement:stub(),querySelector:q=>nodes[q]||null}
globalThis.window=stub()
globalThis.location={hash:''}
globalThis.fetch=async path=>({ok:true,text:async()=>readFileSync(new URL('../dist/'+path,import.meta.url),'utf8')})
await import('../dist/app.js')
const {ctx,table,dialog}=await import('../dist/ui/common.js')
const {isArtifactDeckLayout}=await import('../dist/ui/deck-table.js')
const hasNewTable=g=>g.modules.includes('decks')?isArtifactDeckLayout(g.visual?.deckLayout):hasTableWidgets(g)
await new Promise(resolve=>setImmediate(resolve))
function render(hash){
 location.hash='#'+hash;ctx.render()
 const text=table.innerHTML
 assert.ok(!text.includes('undefined'),hash);return text
}
const navigation=()=>nodes['.bar'].innerHTML
function settings(){
 ctx.actions.gameSettings()
 const html=dialog.innerHTML
 dialog.close()
 return html
}
test('Редактор журнала пересчитывает очки, стороны, команды и результат досье',async()=>{
 const previous=ctx.db.matches,NativeFormData=globalThis.FormData
 globalThis.FormData=class extends NativeFormData{constructor(form){super();for(const [key,value] of Object.entries(form.values))this.set(key,value)}}
 try{
  const a={name:'Анна',win:true},b={name:'Борис',win:false}
  const base={date:'2026-12-07',boxes:[],players:[a,b]}
  const thrones=ctx.games.find(game=>game.id==='thrones'),dogs=ctx.games.find(game=>game.id==='sobakistan')
  const [houseA,houseB]=thrones.roster
  const [left,right]=dogs.matchResult.sides
  const tokens=dogs.matchFields.map(field=>({id:field.id,label:field.label,value:0}))
  const cases=[
   [{...base,game:'carcassonne',labels:['Очки'],players:[{...a,points:[8]},{...b,points:[1]}]},
    {'points0-0':'3','points1-0':'7'},[false,true]],
   [{...base,game:'bang-star-wars',tableSide:'Шериф и помощники',players:[{...a,role:'sheriff'},{...b,role:'outlaw'}]},
    {actor0:'sheriff',actor1:'outlaw',tableSide:'outlaws'},[false,true]],
   [{...base,game:'unmatched',mode:'teams',teamWinner:'A',players:[{...a,team:'A'},{...b,team:'B'},
     {name:'Вера',win:true,team:'A'},{name:'Дима',win:false,team:'B'}]},
    {team0:'A',team1:'B',team2:'A',team3:'B',teamWinner:'B'},[false,true,false,true]],
   [{...base,game:'city',caseFile:{scenario:'Сложный',round:2},players:[{...a,role:'r0'},{...b,role:'r1'}]},
    {actor0:'r0',actor1:'r1',motive:'',caseMode:'Интуиция',outcome:'Убийца выполнил цель'},[false,true]],
   [{...base,game:'maximum-apocalypse',outcome:'win',players:[{...a,survived:true},{...b,survived:true}]},
    {outcome:'loss',mission:'Пример',survived0:'yes'},[false,false]],
   [{...base,game:'unfathomable',faction:'Люди'}, {faction:'Гибриды',side0:'Люди',side1:'Гибриды'},[false,true]],
   [{...base,game:'outer-rim',players:[{...a,fame:2},{...b,fame:1}]},
    {ship0:'',ship1:'',ambition0:'',ambition1:'',fame0:'2',fame1:'9',win1:'yes'},[false,true]],
   [{...base,game:'thrones'}, {actor0:houseA.id,actor1:houseB.id,win1:'yes'},[false,true]],
   [{...base,game:'cyclades',labels:['Метрополии'],players:[{...a,points:[2]},{...b,points:[1]}]},
    {'points0-0':'2','points1-0':'1',tableWinner:'1'},[false,true]],
   [{...base,game:'sobakistan',tableFields:tokens,players:[{...a,role:left.roles[0]},{...b,role:right.roles[0]}]},
    {actor0:left.roles[0],actor1:right.roles[0],...Object.fromEntries(tokens.map(token=>['table-'+token.id,right.fields.includes(token.id)?'3':'0']))},[false,true]],
   [{...base,game:'fluxx-alice',tableFields:[{id:'goal',label:'Выигравшая цель',value:'Старая цель'}]},
    {'table-goal':'Новая цель',win1:'yes'},[false,true]],
   [{...base,game:'munchkin',players:[{...a,level:1,bonus:0},{...b,level:8,bonus:3}]},
    {level0:'1',bonus0:'0',level1:'9',bonus1:'3',win1:'yes'},[false,true]]
  ]
  for(const [record,fields,winners] of cases){
   ctx.db.matches=[{...record,id:'edited',title:'Тестовая партия'}]
   render('journal/'+record.game);ctx.actions.editMatch('edited')
   assert.match(dialog.innerHTML,/Редактировать матч/)
   const names=Object.fromEntries(record.players.map((player,index)=>['name'+index,player.name]))
   await dialogEvents.submit({preventDefault(){},target:{values:{...names,date:base.date,boxes:'',note:'',firstPlayer:'',...fields}}})
   assert.deepEqual(ctx.db.matches[0].players.map(p=>p.win),winners,record.game)
   assert.equal(ctx.db.matches[0].id,'edited')
   if(record.game==='munchkin')assert.equal(ctx.db.matches[0].players[1].power,12)
   if(record.game==='city'){
    assert.deepEqual(ctx.db.matches[0].caseFile,{scenario:'Сложный',round:2,motive:'',mode:'Интуиция',outcome:'Убийца выполнил цель'})
    assert.doesNotMatch(dialog.innerHTML,/name="(?:round|scenario)"/)
    assert.match(dialog.innerHTML,/<datalist id="case-motives">[\s\S]*value="Вигилант"[\s\S]*value="Шпион"/)
    ctx.actions.matchDetail('edited')
    assert.match(dialog.innerHTML,/Режим · Интуиция/)
    assert.doesNotMatch(dialog.innerHTML,/Раунд ·|Сценарий/)
   }
   if(record.game==='fluxx-alice')assert.equal(ctx.db.matches[0].tableFields[0].value,'Новая цель')
  }
 }finally{
  globalThis.FormData=NativeFormData;ctx.db.matches=previous;dialog.close()
 }
})
test('Главная выводит каталог и фильтрует три режима',()=>{
 assert.equal(ctx.games.length,21)
 assert.equal(render('').match(/class="cover(?: |")/g).length,ctx.games.length)
 for(const m of ['decks','match-log','score-tracker']){
  ctx.actions.filter(m);assert.equal(table.innerHTML.match(/class="cover(?: |")/g).length,ctx.games.filter(g=>g.modules.includes(m)).length)
 }
 ctx.actions.filter('all')
})

test('Двенадцать новых игр открывают настройку и действующий стол',()=>{
 const added=ctx.games.filter(hasNewTable)
 assert.equal(added.length,12)
 for(const g of added){
  const setup=render('game/'+g.id),decks=g.modules.includes('decks')
  if(decks&&g.visual?.deckLayout){
   assert.match(setup,/Настроить партию/)
   ctx.actions.setup()
   assert.match(dialog.innerHTML,/id="deck-setup"/)
   dialog.close()
  }else assert.ok(setup.includes(decks?'id="deck-setup"':'id="widget-setup"'),g.id)
  const count=g.players.min,rows=Array.from({length:count},(_,i)=>({name:'Игрок '+(i+1),actor:g.roster[i]?.id||''}))
  if(decks)ctx.db.sessions[g.id]={...act(createSession(g),{type:'draw'}),...(hasDeckWidgets(g)?{widgets:initialWidgets(g,rows)}:{})}
  else ctx.db.trackers[g.id]=makeWidgetSession(g,rows)
  const playing=render('game/'+g.id)
  if(decks)assert.match(playing,/<aside class="deck-table__ledger[^"]*"[\s\S]*class="deck-table__deck-actions" data-do="deckActions"/)
  if(decks&&g.visual?.deckLayout)assert.match(playing,g.counters?.length?/artifact-ledger[\s\S]*data-do="widgetStep"/:/artifact-ledger[\s\S]*data-do="switch"/)
  else if(g.visual?.matchLayout==='cinema')assert.match(playing,/cinema-tickets[\s\S]*data-do="widgetStep"/)
  else if(g.visual?.matchLayout==='warrant')assert.match(playing,/warrant-players[\s\S]*data-do="widgetStep"/)
  else if(g.visual?.matchLayout==='contract')assert.match(playing,/contract-players[\s\S]*data-widget-score/)
  else if(g.visual?.matchLayout==='atlas')assert.match(playing,/atlas-players[\s\S]*data-widget-mark/)
  else if(g.visual?.matchLayout==='storybook')assert.match(playing,/storybook-rules[\s\S]*storybook-result/)
  else if(g.visual?.matchLayout==='marble-auction')assert.match(playing,/marble-auction[\s\S]*marble-metros/)
  else assert.match(playing,/class="panel stack widget-panel"/)
  assert.match(render('journal/'+g.id),/Журнал/)
  assert.match(render('stats/'+g.id),/Статистика/)
  delete ctx.db.sessions[g.id];delete ctx.db.trackers[g.id]
 }
})
test('Открываются прежние девять игр, редакторы, настройки, журнал и статистика',()=>{
 for(const g of ctx.games){
  if(!g.visual?.style||hasNewTable(g))continue
  const fresh=render('game/'+g.id)
  if(g.visual.deckLayout)assert.match(fresh,/class="deck-table"/)
  else if(g.visual.matchLayout)assert.ok(fresh.includes('class="record-match '+g.visual.matchLayout+'-match stack"'))
  else if(g.visual.trackerLayout)assert.match(fresh,/class="dungeon-table stack"/)
  else assert.match(fresh,/class="banner artifact"/)
  assert.match(render('admin/'+g.id),/Управление/)
  ctx.actions.section('config');assert.match(table.innerHTML,/Проверить конфиг/)
  assert.match(table.innerHTML,/Данные и резервные копии/)
  assert.match(render('data'),/Поделиться файлом/)
  render('admin/'+g.id)
  if(g.modules.includes('decks')){
   ctx.actions.card('');assert.match(dialog.innerHTML,/capture="environment"/)
   const s=createSession(g);ctx.db.sessions[g.id]=act(s,{type:'draw'})
   assert.match(render('game/'+g.id),/Только сбросить/)
  }
 }
 assert.match(render('journal'),/<h1>Журнал<\/h1>/);assert.match(render('stats'),/Статистика/)
})
test('Трекер показывает уровень, итог, бой и завершение',()=>{
 const g=ctx.games.find(g=>g.modules.includes('score-tracker'))
 ctx.db.trackers[g.id]={goal:10,players:[{name:'А',level:1,bonus:2,color:'#ff0000'}],battles:[]}
 assert.match(render('game/'+g.id),/Конец партии/);assert.match(table.innerHTML,/data-do="pickFighter"/)
})
test('Команды стола меняют только выбранную партию, фото выводится без обрезки',async()=>{
 const g=ctx.games.find(game=>game.id==='white-death-demo'),s=ctx.db.sessions[g.id]=act(createSession(g),{type:'draw'})
 const c=s.cards[s.copies[s.decks[0].open]]
 c.photo='snapshot';ctx.db.photos.snapshot='data:image/jpeg;base64,AA=='
 dialog.close()
 assert.match(render('game/'+g.id),/Увеличить фото/)
 const snapshot=structuredClone(s)
 await ctx.actions.next()
 assert.notDeepEqual(ctx.db.sessions[g.id],snapshot)
 await ctx.actions.undo()
 assert.deepEqual(ctx.db.sessions[g.id],snapshot)
})
test('Белая смерть показывает колоды и выбор числа игроков без счётчиков появления',()=>{
 const g=ctx.games.find(game=>game.id==='white-death-demo')
 const previous=ctx.db.sessions[g.id]
 ctx.db.sessions[g.id]=act(select(createSession(g,{players:4,ordered:true}),'spawn'),{type:'draw'})
 try{
  const html=render('game/'+g.id)
  assert.match(html,/data-do="switch" data-k="spawn"/)
  assert.match(html,/Зомби по уровням опасности/)
  assert.doesNotMatch(html,/aria-current="true"|data-do="(?:tableCounter|newRound|spawnRound|spawnPhase)"|name="deck-danger"/)
  ctx.actions.deckMenu()
  assert.doesNotMatch(dialog.innerHTML,/Новый раунд|Фаза появления/)
  ctx.actions.setup()
  assert.doesNotMatch(dialog.innerHTML,/name="(?:counter-spawn-zones|autoRound)"/)
  ctx.actions.count()
  assert.match(dialog.innerHTML,/data-k="count:-1"[\s\S]*name="count"[\s\S]*data-k="count:1"/)
 }finally{dialog.close();ctx.db.sessions[g.id]=previous}
})
test('Живыми или мёртвыми скрывает счётчики и наградное оружие в колонке колод',()=>{
 const g=ctx.games.find(game=>game.id==='zombicide-undead-or-alive'),previous=ctx.db.sessions[g.id]
 delete ctx.db.sessions[g.id]
 try{
  assert.doesNotMatch(render('game/'+g.id),/Наградное оружие/)
  const s=createSession(g,{players:4,ordered:true})
  delete s.decks.find(d=>d.id==='bounty').hideFromLedger
  ctx.db.sessions[g.id]=act(select(s,'spawn'),{type:'draw'})
  const html=render('game/'+g.id)
  assert.match(html,/Зомби по уровням опасности/)
  assert.doesNotMatch(html,/aria-current="true"|data-k="bounty"|data-do="(?:tableCounter|newRound|spawnRound|spawnPhase)"|name="deck-danger"/)
  ctx.actions.deckMenu()
  assert.doesNotMatch(dialog.innerHTML,/Новый раунд|Фаза появления/)
  ctx.actions.pickDeck()
  assert.match(dialog.innerHTML,/data-k="bounty"/)
 }finally{dialog.close();ctx.db.sessions[g.id]=previous}
})
test('Дополнения скрыты в двух журналах, фановый персонаж доступен только в Unmatched',()=>{
 for(const id of ['unmatched','city','carcassonne']){
  const match=render('game/'+id)
  assert.equal(match.includes('name="extras"'),id==='carcassonne')
  assert.equal(match.includes('data-do="fan"'),id==='unmatched')
  if(id==='city'){assert.match(match,/Выберите роль/);assert.doesNotMatch(match,/Детектив · Базовая игра/)}
  if(id==='unmatched')assert.match(match,/Брюс Ли · Bruce Lee/)
  render('admin/'+id);ctx.actions.section('roster')
  assert.equal(table.innerHTML.includes('data-do="fan"'),id==='unmatched')
  ctx.actions.section('config')
  assert.equal(table.innerHTML.includes('Добавить дополнение'),id==='carcassonne')
 }
})
test('Настройка новой партии отражает сохранённый состав и выбранный дом',async()=>{
 const {setupDeck}=await import('../dist/ui/deck.js')
 const g=ctx.games.find(g=>g.id==='thrones')
 ctx.id=g.id
 ctx.db.sessions[g.id]=createSession(g,{players:5,expansions:['x1'],setupOptions:['targaryen']})
 const html=setupDeck(g)
 assert.match(html,/name="options" value="targaryen" checked/)
 assert.match(html,/name="active" value="w3" checked/)
 assert.match(html,/Карт без текста и фото · 11/)
 delete ctx.db.sessions[g.id]
 assert.doesNotMatch(setupDeck(g),/value="targaryen"|Вестерос IV/)
 assert.match(setupDeck(g),/name="options" value="tides"/)
})

test('Главный экран и основные команды берут тематические подписи из игры',()=>{
 for(const g of ctx.games.filter(g=>g.visual?.style&&!hasTableWidgets(g))){
  if(g.modules.includes('decks')){
   const session=createSession(g)
   ctx.db.sessions[g.id]=act(session,{type:'draw'})
  }
  const html=render('game/'+g.id)
  const session=ctx.db.sessions[g.id]
  const title=g.visual.deckLayout&&session?cardFor(session,current(session).open).name:g.visual.copy.header
  assert.ok(html.includes(title),g.name)
  if(g.modules.includes('decks')){
   assert.ok(html.includes(g.visual.copy.next),g.name)
   assert.ok(html.includes(g.visual.deckLayout&&!isArtifactDeckLayout(g.visual.deckLayout)?'Последние карты':g.visual.copy.log),g.name)
   assert.ok(html.includes('bg-card__footer'),g.name)
  }
  if(g.modules.includes('match-log'))assert.ok(html.includes(g.visual.copy.save),g.name)
  if(g.modules.includes('score-tracker'))assert.ok(html.includes(g.visual.copy.battle),g.name)
 }
})

test('Три артефактных стола показывают игровые данные и имеют обложки',()=>{
 const covers=render('')
 for(const id of ['maximum-apocalypse','sobakistan','defenders-of-the-wild']){
  const g=ctx.games.find(row=>row.id===id)
  assert.ok(covers.includes('class="cover book-cover" data-theme="'+id+'"'))
  if(g.modules.includes('decks')){
   const rows=Array.from({length:g.players.min},(_,i)=>({name:'Игрок '+(i+1),actor:g.roster[i]?.id||''}))
   ctx.db.sessions[id]={...act(createSession(g),{type:'draw'}),widgets:initialWidgets(g,rows)}
   const html=render('game/'+id)
   assert.ok(html.includes(g.visual.tableSeal))
   assert.ok(html.includes(g.visual.copy.next))
   assert.ok(html.includes(g.visual.copy.log))
   assert.match(html,/bg-card__footer/)
   if(id==='maximum-apocalypse'){
    assert.match(html,/События[\s\S]*Поиски/)
    assert.doesNotMatch(html,/Монстры|Голод|data-counter="day"/)
    ctx.actions.setup()
    assert.match(dialog.innerHTML,/Жукогеддон[\s\S]*Путешественник во времени[\s\S]*Пустоши/)
    assert.doesNotMatch(dialog.innerHTML,/name="active" value="monsters"/)
    dialog.close()
   }
   else assert.match(html,/Угроза Машин[\s\S]*Орден[\s\S]*Совет[\s\S]*Культ[\s\S]*Ковен/)
   delete ctx.db.sessions[id]
  }else{
   ctx.db.trackers[id]=makeWidgetSession(g,[{name:'Павлов',actor:'hound'},{name:'Крылов',actor:'liaison'},{name:'Орлов',actor:'wolf'}])
   ctx.db.trackers[id].widgets.counters.round=4
   const html=render('game/'+id)
   assert.match(html,/Дело №/)
   assert.doesNotMatch(html+navigation(),/data-counter="round"|Раунд/)
   assert.match(html,/data-poster-side="hounds"[\s\S]*Павлов[\s\S]*data-poster-side="wolves"[\s\S]*Крылов[\s\S]*Орлов/)
   assert.equal([...html.matchAll(/data-widget-field=/g)].length,4)
   assert.ok(html.includes(g.visual.copy.save))
   delete ctx.db.trackers[id]
  }
 }
})

test('Максимум Апокалипсис сохраняет историю отключённой колоды и показывает доступные колоды',async()=>{
 const id='maximum-apocalypse',g=ctx.games.find(game=>game.id===id),previous=ctx.db.sessions[id]
 const monsters={...g.decks[0],id:'monsters',name:'Монстры'}
 const monsterCard={...g.cards[0],id:'used-monster',deck:'monsters',name:'Старая карта монстра'}
 const old={...g,deckPlay:{},decks:[...g.decks,monsters],cards:[...g.cards,monsterCard]}
 const tableWithMonster=act(select(createSession(old,{players:4}),'monsters'),{type:'draw'})
 try{
  ctx.db.sessions[id]=tableWithMonster
  const screen=render('game/'+id)
  assert.match(screen,/data-k="events" aria-pressed="true"/)
  assert.doesNotMatch(screen,/data-k="monsters"|Старая карта монстра/)
  ctx.actions.pickDeck()
  assert.doesNotMatch(dialog.innerHTML,/Монстры/)
  dialog.close()
  ctx.actions.visits()
  assert.match(dialog.innerHTML,/Старая карта монстра/)
  dialog.close()
  await ctx.actions.undo()
  assert.match(table.innerHTML,/data-k="events" aria-pressed="true"/)
  ctx.db.sessions[id]=act(createSession(old,{players:4,active:['monsters']}),{type:'draw'})
  assert.match(render('game/'+id),/Настроить партию/)
  const menu=settings()
  assert.match(menu,/История партии/)
  assert.doesNotMatch(menu,/data-do="pickDeck"|data-do="mix"/)
 }finally{
  if(previous)ctx.db.sessions[id]=previous
  else delete ctx.db.sessions[id]
 }
})

test('Газета Хогвартса, гримуар и кинобилеты отображают данные текущей партии',()=>{
 const covers=render('')
 for(const id of ['hogwarts-battle','dungeon-saga-origins','spooktacular']){
  assert.ok(covers.includes('class="cover book-cover" data-theme="'+id+'"'))
 }
 const hogwarts=ctx.games.find(g=>g.id==='hogwarts-battle')
 const academy=createSession(hogwarts,{expansions:['y5'],players:2})
 academy.widgets=initialWidgets(hogwarts,[{},{}])
 const location=select(academy,'locations')
 const revealed=act(location,{type:'draw'})
 ctx.db.sessions[hogwarts.id]=syncCardWidgets(hogwarts,location,revealed)
 const newspaper=render('game/'+hogwarts.id)
 assert.match(nodes['.bar'].className,/deck-table__bar artifact-bar/)
 assert.match(navigation(),/artifact-year[^>]*>Год 5/)
 assert.doesNotMatch(newspaper,/deck-table__bar/)
 assert.match(newspaper,/artifact-year[^>]*>[\s\S]*Год 5/)
 assert.match(newspaper,/class="deck-table__stamp" aria-hidden="true"><span>Год<\/span><b>5<\/b>/)
 assert.match(newspaper,/data-sheet-deck="locations"/)
 assert.match(newspaper,/data-counter="control" data-counter-track/)
 const locationCard=cardFor(revealed,current(revealed).open)
 assert.equal([...newspaper.matchAll(/class="counter-markers"[\s\S]*?<\/div>/g)][0][0].match(/<span/g).length,locationCard.controlLimit)
 delete ctx.db.sessions[hogwarts.id]

 const dungeon=ctx.games.find(g=>g.id==='dungeon-saga-origins')
 const quest=createSession(dungeon)
 quest.widgets=initialWidgets(dungeon,[{}])
 quest.widgets.counters.round=6
 ctx.db.sessions[dungeon.id]=act(select(quest,'traps'),{type:'draw'})
 const grimoire=render('game/'+dungeon.id)
 assert.match(grimoire,/Раунд 6/)
 assert.match(grimoire,/data-sheet-deck="traps"[\s\S]*>Ловушка</)
 assert.match(grimoire,/data-counter="bossHp"[\s\S]*10 \/ 20/)
 assert.match(grimoire,/<details class="quest-counter" data-counter="bossHp">[\s\S]*data-k="bossHp:-1:-1"/)
 assert.match(grimoire,/<aside class="deck-table__ledger artifact-ledger"[\s\S]*class="deck-table__deck-actions" data-do="deckActions"/)
 assert.doesNotMatch(grimoire,/<details class="artifact-commands">/)
 assert.doesNotMatch(grimoire,/Новый раунд|data-do="newRound"/)
 delete ctx.db.sessions[dungeon.id]

 const cinema=ctx.games.find(g=>g.id==='spooktacular')
 const setup=render('game/'+cinema.id)
 assert.match(setup,/id="widget-setup"/)
 assert.match(navigation(),/data-do="draftSetupAll"[^>]*form="widget-setup"/)
 const show=makeWidgetSession(cinema,[{name:'Мария',actor:'doctor'}])
 show.widgets.seats[0].counters.fear=24
 ctx.db.trackers[cinema.id]=show
 const tickets=render('score-tracker/'+cinema.id)
 assert.match(nodes['.bar'].className,/game-bar cinema-bar/)
 assert.doesNotMatch(navigation(),/data-do="draftSetupAll"|data-k="draft"/)
 assert.doesNotMatch(settings(),/data-do="draftSetupAll"|data-k="draft"/)
 assert.match(tickets,/<footer class="cinema-actions">\s*<button[^>]*data-do="finishWidgetTable"[^>]*>Сохранить партию<\/button><\/footer>/)
 assert.doesNotMatch(tickets,/class="game-context"|data-do="undoWidget"|data-do="siteMenu"/)
 assert.equal([...tickets.matchAll(/class="cinema-ticket"/g)].length,2)
 assert.match(tickets,/Мария[\s\S]*Рик из Морга[\s\S]*>24<[\s\S]*fear:0:5[\s\S]*Электрон/)
 assert.match(tickets,/<summary title="Сменить монстра"><h2><span>Мария<\/span><small>Рик из Морга<\/small>/)
 assert.match(render('journal/'+cinema.id),/cinema-report/)
 assert.match(render('stats/'+cinema.id),/cinema-report/)
 delete ctx.db.trackers[cinema.id]
})

test('Медицинский журнал, ордер и контракт показывают только данные текущей партии',()=>{
 const covers=render('')
 for(const id of ['pathologic','bang-star-wars','deal-with-the-devil']){
  assert.ok(covers.includes('class="cover book-cover" data-theme="'+id+'"'))
 }
 const plague=ctx.games.find(g=>g.id==='pathologic')
 render('game/'+plague.id)
 ctx.actions.setup()
 assert.match(dialog.innerHTML,/name="widget-actor-0"/)
 dialog.close()
 const city=act(createSession(plague),{type:'draw'})
 city.widgets=initialWidgets(plague,[{name:'Анна',actor:'bachelor'},{name:'Дима',actor:'haruspex'}])
 city.widgets.counters={day:5,infected:3,saved:2}
 ctx.db.sessions[plague.id]=city
 const register=render('game/'+plague.id)
 assert.doesNotMatch(navigation(),/register-day|День 5 \/ 12/)
 assert.match(register,/Карантин[\s\S]*fieldCharacter[\s\S]*Самозванка/)
 assert.doesNotMatch(register,/data-counter="(?:day|infected|saved)"|Заражено|Спасено/)
 assert.match(register,/data-k="plague" aria-pressed="false"[^>]*>[\s\S]*?class="register-stock" aria-label="В колоде 4, в сбросе 0">4<\/span>/)
 ctx.actions.fieldCharacter('bachelor')
 assert.match(dialog.innerHTML,/Бакалавр[\s\S]*Анна/)
 dialog.close()
 delete ctx.db.sessions[plague.id]

 const bang=ctx.games.find(g=>g.id==='bang-star-wars')
 const law=makeWidgetSession(bang,['Игорь','Анна','Олег','Макс'].map(name=>({name})))
 law.widgets.roles.assignments=['sheriff','outlaw','outlaw','renegade']
 law.widgets.seats[1].counters.lives=0
 law.widgets.seats[2].counters.range=1
 ctx.db.trackers[bang.id]=law
 const warrant=render('score-tracker/'+bang.id)
 assert.match(warrant,/Игорь[\s\S]*Шериф[\s\S]*4 \/ 5/)
 assert.match(warrant,/data-eliminated="true"[\s\S]*Анна[\s\S]*Скрытая роль[\s\S]*Раскрыть роль/)
 assert.match(warrant,/Дальность[\s\S]*>\+1<\/output>/)
 assert.match(warrant,/<details class="warrant-range"><summary>[\s\S]*data-k="range:2:-1"/)
 assert.doesNotMatch(warrant,/Бандит|Ренегат|outlaw|renegade/)
 law.widgets.roles.revealed=[1];law.widgets.roles.next=4
 assert.match(render('game/'+bang.id),/Анна[\s\S]*Бандит/)
 assert.match(render('journal/'+bang.id),/warrant-report/)
 delete ctx.db.trackers[bang.id]

 const devil=ctx.games.find(g=>g.id==='deal-with-the-devil')
 const deal=makeWidgetSession(devil,['mortal','mortal','cultist','devil'].map((actor,index)=>({actor,name:'Игрок '+(index+1)})))
 deal.widgets.phase={round:3,step:2,done:false}
 deal.widgets.seats[0].scores=[15,-4,-2,0,3]
 ctx.db.trackers[devil.id]=deal
 const contract=render('game/'+devil.id)
 assert.match(contract,/Эпоха 3 \/ 4/)
 assert.match(contract,/aria-current="step">Инквизиция/)
 assert.equal([...contract.matchAll(/class="contract-sheet"/g)].length,4)
 assert.match(contract,/value="-2" step="1" data-widget-score="0:2"[\s\S]*Итого · Игрок 1">12<\/output>/)
 assert.match(contract,/<details class="contract-pair"><summary><span>Ещё контракты<\/span><span>Игрок 3 <b>0<\/b>[\s\S]*data-widget-score="3:4"/)
 assert.match(render('stats/'+devil.id),/contract-report/)
 delete ctx.db.trackers[devil.id]
})

test('Планшеты Героев и страница Fluxx показывают отметки, правила и выбор победителя',()=>{
 const covers=render('')
 assert.match(covers,/class="cover book-cover" data-theme="geroi-3"/)
 assert.match(covers,/class="cover book-cover" data-theme="fluxx-alice"/)
 const heroes=ctx.games.find(g=>g.id==='geroi-3')
 const campaign=makeWidgetSession(heroes,[{name:'Лена',actor:'dark-elves'},{name:'Макс',actor:'mushroom'}])
 campaign.widgets.counters.round=9
 campaign.widgets.seats[0].marks=[1]
 campaign.widgets.seats[0].scores=[42]
 ctx.db.trackers[heroes.id]=campaign
 const sheets=render('score-tracker/'+heroes.id)
 assert.match(sheets,/atlas-tools[\s\S]*9 \/ 16/)
 assert.match(sheets,/Тёмные эльфы[\s\S]*data-widget-mark="0:1"[^>]*checked[\s\S]*value="42"/)
 assert.match(render('stats/'+heroes.id),/atlas-report/)
 delete ctx.db.trackers[heroes.id]
 const fluxx=ctx.games.find(g=>g.id==='fluxx-alice')
 const match=makeWidgetSession(fluxx,[{name:'Аня'},{name:'Оля'}])
 match.widgets.rules.draw='3'
 match.widgets.winner=1
 match.widgets.fields.goal='Два чая'
 ctx.db.trackers[fluxx.id]=match
 const story=render('game/'+fluxx.id)
 assert.match(story,/storybook-suits[\s\S]*storybook-rules[\s\S]*aria-label="Взять">3<\/output>/)
 assert.match(story,/data-widget-winner[\s\S]*value="1" selected>Оля/)
 assert.match(story,/value="Два чая" data-widget-field="goal" required/)
 assert.match(render('journal/'+fluxx.id),/storybook-report/)
 delete ctx.db.trackers[fluxx.id]
})

test('Мраморный аукцион показывает реальные ставки и цель по числу игроков',()=>{
 const g=ctx.games.find(game=>game.id==='cyclades')
 assert.match(render(''),/class="cover book-cover" data-theme="cyclades"/)
 const s=makeWidgetSession(g,[{name:'Красный'},{name:'Синий'}])
 s.widgets.auction={round:3,order:['zeus','poseidon','ares','athena','apollo'],bids:{zeus:{seat:0,value:5},apollo:{seat:1,value:0}}}
 s.widgets.seats[0].counters.metropolises=1
 ctx.db.trackers[g.id]=s
 const board=render('game/'+g.id)
 assert.match(board,/Раунд 3/)
 assert.deepEqual([...board.matchAll(/data-auction-god="([^"]+)"/g)].map(match=>match[1]),s.widgets.auction.order)
 const zeus=board.match(/data-auction-god="zeus"[\s\S]*?<\/li>/)[0]
 assert.match(zeus,/<details id="marble-god-zeus">[\s\S]*<summary>[\s\S]*aria-label="Ставка: Зевс">5<\/output>[\s\S]*Красный[\s\S]*<\/summary>/)
 assert.match(zeus,/data-widget-bid="zeus"[\s\S]*value="0" selected>Красный/)
 const apollo=board.match(/data-auction-god="apollo"[\s\S]*?<\/li>/)[0]
 assert.match(apollo,/Без ставки[\s\S]*value="1" selected>Синий/)
 assert.doesNotMatch(apollo,/data-do="bidStep"/)
 assert.match(board,/marble-metros[\s\S]*Красный[\s\S]*1 \/ 3/)
 ctx.actions.widgetCommand('auction-round')
 assert.match(dialog.innerHTML,/Перемешать богов\?[\s\S]*Текущие ставки будут сброшены/)
 assert.equal(s.widgets.auction.bids.zeus.value,5)
 dialog.close()
 ctx.db.trackers[g.id]=makeWidgetSession(g,[{name:'Один'},{name:'Два'},{name:'Три'}])
 assert.match(render('game/'+g.id),/marble-metros[\s\S]*0 \/ 2/)
 assert.match(render('journal/'+g.id),/marble-auction-report/)
 render('stats/'+g.id)
 assert.match(settings(),/data-k="stats\/cyclades" aria-current="page"/)
 delete ctx.db.trackers[g.id]
})

test('Тематические столы показывают текущие карты и работают с прежней настройкой',()=>{
 const layouts={'white-death-demo':'field-report','zombicide-undead-or-alive':'wanted',thrones:'chronicle','outer-rim':'terminal',unfathomable:'logbook'}
 for(const [id,layout] of Object.entries(layouts)){
  const g=ctx.games.find(game=>game.id===id)
  const prior=ctx.db.sessions[id]
  delete ctx.db.sessions[id]
  const intro=render('game/'+id)
  assert.ok(intro.includes('data-layout="'+layout+'"'))
  assert.match(intro,/Настроить партию/)
  assert.match(intro,/class="deck-table__emblem"/)
  assert.match(nodes['.bar'].className,/deck-table__bar classic-bar/)
  assert.ok(navigation().includes(`data-k="admin/${id}"`))
  assert.match(navigation(),/Карты/)
  assert.match(settings(),/Карты/)
  assert.doesNotMatch(intro,/deck-table__bar/)
  assert.ok(navigation().includes(g.visual.tableTitle))
  assert.doesNotMatch(intro,/assets\/references\//)
  ctx.actions.setup()
  assert.match(dialog.innerHTML,/id="deck-setup"/)
  assert.match(dialog.innerHTML,/<div class="modal-submit">[\s\S]*Начать партию/)
  if(id==='thrones')assert.match(dialog.innerHTML,/Мать драконов/)
  dialog.close()
  ctx.db.sessions[id]=act(createSession(g),{type:'draw'})
  const table=render('game/'+id)
  assert.match(table,/data-do="next"/)
  assert.match(table,/data-do="undo"/)
  assert.match(table,/<aside class="deck-table__ledger"[^>]*>[\s\S]*class="deck-table__deck-actions" data-do="deckActions"/)
  assert.equal((table.match(/data-do="deckActions"/g)||[]).length,1)
  assert.match(navigation(),/data-do="count"[\s\S]*data-do="visits"[\s\S]*data-do="pickDeck"/)
  assert.match(table,/mobile-game-state deck-mobile-state/)
  assert.doesNotMatch(table,/deck-table__bar/)
  assert.doesNotMatch(table,/Новый раунд|data-do="(?:newRound|startRound|spawnRound)"/)
  assert.match(table,/В колоде/)
  assert.match(table,/В сбросе/)
  const deck=current(ctx.db.sessions[id])
  const card=cardFor(ctx.db.sessions[id],deck.open)
  assert.ok(table.includes(card.name))
  if(['terminal','logbook'].includes(layout)){
   assert.ok(table.includes(g.types[card.type]||card.type))
   assert.ok(table.includes(deck.name))
  }
  assert.ok(table.includes('<dt>В колоде</dt><dd>'+deck.pile.length+'</dd>'))
  assert.ok(table.includes('<dt>В сбросе</dt><dd>'+deck.discard.length+'</dd>'))
  if(id==='thrones'){
   assert.doesNotMatch(table,/Дозор победил|Одичалые победили/)
   assert.match(navigation(),/data-do="gameSettings"[^>]*aria-label="Параметры игры"/)
   assert.match(table,/data-k="wildling-threat:1"/)
  }
  assert.doesNotMatch(navigation(),/data-k="(?:game|journal|stats)\//)
  ctx.actions.deckMenu()
  assert.match(dialog.innerHTML,/data-k="journal\//)
  assert.doesNotMatch(dialog.innerHTML,/Новый раунд|data-do="(?:newRound|startRound|spawnRound)"/)
  dialog.close()
  ctx.actions.pickDeck()
  assert.match(dialog.innerHTML,/data-do="switch"/)
  dialog.close()
  if(prior)ctx.db.sessions[id]=prior
  else delete ctx.db.sessions[id]
 }
})
test('Комиксная форма сохраняет поля матча, а её вкладки показывают только выбранную игру',()=>{
 const match=render('game/unmatched')
 assert.doesNotMatch(navigation(),/data-k="(?:game|journal|stats)\//)
 assert.match(settings(),/data-k="game\/unmatched" aria-current="page"/)
 assert.equal(match.match(/class="participant bg-card"/g).length,2)
 for(const name of ['p0','p1','a0','a1','w0','w1'])assert.ok(match.includes('name="'+name+'"'),name)
 assert.match(match,/list="names"/)
 assert.match(match,/Сохранить партию/)
 assert.match(match,/name="map"/)
 assert.match(match,/name="matchMode"[\s\S]*name="firstPlayer"[\s\S]*name="map"[\s\S]*data-do="randomDraft"/)
 assert.match(match,/<div class="inline draft-actions">[\s\S]*data-do="tournamentDraft"[\s\S]*data-do="fan"[^>]*>[\s\S]*Фановый персонаж<\/button><\/div>/)
 assert.match(navigation(),/class="game-navigation-date"[^>]*name="date"[^>]*form="match" required/)
 assert.doesNotMatch(match,/name="date"/)
 assert.equal((match.match(/class="option-picker"/g)||[]).length,3)
 assert.doesNotMatch(match,/Бой · Трекер HP/)
 assert.match(match,/Случайный драфт/)
 const before=ctx.db.matches
 const players=[{name:'Профиль',actor:'Персонаж',source:'Коробка',win:true}]
 ctx.db.matches=[
  {id:'comic',game:'unmatched',title:'Матч в Unmatched',date:'2026-12-07',boxes:['Коробка'],players},
  {id:'other',game:'city',title:'Матч в другой игре',date:'2026-12-07',boxes:[],players}
 ]
 try{
  const history=render('journal/unmatched')
  assert.match(settings(),/data-k="journal\/unmatched" aria-current="page"/)
  assert.match(history,/Матч в Unmatched/)
  assert.doesNotMatch(history,/Матч в другой игре|name="game"/)
  const stats=render('stats/unmatched')
  assert.match(settings(),/data-k="stats\/unmatched" aria-current="page"/)
  assert.match(stats,/Рейтинг игроков/)
  assert.doesNotMatch(stats,/Матч в другой игре/)
  assert.match(render('journal'),/Матч в другой игре/)
 }finally{
  ctx.db.matches=before
 }
})
test('Досье показывает поля двух ролей и вкладки журнала игры',()=>{
 const html=render('game/city')
 assert.match(navigation(),/class="game-navigation-date"[^>]*name="date"[^>]*form="match" required/)
 assert.doesNotMatch(html,/name="date"/)
 assert.match(html,/class="dossier-stamp">Секретно/)
 assert.equal(html.match(/class="dossier-photo"/g).length,2)
 for(const name of ['p0','a0','w0','p1','a1','w1'])assert.ok(html.includes('name="'+name+'"'),name)
 assert.doesNotMatch(html,/name="extras"|data-do="fan"|data-do="addSeat"/)
 for(const name of ['motive','caseMode','outcome'])assert.ok(html.includes('name="'+name+'"'))
 const motives=html.match(/<select name="motive"[^>]*>([\s\S]*?)<\/select>/)[1]
 assert.equal([...motives.matchAll(/<option /g)].length,14)
 assert.match(motives,/value="Головорез".*value="Культист".*value="Шпион"/)
 assert.doesNotMatch(motives,/value="Месть"|value="Корысть"/)
 assert.deepEqual([...html.matchAll(/type="radio" name="caseMode" value="([^"]+)"/g)].map(match=>match[1]),['Логика','Интуиция'])
 assert.doesNotMatch(html,/cityRound|name="scenario"|Сценарий \/ сложность/)
 render('journal/city');assert.match(settings(),/data-k="journal\/city" aria-current="page"/)
 render('stats/city');assert.match(settings(),/data-k="stats\/city" aria-current="page"/)
})
test('Листы Каркассона показывают категории, дополнения и итог текущего черновика',()=>{
 const prev=ctx.db.drafts['carcassonne-match']
 ctx.db.drafts['carcassonne-match']={
  date:'2026-12-07',extras:['x2'],tiles:{enabled:true,offset:0,used:6},
  players:[{name:'Мила',meeple:'r1',points:[2,8,4,0,-1],extraPoints:{Товары:3,Овцы:4}},{name:'Андрей',points:[4,6,3,0,0]}]
 }
 try{
  const html=render('game/carcassonne')
  assert.match(html,/class="record-match ledger-match stack"/)
  assert.match(html,/name="extras"/)
  assert.match(html,/name="meeple0"[\s\S]*value="r1" selected>Синий/)
  assert.doesNotMatch(html,/tile-controls|liveTiles|consumeTile/)
  for(const [k,label] of ['Дороги','Города','Монастыри','Поля','Бонусы'].entries()){
   assert.ok(html.includes(label+'<input type="number" name="s0-'+k+'"'),label)
  }
  assert.match(html,/data-extra-score="Товары" >/)
  assert.match(html,/data-extra-score="Овцы" hidden>/)
  assert.match(html,/data-score-total>16<\/output>/)
  assert.match(html,/data-do="addPoint" data-k="s0-0:-1"/)
  assert.match(html,/data-score-total>13<\/output>/)
  assert.match(render('journal/carcassonne'),/Коробка или дополнение/)
 }finally{
  if(prev)ctx.db.drafts['carcassonne-match']=prev
  else delete ctx.db.drafts['carcassonne-match']
 }
})
test('Пергаментный трекер использует живую силу и открывает существующий расчёт боя',async()=>{
 const prev=ctx.db.trackers.munchkin
 delete ctx.db.trackers.munchkin
 try{
  const start=render('game/munchkin')
  assert.doesNotMatch(start,/data-do="pickFighter"/)
  assert.match(start,/data-do="addPlayer"/)
  const players=[{name:'Мила',level:5,bonus:9,color:'#ed6655'},{name:'Андрей',level:1,bonus:-6,color:'#3988d5'}]
  ctx.db.trackers.munchkin={goal:10,players,boxes:[],battles:[]}
  const html=render('game/munchkin')
  assert.match(html,/data-k="0:level"[^>]*>5<\/button>/)
  assert.match(html,/data-k="0:bonus"[^>]*>9<\/button>/)
  assert.match(html,/data-k="1:bonus"[^>]*>0<\/button>/)
  assert.match(html,/aria-label="Общая сила"[^>]*>14<\/output>/)
  assert.doesNotMatch(html,/data-do="fight"|Бонусы ·|data-k="0:power"/)
  assert.equal((html.match(/data-do="pickFighter"/g)||[]).length,1)
  assert.doesNotMatch(settings(),/data-do="pickFighter"/)
  await ctx.actions.adjust('0:level:1')
  assert.equal(ctx.db.trackers.munchkin.players[0].bonus,9)
  assert.match(table.innerHTML,/aria-label="Общая сила"[^>]*>15<\/output>/)
  await ctx.actions.adjust('0:bonus:1')
  assert.equal(ctx.db.trackers.munchkin.players[0].bonus,10)
  assert.match(table.innerHTML,/aria-label="Общая сила"[^>]*>16<\/output>/)
  ctx.actions.pickFighter()
  assert.match(dialog.innerHTML,/Кто вступает в бой/)
  ctx.actions.fight('0')
  assert.match(dialog.innerHTML,/Сила игрока · 16/)
  assert.match(dialog.innerHTML,/Подмога/)
  assert.match(dialog.innerHTML,/Смывка d6/)
  dialog.close()
  await ctx.actions.toggleGender('0')
  assert.equal(ctx.db.trackers.munchkin.players[0].gender,'f')
  render('journal/munchkin');assert.match(settings(),/data-k="stats\/munchkin"/)
 }finally{
  if(prev)ctx.db.trackers.munchkin=prev
  else delete ctx.db.trackers.munchkin
 }
})

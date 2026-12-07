// Rendering smoke tests use a tiny document stub. No browser APIs are simulated
// for layout, image decoding, IndexedDB or service-worker installation.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createSession,act,current,cardFor} from '../dist/engine/decks.js'
import {initialWidgets,makeWidgetSession} from '../dist/engine/table-widgets.js'
import {hasTableWidgets} from '../dist/engine/widget-config.js'
const stub=()=>({innerHTML:'',addEventListener(){},removeAttribute(){},setAttribute(){},style:{setProperty(){}},contains(){return false},append(){},showModal(){this.open=true},close(){this.open=false}})
const nodes=Object.fromEntries(['#table','.bar','dialog','#warning','#toast'].map(n=>[n,stub()]))
globalThis.document={...stub(),body:stub(),documentElement:stub(),querySelector:q=>nodes[q]||null}
globalThis.window=stub()
globalThis.location={hash:''}
globalThis.fetch=async path=>({ok:true,text:async()=>readFileSync(new URL('../dist/'+path,import.meta.url),'utf8')})
await import('../dist/app.js')
const {ctx,table,dialog}=await import('../dist/ui/common.js')
await new Promise(resolve=>setImmediate(resolve))
function render(hash){
 location.hash='#'+hash;ctx.render()
 const text=table.innerHTML
 assert.ok(!text.includes('undefined'),hash);return text
}
test('Главная выводит каталог и фильтрует три режима',()=>{
 assert.equal(ctx.games.length,21)
 assert.equal(render('').match(/class="cover(?: |")/g).length,ctx.games.length)
 for(const m of ['decks','match-log','score-tracker']){
  ctx.actions.filter(m);assert.equal(table.innerHTML.match(/class="cover(?: |")/g).length,ctx.games.filter(g=>g.modules.includes(m)).length)
 }
 ctx.actions.filter('all')
})

test('Двенадцать новых игр открывают настройку и действующий стол с виджетами',()=>{
 const added=ctx.games.filter(hasTableWidgets)
 assert.equal(added.length,12)
 for(const g of added){
  const setup=render('game/'+g.id),decks=g.modules.includes('decks')
  assert.ok(setup.includes(decks?'id="deck-setup"':'id="widget-setup"'),g.id)
  const count=g.players.min,rows=Array.from({length:count},(_,i)=>({name:'Игрок '+(i+1),actor:g.roster[i]?.id||''}))
  if(decks)ctx.db.sessions[g.id]={...act(createSession(g),{type:'draw'}),widgets:initialWidgets(g,rows)}
  else ctx.db.trackers[g.id]=makeWidgetSession(g,rows)
  const playing=render('game/'+g.id)
  assert.match(playing,/class="panel stack widget-panel"/)
  assert.match(render('journal/'+g.id),/Журнал/)
  assert.match(render('stats/'+g.id),/Статистика/)
  delete ctx.db.sessions[g.id];delete ctx.db.trackers[g.id]
 }
})
test('Открываются прежние девять игр, редакторы, настройки, журнал и статистика',()=>{
 for(const g of ctx.games){
  if(!g.visual?.style)continue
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
 assert.match(render('game/'+g.id),/Конец партии/);assert.match(table.innerHTML,/data-do="fight"/)
})
test('Команды стола меняют только выбранную партию, фото выводится без обрезки',async()=>{
 const g=ctx.games[0],s=ctx.db.sessions[g.id]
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
 for(const g of ctx.games.filter(g=>g.visual?.style)){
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
   assert.ok(html.includes(g.visual.deckLayout?'Последние карты':g.visual.copy.log),g.name)
   assert.ok(html.includes('bg-card__footer'),g.name)
  }
  if(g.modules.includes('match-log'))assert.ok(html.includes(g.visual.copy.save),g.name)
  if(g.modules.includes('score-tracker'))assert.ok(html.includes(g.visual.copy.battle),g.name)
 }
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
  assert.ok(intro.includes(g.visual.tableTitle))
  assert.doesNotMatch(intro,/assets\/references\//)
  ctx.actions.setup()
  assert.match(dialog.innerHTML,/id="deck-setup"/)
  if(id==='thrones')assert.match(dialog.innerHTML,/Мать драконов/)
  dialog.close()
  ctx.db.sessions[id]=act(createSession(g),{type:'draw'})
  const table=render('game/'+id)
  assert.match(table,/data-do="next"/)
  assert.match(table,/data-do="undo"/)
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
  ctx.actions.pickDeck()
  assert.match(dialog.innerHTML,/data-do="switch"/)
  dialog.close()
  if(prior)ctx.db.sessions[id]=prior
  else delete ctx.db.sessions[id]
 }
})
test('Комиксная форма сохраняет поля матча, а её вкладки показывают только выбранную игру',()=>{
 const match=render('game/unmatched')
 assert.match(match,/class="game-bar"/)
 assert.match(match,/data-k="match-log\/unmatched" aria-current="page"/)
 assert.equal(match.match(/class="participant bg-card"/g).length,2)
 for(const name of ['date','p0','p1','a0','a1','w0','w1'])assert.ok(match.includes('name="'+name+'"'),name)
 assert.match(match,/list="names"/)
 assert.match(match,/Сохранить партию/)
 assert.match(match,/name="map"/)
 assert.match(match,/Случайный драфт/)
 const before=ctx.db.matches
 const players=[{name:'Профиль',actor:'Персонаж',source:'Коробка',win:true}]
 ctx.db.matches=[
  {id:'comic',game:'unmatched',title:'Матч в Unmatched',date:'2026-12-07',boxes:['Коробка'],players},
  {id:'other',game:'city',title:'Матч в другой игре',date:'2026-12-07',boxes:[],players}
 ]
 try{
  const history=render('journal/unmatched')
  assert.match(history,/data-k="journal\/unmatched" aria-current="page"/)
  assert.match(history,/Матч в Unmatched/)
  assert.doesNotMatch(history,/Матч в другой игре|name="game"/)
  const stats=render('stats/unmatched')
  assert.match(stats,/data-k="stats\/unmatched" aria-current="page"/)
  assert.match(stats,/Рейтинг игроков/)
  assert.doesNotMatch(stats,/Матч в другой игре/)
  assert.match(render('journal'),/Матч в другой игре/)
 }finally{
  ctx.db.matches=before
 }
})
test('Досье показывает поля двух ролей и вкладки журнала игры',()=>{
 const html=render('game/city')
 assert.match(html,/class="dossier-stamp">Секретно/)
 assert.equal(html.match(/class="dossier-photo"/g).length,2)
 for(const name of ['p0','a0','w0','p1','a1','w1'])assert.ok(html.includes('name="'+name+'"'),name)
 assert.doesNotMatch(html,/name="extras"|data-do="fan"|data-do="addSeat"/)
 for(const name of ['motive','scenario','outcome'])assert.ok(html.includes('name="'+name+'"'))
 for(let n=0;n<15;n++)ctx.actions.cityRound('1')
 assert.match(table.innerHTML,/Раунд 12\/12/)
 delete ctx.db.drafts['city-match']
 assert.match(render('journal/city'),/data-k="journal\/city" aria-current="page"/)
 assert.match(render('stats/city'),/data-k="stats\/city" aria-current="page"/)
})
test('Листы Каркассона показывают категории, дополнения и итог текущего черновика',()=>{
 const prev=ctx.db.drafts['carcassonne-match']
 ctx.db.drafts['carcassonne-match']={
  date:'2026-12-07',extras:['x2'],players:[{name:'Мила',points:[2,8,4,0,-1],extraPoints:{Товары:3,Овцы:4}},{name:'Андрей',points:[4,6,3,0,0]}]
 }
 try{
  const html=render('game/carcassonne')
  assert.match(html,/class="record-match ledger-match stack"/)
  assert.match(html,/name="extras"/)
  for(const [k,label] of ['Дороги','Города','Монастыри','Поля','Бонусы'].entries()){
   assert.ok(html.includes(label+'<input type="number" name="s0-'+k+'"'),label)
  }
  assert.match(html,/data-extra-score="Товары" >/)
  assert.match(html,/data-extra-score="Овцы" hidden>/)
  assert.match(html,/data-score-total>16<\/output>/)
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
  assert.match(start,/data-do="pickFighter" data-k="" disabled/)
  assert.match(start,/data-do="addPlayer"/)
  const players=[{name:'Мила',level:5,bonus:9,color:'#ed6655'},{name:'Андрей',level:1,bonus:0,color:'#3988d5'}]
  ctx.db.trackers.munchkin={goal:10,players,boxes:[],battles:[]}
  const html=render('game/munchkin')
  assert.match(html,/data-k="0:level"[^>]*>5<\/button>/)
  assert.match(html,/data-k="0:power"[^>]*>14<\/button>/)
  await ctx.actions.adjust('0:power:1')
  assert.equal(ctx.db.trackers.munchkin.players[0].bonus,10)
  assert.match(table.innerHTML,/data-k="0:power"[^>]*>15<\/button>/)
  ctx.actions.pickFighter()
  assert.match(dialog.innerHTML,/Кто вступает в бой/)
  ctx.actions.fight('0')
  assert.match(dialog.innerHTML,/Сила игрока · 15/)
  assert.match(dialog.innerHTML,/Подмога/)
  assert.match(dialog.innerHTML,/Смывка d6/)
  dialog.close()
  await ctx.actions.toggleGender('0')
  assert.equal(ctx.db.trackers.munchkin.players[0].gender,'f')
  assert.match(render('journal/munchkin'),/data-k="stats\/munchkin"/)
 }finally{
  if(prev)ctx.db.trackers.munchkin=prev
  else delete ctx.db.trackers.munchkin
 }
})

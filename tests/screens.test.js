// Rendering smoke tests use a tiny document stub. No browser APIs are simulated
// for layout, image decoding, IndexedDB or service-worker installation.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createSession,act,current,cardFor} from '../dist/engine/decks.js'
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
test('Главная выводит девять обложек и фильтрует три режима',()=>{
 assert.equal(render('').match(/class="cover(?: |")/g).length,9)
 for(const [m,n] of [['decks',5],['match-log',3],['score-tracker',1]]){
  ctx.actions.filter(m);assert.equal(table.innerHTML.match(/class="cover(?: |")/g).length,n)
 }
 ctx.actions.filter('all')
})
test('Открываются все девять игр, редакторы, настройки, журнал и статистика',()=>{
 for(const g of ctx.games){
  const fresh=render('game/'+g.id)
  if(g.visual.deckLayout)assert.match(fresh,/class="deck-table"/)
  else if(g.visual.matchLayout==='comic')assert.match(fresh,/class="comic-match stack"/)
  else assert.match(fresh,/class="banner artifact"/)
  assert.match(render('admin/'+g.id),/Управление/)
  ctx.actions.section('config');assert.match(table.innerHTML,/Проверить конфиг/)
  ctx.actions.section('data');assert.match(table.innerHTML,/Поделиться файлом/)
  if(g.modules.includes('decks')){
   ctx.actions.card('');assert.match(dialog.innerHTML,/capture="environment"/)
   const s=createSession(g);ctx.db.sessions[g.id]=act(s,{type:'draw'})
   assert.match(render('game/'+g.id),/Только сбросить/)
  }
 }
 assert.match(render('journal'),/История матчей/);assert.match(render('stats'),/Статистика/)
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
 assert.match(html,/Карт без текста и фото · 10/)
 delete ctx.db.sessions[g.id]
 assert.doesNotMatch(setupDeck(g),/name="options"|Вестерос IV/)
})

test('Главный экран и основные команды берут тематические подписи из игры',()=>{
 for(const g of ctx.games){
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
   assert.ok(html.includes(g.visual.copy.log),g.name)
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
 assert.match(match,/class="comic-bar"/)
 assert.match(match,/data-k="match-log\/unmatched" aria-current="page"/)
 assert.equal(match.match(/class="participant bg-card"/g).length,2)
 for(const name of ['date','p0','p1','a0','a1','w0','w1'])assert.ok(match.includes('name="'+name+'"'),name)
 assert.match(match,/list="names"/)
 assert.match(match,/Сохранить партию/)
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

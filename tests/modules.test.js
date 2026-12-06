import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {validate,inspect,parse,limit} from '../dist/engine/config.js'
import {scored,combat,strength,stats,filterMatches} from '../dist/engine/records.js'
import {createSession,act,undo} from '../dist/engine/decks.js'
import {verify} from '../dist/engine/backup.js'
const file=n=>JSON.parse(readFileSync(new URL('../dist/data/'+n+'.json',import.meta.url)))
const games=file('index').map(file),game=games[0]
test('Девять независимых тем, локальные обложки и корректные конфиги',()=>{
 assert.equal(games.length,9)
 assert.equal(new Set(games.map(g=>g.visual.style)).size,9)
 assert.deepEqual(inspect(games).errors,[])
 for(const g of games){
  assert.ok(existsSync(new URL('../dist/assets/'+g.cover+'.webp',import.meta.url)))
  assert.ok((g.cards.length||g.templates.length)>=2)
 }
})
for(const [title,patch,expected] of [
 ['неизвестная колода',{deck:'lost'},/неизвестная колода/],
 ['неизвестный доп',{expansion:'lost'},/неизвестное дополнение/],
 ['отрицательные копии',{count:-1},/число копий/],
 ['дробные копии',{count:1.5},/число копий/],
 ['ошибка пересчёта',{scaling:{type:'per-player',text:'N'}},/пересчёта/],
 ['один вариант',{choices:[{title:'A',text:'B'}]},/варианта/]
])test('Частичная загрузка · '+title,()=>{
 const r=validate({...game,cards:[{...game.cards[0],...patch},game.cards[1]]})
 assert.match(r.errors.join(' '),expected);assert.deepEqual(r.game.cards,[game.cards[1]])
})
test('Повторы id игр, колод, допов, карт и бойцов изолируются',()=>{
 const g={...game,roster:[{id:'a',name:'Б',source:'К'}]}
 for(const k of ['decks','expansions','cards','roster'])g[k]=[...g[k],g[k][0]]
 const r=inspect([g,game]);assert.equal(r.games.length,1);assert.equal(r.errors.length,5)
})
test('Битый JSON темы сохраняет карты, небезопасный CSS отбрасывается',()=>{
 const r=validate({...game,theme:'{bad'})
 assert.match(r.errors[0],/Тема/);assert.equal(r.game.cards.length,game.cards.length)
 assert.equal(parse('{bad').value,null)
 assert.deepEqual(validate({...game,theme:{pattern:'url(https://example.org)',accent:'#fff'}}).game.theme,{accent:'#fff'})
})
test('Ограничение состава меняется от включённых допов',()=>{
 const g=file('thrones');assert.equal(limit(g),6);assert.equal(limit(g,['x1']),8)
})
const player={level:4,bonus:3}
test('Равенство силы по умолчанию требует ещё единицу, особое правило допускает ничью',()=>{
 assert.equal(strength(player),7)
 assert.deepEqual(combat(player,{monster:7}),{hero:7,enemy:7,delta:0,win:false,need:1})
 assert.equal(combat(player,{monster:7,tie:true}).win,true)
 assert.equal(combat(player,{monster:6}).need,0)
})
test('Подмога и разовые бонусы покрывают модификатор, проклятие уменьшает силу',()=>{
 assert.deepEqual(combat(player,{monster:9,modifier:2,helper:3,extra:2}),{hero:12,enemy:11,delta:1,win:true,need:0})
 assert.equal(combat(player,{monster:9,helper:3,extra:-1}).need,1)
 assert.equal(strength(player),7)
})
test('Каркассон · пустые категории, отрицательный бонус и два победителя',()=>{
 const r=scored([{points:[4,3,0,'',-1]},{points:[0,0,6,0,0]},{points:[5]}])
 assert.deepEqual(r.map(p=>p.total),[6,6,5]);assert.deepEqual(r.map(p=>p.win),[true,true,false])
})
const matches=[{date:'2026-11-01',game:'a',boxes:['Доп'],players:[{name:'В',actor:'К',win:true,level:10},{name:'А',actor:'Л',win:false}]},{date:'2026-12-01',game:'a',boxes:[],players:[{name:'А',actor:'Л',win:true,level:8},{name:'В',actor:'К',win:true,level:9}]}]
test('Рейтинг, частота, личные встречи и средний уровень победителей',()=>{
 const r=stats(matches);assert.equal(r.average,9);assert.equal(r.people[0].wins,2);assert.equal(r.people[1].losses,1)
 assert.equal(r.actors[0].frequency,50);assert.equal(r.pairs[0].shared,1);assert.equal(r.pairs[0].right,1)
})
test('Фильтры включают границы дат, источники персонажей и дополнения',()=>{
 assert.equal(filterMatches(matches,{from:'2026-11-01',to:'2026-11-01',game:'a',box:'Доп'}).length,1)
 assert.equal(filterMatches(matches,{game:'b'}).length,0)
})
test('Ростер включает тандемы, одиночные наборы и обе коробки Брюса Ли',()=>{
 const r=file('unmatched').roster
 assert.equal(new Set(r.map(x=>x.name)).size,78)
 assert.equal(r.filter(x=>x.name==='Брюс Ли').length,2)
 assert.ok(r.some(x=>x.name==='Плащ и Кинжал'))
})
test('Копия переносит снимок, партию и undo. Повреждённый импорт отклоняется',()=>{
 const s=createSession(game),db={version:3,games,profiles:[],photos:{a:'data:image/jpeg;base64,AA=='},matches:[],trackers:{},drafts:{},sessions:{[game.id]:act(s,{type:'draw'})}}
 const restored=JSON.parse(JSON.stringify(db));assert.deepEqual(verify(restored),[])
 assert.deepEqual(undo(restored.sessions[game.id]),s)
 restored.photos.a='javascript:bad';assert.throws(()=>verify(restored))
 assert.throws(()=>verify({version:2}))
})
test('Шаблон новой игры подключается без специальных правил',()=>{
 const r=validate(file('template'));assert.deepEqual(r.errors,[])
 assert.equal(createSession(r.game).copies.length,2)
 assert.equal(createSession(r.game,{expansions:['addon']}).copies.length,3)
})
test('Локальное хранение выбирается по умолчанию, адаптер проверяется при подключении',async()=>{
 const {storage}=await import('../dist/storage/index.js')
 const {local}=await import('../dist/storage/local.js')
 assert.equal(await storage(),local)
 await assert.rejects(storage('data:text/javascript,export function connect(){return {}}'),/модуль хранения/)
})

test('Пять цветов каждой темы покрывают контраст текста, панелей и кнопок',async()=>{
 const {designTokens,contrast}=await import('../dist/ui/design.js')
 for(const game of games){
  const t=designTokens(game.theme)
  assert.ok(t,game.name)
  const palette=['bg','panel','paper','muted','accent'].map(k=>t[k])
  assert.equal(new Set(palette).size,5,game.name)
  for(const hex of palette){
   const channels=hex.slice(1).match(/.{2}/g).map(s=>parseInt(s,16)/255)
   const low=Math.min(...channels),high=Math.max(...channels)
   assert.ok((high-low)/(1-Math.abs(high+low-1))<=.67000001,hex)
  }
  for(const [a,b] of [['paper','bg'],['paper','panel'],['panel-muted','panel'],['panel-muted','bg'],
   ['accent-ink','accent'],['panel-accent','panel'],['paper-accent','paper']]){
   assert.ok(contrast(t[a],t[b])>=4.5,[game.name,a,b,contrast(t[a],t[b])].join(' · '))
  }
 }
})

test('Девять data-theme используют компактные SVG и контраст основного текста от 9:1',async()=>{
 const {themeId,themedTokens,contrast}=await import('../dist/ui/design.js')
 const expected=['zombicide-white-death','zombicide-undead-or-alive','game-of-thrones','star-wars-outer-rim','unfathomable','unmatched','intent-to-kill','carcassonne','munchkin']
 const css=readFileSync(new URL('../dist/themes.css',import.meta.url),'utf8')
 for(const [index,g] of games.entries()){
  const id=themeId(g)
  assert.equal(id,expected[index])
  assert.ok(css.includes('[data-theme="'+id+'"]'),id)
  const tokens=themedTokens(g)
  assert.ok(contrast(tokens['text-on-card'],tokens['bg-card'])>=9,id+' · карта')
  assert.ok(contrast(tokens['text-on-dark'],tokens['bg-table'])>=9,id+' · стол')
  const textures=['table-bg-image','card-bg-image','tex-heraldic-corner','tex-icicles','tex-planks','tex-wood'].flatMap(key=>[...(tokens[key]||'').matchAll(/data:image\/svg\+xml,[^"]+/g)])
  assert.ok(textures.length>=2,id)
  for(const [uri] of textures)assert.ok(Buffer.byteLength(uri)<600,id+' · '+Buffer.byteLength(uri))
 }
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {validate,inspect,parse,limit,parseCardImport,appendCardImport,matchesExtraSearch,removeCatalogExpansion} from '../dist/engine/config.js'
import {scored,combat,strength,stats,filterMatches,scoreLabels,draftMatch,rollEscape,toggleGender,groupWins,availableMaps,caseIssue,caseWinner} from '../dist/engine/records.js'
import {createSession,act,undo,nextRound,turnRoundPage,chooseRoundCard,visits} from '../dist/engine/decks.js'
import {verify} from '../dist/engine/backup.js'
import {contrast,designTokens} from '../dist/ui/design.js'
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
test('У каждой темы читаемые акцент и цвет ошибки на обеих поверхностях',()=>{
 for(const {name,theme} of games){
  const tokens=designTokens(theme)
  for(const surface of ['panel','paper']){
   const accent=tokens[surface+'-accent'],danger=tokens['danger-on-'+surface]
   assert.notEqual(accent,danger,name)
   assert.ok(contrast(accent,theme[surface])>=4.5,name)
   assert.ok(contrast(danger,theme[surface])>=4.5,name)
  }
 }
})
test('Удаление дополнения удаляет связанные элементы каталога и сохраняет снимок партии',()=>{
 const stock=games.find(g=>g.id==='thrones'),g=structuredClone(stock)
 const session=createSession(g,{players:5,expansions:['x1'],setupOptions:['targaryen']})
 removeCatalogExpansion(g,'x1')
 assert.ok(!g.expansions.some(x=>x.id==='x1'))
 assert.ok(!g.decks.some(d=>d.id==='w3'))
 assert.ok(!g.cards.some(c=>c.expansion==='x1'||c.deck==='w3'))
 assert.ok(session.decks.some(d=>d.id==='w3'))
 assert.deepEqual(validate(g).errors,[])
})
test('Решения по повторным вытягиваниям одной копии независимы и сохраняются с отменой в копии базы',()=>{
 const card={...game.cards.find(c=>c.choices),count:1}
 const deck=game.decks.find(d=>d.id===card.deck)
 let s=createSession({...game,cards:[card],decks:[{...deck,scenario:{when:'round-end',count:2}}]})
 s=nextRound(act(s,{type:'draw'}),'round-end',null,()=>0)
 assert.equal(s.roundSheet.cards[0].key,s.roundSheet.cards[1].key)
 const first=chooseRoundCard(s,1),last=turnRoundPage(first,1),chosen=chooseRoundCard(last,0)
 assert.deepEqual(visits(chosen).map(row=>row.choice),[0,1,null])
 const db={version:3,games,profiles:[],photos:{},matches:[],trackers:{},drafts:{},sessions:{[game.id]:chosen}}
 const restored=JSON.parse(JSON.stringify(db))
 assert.deepEqual(verify(restored),[])
 assert.deepEqual(undo(restored.sessions[game.id]),JSON.parse(JSON.stringify(last)))
 assert.deepEqual(undo(turnRoundPage(last,-1)),s)
})
test('Рейтинг и личные встречи объединяют имена с разными регистром и пробелами',()=>{
 const rows=[{players:[{name:'Алиса',win:true},{name:'Борис',win:false}]},
  {players:[{name:' борис ',win:true},{name:'АЛИСА',win:false}]}]
 const result=stats(rows)
 assert.deepEqual(result.people.map(p=>[p.name,p.games,p.wins]),[['Алиса',2,1],['Борис',2,1]])
 assert.deepEqual(result.pairs.map(p=>[p.left,p.right]),[[1,1]])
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
test('Каркассон добавляет только категории выбранных коробок, сохраняя порядок базовых',()=>{
 const g=file('carcassonne'),base=['Дороги','Города','Монастыри','Поля','Бонусы']
 assert.deepEqual(scoreLabels(g),base)
 assert.deepEqual(scoreLabels(g,['x5','x2','x9']),[...base,'Товары','Овцы','Аббатства'])
 assert.deepEqual(scoreLabels(g,['x1','x9']),[...base,'Овцы'])
})
test('Unmatched выбирает арену нужной вместимости и не повторяет бойцов при драфте и перебросе',()=>{
 const g=file('unmatched'),source='Battle of Legends Vol. 1',random=()=>0
 const {actors,map}=draftMatch(g,2,{sources:[source]},random)
 assert.equal(new Set(actors).size,2)
 assert.equal(g.maps.find(m=>m.id===map).source,source)
 assert.ok(actors.every(id=>g.roster.find(r=>r.id===id).source===source))
 const next=draftMatch(g,2,{sources:[source],previous:actors},random)
 assert.ok(next.actors.every(id=>!actors.includes(id)))
 const reroll=draftMatch(g,2,{sources:[source],actors,slot:0},random)
 assert.equal(reroll.actors[1],actors[1]);assert.ok(!actors.includes(reroll.actors[0]))
 assert.throws(()=>draftMatch(g,2,{sources:[]},random),/мало/)
 assert.throws(()=>draftMatch(g,2,{sources:['Muhammad Ali vs. Bruce Lee'],previous:actors,actors:['r','s'],slot:4},random),/игрока/)
 const full=draftMatch(g,4,{sources:[source,'Robin Hood vs. Bigfoot']},random)
 assert.ok(g.maps.find(m=>m.id===full.map).max>=4)
})
test('Манчкин сохраняет переключение пола и проверяет порог 5 после модификатора смывки',()=>{
 const old={name:'Игрок',level:2,bonus:7},changed=toggleGender(old)
 assert.deepEqual(changed,{...old,gender:'f'})
 assert.deepEqual(toggleGender(JSON.parse(JSON.stringify(changed))),{...old,gender:'m'})
 assert.deepEqual(rollEscape(1,()=>3),{die:4,modifier:1,total:5,escaped:true})
 assert.equal(rollEscape(-2,()=>5).escaped,false)
 assert.equal(rollEscape(0,()=>4).escaped,true)
 assert.throws(()=>rollEscape(1.5),/модификатор/)
})
test('Дополнительная статистика оставляет старые записи пригодными для подсчёта',()=>{
 const rows=[{players:[{actor:'Детектив',win:true}]},
  {caseFile:{motive:'Месть'},players:[{actor:'Детектив',win:true},{actor:'Убийца',win:false}]},
  {caseFile:{motive:'Месть'},players:[{actor:'Убийца',win:true}]}]
 const [group]=groupWins(rows,m=>m.caseFile?.motive)
 assert.equal(group.games,2)
 assert.deepEqual([...group.wins],[['Детектив',1],['Убийца',1]])
})
test('Досье принимает только две разные роли и победителя, совпадающего с исходом',()=>{
 const rules=file('city').caseOptions
 const arrested='Детектив арестовал убийцу',escaped='Убийца выполнил цель'
 const roles=[{role:'r0',win:true},{role:'r1',win:false}]
 assert.equal(caseWinner(rules,arrested),'r0')
 assert.equal(caseWinner(rules,'Закончились раунды'),null)
 assert.equal(caseIssue(rules,roles,arrested),'')
 assert.equal(caseIssue(rules,roles,''),'')
 assert.match(caseIssue(rules,roles,escaped),/соответствовать исходу/)
 assert.match(caseIssue(rules,[roles[0],{role:'r0',win:false}],arrested),/одного детектива/)
 assert.match(caseIssue(rules,[roles[0],{...roles[1],win:true}],''),/одного победителя/)
})
test('Список арен и поиск по линейкам совпадают с правилами выбора в форме',()=>{
 const game=file('unmatched')
 assert.ok(availableMaps(game,2).some(m=>m.id==='heorot'))
 assert.ok(!availableMaps(game,3).some(m=>m.id==='heorot'))
 assert.equal(matchesExtraSearch('Cthulhu: Sanity Check','Ктулху','  КТУЛХУ '),true)
 assert.equal(matchesExtraSearch('Cthulhu: Sanity Check','Ктулху','cthulhu'),true)
 assert.equal(matchesExtraSearch('Cthulhu: Sanity Check','Ктулху','зомби'),false)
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
test('Массовый импорт проверяет строки и дописывает уникальные id, сохраняя колоду',()=>{
 const parsed=parseCardImport('Перехват | 2 | Заберите жетон.\n\nРезерв | | Получите жетон.\nВыступление | Возьмите карту.')
 assert.deepEqual(parsed.errors,[])
 assert.deepEqual(parsed.cards.map(c=>c.count),[2,1,1])
 const invalid=parseCardImport(' | 2 | Текст\nБрак | 1.5 | Текст\nНеполная | 2\nБрак | 10001 | Текст')
 assert.equal(invalid.errors.length,4)
 const copy=structuredClone(game),before=structuredClone(copy.cards)
 const imported=appendCardImport(copy,'events','base',parsed.cards,()=>before[0].id)
 assert.deepEqual(copy.cards.slice(0,before.length),before)
 assert.deepEqual(imported.map(c=>c.id),[1,2,3].map(n=>before[0].id+'-'+n))
 assert.deepEqual(validate(copy).errors,[])
 assert.throws(()=>appendCardImport(copy,'missing','base',parsed.cards,()=>''),/колоду/)
 assert.equal(copy.cards.length,before.length+3)
})
test('Коллекция различает ненастроенный и пустой набор и отфильтровывает удалённые коробки',async()=>{
 const {collectionFor,setCollection}=await import('../dist/storage/index.js')
 const db={},g=file('carcassonne')
 assert.equal(collectionFor(db,g),undefined)
 setCollection(db,g,['x2','x2','missing'])
 assert.deepEqual(collectionFor(db,g),['x2'])
 setCollection(db,g,[])
 assert.deepEqual(collectionFor(JSON.parse(JSON.stringify(db)),g),[])
 const u=file('unmatched')
 setCollection(db,u,['Cobble & Fog'])
 assert.deepEqual(collectionFor(db,u),['Cobble & Fog'])
})
test('Старая IndexedDB с одним хранилищем переносит фото отдельно и сохраняет активную партию',async t=>{
 const {local}=await import('../dist/storage/local.js')
 const {upgradeCatalog}=await import('../dist/data/upgrades.js')
 const fresh=file('unmatched'),older=structuredClone(fresh)
 older.catalogVersion=2;delete older.maps
 older.roster.push({id:'mine',name:'Мой герой',source:'Моя коробка'})
 const match={id:'old',date:'2026-12-06',game:'unmatched',title:'Игра',boxes:[],players:[{name:'Игрок',win:true}]}
 const active=act(createSession(game),{type:'draw'})
 delete active.availableDecks;delete active.danger
 const photo='data:image/jpeg;base64,AA=='
 const old={version:3,games:[older,game],sessions:{[game.id]:active},matches:[match],profiles:['Игрок'],photos:{scan:photo},drafts:{},trackers:{}}
 const stores=new Map([['sessions',new Map([['table-v3',{state:old,revision:7}]])]])
 const key=k=>JSON.stringify(k)
 const database={
  objectStoreNames:{contains:name=>stores.has(name)},createObjectStore:name=>stores.set(name,new Map()),
  transaction(){
   const tx={objectStore(name){
    const values=stores.get(name)
    return {
     get(id){const result={result:structuredClone(values.get(name==='sessions'?id:key(id)))};queueMicrotask(()=>result.onsuccess?.());return result},
     put(value,id){values.set(name==='sessions'?id:key(id),structuredClone(value))},
     delete(id){values.delete(key(id))}
    }
   }}
   setImmediate(()=>tx.oncomplete())
   return tx
  }
 }
 globalThis.indexedDB={open(name,version){
  assert.equal(name,'igrostol');assert.equal(version,2)
  const request={result:database}
  queueMicrotask(()=>{request.onupgradeneeded();request.onsuccess()})
  return request
 }}
 t.after(()=>delete globalThis.indexedDB)
 const loaded=await local.load('table-v3')
 assert.equal(loaded.revision,7)
 assert.ok(upgradeCatalog(loaded.state,[fresh,game]))
 assert.equal(await local.save('table-v3',loaded.state,7),8)
 const saved=await local.load('table-v3')
 assert.equal(saved.state.photos.scan,photo)
 assert.equal(stores.get('photos').get(key(['table-v3','scan'])),photo)
 assert.deepEqual(saved.state.sessions[game.id],active)
 assert.deepEqual(saved.state.matches,[match])
 assert.ok(saved.state.games[0].roster.some(r=>r.id==='mine'))
 assert.ok(saved.state.games[0].maps.length)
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

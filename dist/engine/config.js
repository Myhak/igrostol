import {validateWidgets} from './widget-config.js'
import {legacyCounter,mergeCounters,tableCounters} from './counters.js'
export const modules={'decks':'Колоды','match-log':'Журнал','score-tracker':'Счёт'}
const obj=x=>!!x&&typeof x==='object'&&!Array.isArray(x)
const str=x=>typeof x==='string'&&!!x.trim()
const id=x=>str(x)&&/^[\w.-]+$/.test(x)&&!['__proto__','prototype','constructor'].includes(x)
const list=x=>Array.isArray(x)?x:[]
export function normalizeCard(card){
 if(!obj(card)||!['title','effect','copies'].some(key=>Object.hasOwn(card,key)))return card
 const {title,effect,copies,...rest}=card
 return {...rest,name:rest.name??title,effectText:rest.effectText??effect,count:rest.count??copies}
}
const whole=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max
const textList=x=>Array.isArray(x)&&x.every(str)
const resultModes=['cooperative','factions','houses','outer-rim','heroes-journal','dungeon-campaign','cyclades-journal','legend-journal']
export const validPick=p=>obj(p)&&whole(p.draw,2,100)&&p.keep===1&&['bottom','discard'].includes(p.restTo)
export function matchesExtraSearch(name,group,query){
 const normalize=value=>(value||'').normalize('NFKC').trim().toLocaleLowerCase('ru')
 const term=normalize(query)
 return normalize(name).includes(term)||normalize(group).includes(term)
}
export function removeCatalogDeck(game,id){
 game.decks=(game.decks||[]).filter(d=>d.id!==id)
 game.cards=(game.cards||[]).filter(c=>c.deck!==id)
 for(const counter of game.counters||[])if(counter.cardLimit?.deck===id)delete counter.cardLimit
 pruneFeatureReferences(game)
 const example=game.example
 if(example){
  example.actions=(example.actions||[]).filter(a=>a.deck!==id)
  if(example.active)example.active=example.active.filter(deck=>deck!==id)
  if(!example.actions.length)delete game.example
 }
}
export function removeCatalogExpansion(game,id){
 if(id==='base')throw Error('Базовую игру нельзя удалить')
 const removed=new Set((game.setupOptions||[]).filter(o=>o.expansion===id).map(o=>o.id))
 for(const d of game.decks||[])if(d.expansion===id||removed.has(d.requiresOption))removeCatalogDeck(game,d.id)
 game.expansions=game.expansions.filter(box=>box.id!==id)
 game.setupOptions=(game.setupOptions||[]).filter(o=>!removed.has(o.id))
 game.cards=(game.cards||[]).filter(card=>card.expansion!==id)
 if(game.roster)game.roster=game.roster.filter(r=>r.expansion!==id)
 if(game.progression){
  game.progression.expansions=game.progression.expansions.filter(key=>key!==id)
  if(!game.progression.expansions.length)delete game.progression
 }
 if(game.expansionScores)delete game.expansionScores[id]
 pruneFeatureReferences(game)
 const example=game.example
 if(example?.expansions)example.expansions=example.expansions.filter(box=>box!==id)
 if(example?.setupOptions)example.setupOptions=example.setupOptions.filter(o=>!removed.has(o))
}
export function pruneFeatureReferences(game){
 const hasDeck=id=>game.decks?.some(deck=>deck.id===id)
 const hasBox=id=>game.expansions?.some(box=>box.id===id)
 const counters=tableCounters(game)
 const hasCounter=id=>counters.some(counter=>counter.id===id)
 const play=game.deckPlay,dungeon=game.trackerFeatures?.dungeon
 if(obj(play)){
  if(play.spawn&&(!hasDeck(play.spawn.deck)||!hasCounter(play.spawn.zones)))delete play.spawn
  if(play.spawn?.round&&!hasCounter(play.spawn.round))delete play.spawn.round
  if(play.jump&&(!hasDeck(play.jump.deck)||!hasCounter(play.jump.counter)))delete play.jump
  if(play.battleDeck&&!hasDeck(play.battleDeck))delete play.battleDeck
  if(play.counterOutcome&&!hasCounter(play.counterOutcome.counter))delete play.counterOutcome
  if(obj(play.phaseCounters))play.phaseCounters=Object.fromEntries(Object.entries(play.phaseCounters).filter(([,key])=>hasCounter(key)))
  if(Array.isArray(play.notices)){
   play.notices=play.notices.filter(rule=>obj(rule)&&[...list(rule.any),...list(rule.all)].every(item=>obj(item)&&hasCounter(item.counter)))
   if(!play.notices.length)delete play.notices
  }
 }
 if(Array.isArray(dungeon?.decks)&&Array.isArray(dungeon.expansions)){
  dungeon.decks=dungeon.decks.filter(hasDeck);dungeon.expansions=dungeon.expansions.filter(hasBox)
  if(!dungeon.decks.length||!dungeon.expansions.length)delete game.trackerFeatures.dungeon
 }
}
function validateFeatures(game,errors){
 const references=(rows,field)=>value=>id(value)&&rows.some(row=>row[field]===value)
 const deck=references(game.decks,'id'),box=references(game.expansions,'id'),counter=references(tableCounters(game),'id')
 const tracker=game.trackerFeatures,play=game.deckPlay
 const arrayOf=(rows,validate)=>Array.isArray(rows)&&rows.length>0&&rows.every(validate)
 const optional=(value,check)=>value==null||check(value)
 if(!optional(game.timers,value=>typeof value==='boolean')){errors.push('Таймеры · укажите true или false');delete game.timers}
 if(!optional(tracker,f=>obj(f)&&optional(f.goals,values=>arrayOf(values,g=>obj(g)&&whole(g.value,2,99999)&&str(g.label)))&&
  optional(f.tags,t=>obj(t)&&textList(t.races)&&textList(t.classes)&&optional(t.tieClass,str)&&optional(t.helperRace,str))&&
  optional(f.multiMonster,value=>typeof value==='boolean')&&
  optional(f.dungeon,d=>obj(d)&&str(d.label)&&arrayOf(d.decks,deck)&&arrayOf(d.expansions,box)))){
  errors.push('Трекер · проверьте цели, метки и ссылки на подземелья');delete game.trackerFeatures
 }
 const condition=c=>obj(c)&&counter(c.counter)&&(Number.isSafeInteger(c.min)||Number.isSafeInteger(c.max))&&
  optional(c.min,Number.isSafeInteger)&&optional(c.max,Number.isSafeInteger)&&(c.min==null||c.max==null||c.min<=c.max)
 if(!optional(play,f=>obj(f)&&optional(f.manualDraws,value=>typeof value==='boolean')&&optional(f.disabledDecks,ids=>arrayOf(ids,id))&&
  optional(f.spawn,s=>obj(s)&&deck(s.deck)&&counter(s.zones)&&optional(s.round,counter))&&
  optional(f.jump,j=>obj(j)&&deck(j.deck)&&counter(j.counter))&&optional(f.battleDeck,deck)&&
  optional(f.phaseCounters,p=>obj(p)&&Object.entries(p).every(([phase,value])=>id(phase)&&counter(value)))&&
  optional(f.counterOutcome,o=>obj(o)&&counter(o.counter)&&arrayOf(o.options,row=>obj(row)&&str(row.label)&&
   (Number.isSafeInteger(row.value)!==Number.isSafeInteger(row.delta))))&&
  optional(f.notices,rows=>arrayOf(rows,r=>obj(r)&&['loss','win','info'].includes(r.kind)&&str(r.text)&&(r.any||r.all)&&
   optional(r.any,a=>arrayOf(a,condition))&&optional(r.all,a=>arrayOf(a,condition)))))){
  errors.push('Колоды · проверьте настройки действий и условий стола');delete game.deckPlay
 }
}
export function parse(raw){
 try{return {value:JSON.parse(raw),errors:[]}}catch(e){return {value:null,errors:['Ошибка JSON · '+e.message]}}
}
export function parseCardImport(text){
 const cards=[],errors=[]
 String(text??'').split(/\r?\n/).forEach((line,index)=>{
  if(!line.trim())return
  const [name,second,...rest]=line.split('|').map(s=>s.trim())
  const copies=rest.length?second:''
  const effectText=rest.length?rest.join(' | '):second
  const count=copies?Number(copies):1
  const error=!name?'укажите название':!effectText||!rest.length&&/^\d+$/.test(effectText)?'укажите текст эффекта':
   copies&&(!/^\d+$/.test(copies)||!Number.isSafeInteger(count)||count<1||count>10000)?'число копий должно быть целым от 1 до 10 000':null
  if(error)errors.push('Строка '+(index+1)+' · '+error)
  else cards.push({name,count,effectText})
 })
 return {cards,errors}
}
export function appendCardImport(game,deckId,expansion,rows,newId){
 const deck=game.decks.find(d=>d.id===deckId)
 const required=deck?.expansion||game.setupOptions?.find(o=>o.id===deck?.requiresOption)?.expansion
 if(!deck||!game.expansions.some(box=>box.id===expansion)||required&&expansion!==required)throw Error('Выберите колоду и подходящее дополнение')
 if(!rows.length||rows.some(row=>!str(row.name)||!str(row.effectText)||!Number.isSafeInteger(row.count)||row.count<1||row.count>10000))
  throw Error('Исправьте строки импорта')
 const ids=new Set(game.cards.map(c=>c.id))
 const additions=rows.map(row=>{
  const prefix=newId()
  let id=prefix,n=1
  while(ids.has(id))id=prefix+'-'+n++
  ids.add(id)
  return {...row,id,game:game.id,deck:deckId,expansion,type:'event'}
 })
 game.cards.push(...additions)
 return additions
}
export function appendCatalogCards(game,deckId,expansion,rows,newId){
 const deck=game.decks.find(d=>d.id===deckId)
 const required=deck?.expansion||game.setupOptions?.find(o=>o.id===deck?.requiresOption)?.expansion
 if(!deck||!game.expansions.some(box=>box.id===expansion)||required&&required!==expansion)throw Error('Выберите колоду и подходящее дополнение')
 if(!rows.length||rows.length>250)throw Error('Добавьте от 1 до 250 карт за раз')
 const numbers=new Set(game.cards.filter(c=>c.deck===deckId&&c.expansion===expansion).map(c=>c.physicalNumber))
 const ids=new Set(game.cards.map(c=>c.id))
 const cards=rows.map(row=>{
  const name=String(row.name??'').trim(),key=newId()
  if(!name||!id(key)||ids.has(key)||!row.photo&&!whole(row.physicalNumber,1,100000))throw Error('Проверьте названия, фотографии и номера карт')
  if(row.physicalNumber!=null&&numbers.has(row.physicalNumber))throw Error('Номер '+row.physicalNumber+' уже есть в этой колоде и дополнении')
  ids.add(key);numbers.add(row.physicalNumber)
  return {...row,name,id:key,game:game.id,deck:deckId,expansion,count:1,type:'event'}
 })
 game.cards.push(...cards)
 return cards
}
export function physicalCardRows(from,to,prefix){
 if(!whole(from,1,100000)||!whole(to,from,100000)||to-from>=250||!str(prefix))throw Error('Укажите префикс и диапазон из 1–250 номеров от 1 до 100 000')
 return Array.from({length:to-from+1},(_,index)=>({name:prefix.trim()+' '+(from+index),physicalNumber:from+index}))
}
export function validate(raw){
 const errors=[]
 if(!obj(raw)||!id(raw.id)||!str(raw.name))return {errors:['Нужны идентификатор игры и название'],game:null}
 const g={...raw}, theme=typeof g.theme==='string'?parse(g.theme).value:g.theme
 g.theme={}
 if(!obj(theme))errors.push('Тема · неверный JSON или формат объекта')
 else for(const [key,value] of Object.entries(theme)){
  const valid=typeof value==='string'&&(
   ['paper','accent','accent-ink','text','panel','bar','bg','edge','frame','muted','faint','button','selected','card','glow','ice','ember','rust','hover','ok'].includes(key)?/^#[\da-f]{3,8}$/i.test(value):
   ['title-font','body-font'].includes(key)?/^[\w ,"'-]+$/.test(value):
   key==='pattern'?/^[\w#.,%() /-]+$/.test(value)&&!/(url|image|var|paint|element)\s*\(/i.test(value):
   key==='motif'?/^[MmLlHhVvQqTtCcSsAaZz0-9., +\-]+$/.test(value):
   key==='border-style'?['solid','double','dashed'].includes(value):
   key==='heading-style'?['italic','normal'].includes(value):
   ['lift','radius'].includes(key)?/^\d+(px|rem)$/.test(value):key==='scheme'?['dark','light'].includes(value):false)
  if(valid)g.theme[key]=value
  else errors.push('Тема · проверьте поле '+key)
 }
 g.modules=[...new Set(list(raw.modules).filter(x=>Object.hasOwn(modules,x)))]
 if(!g.modules.length||g.modules.length!==list(raw.modules).length)errors.push('Проверьте список модулей')
 if(!Number.isInteger(g.players?.min)||g.players.min<1||!Number.isInteger(g.players?.max)||g.players.max<g.players.min||g.players.max>100){errors.push('Неверные границы числа игроков');g.players={min:1,max:6}}
 function unique(key,label,check,normalize=value=>value){
  const seen=new Set()
  if(raw[key]!=null&&!Array.isArray(raw[key]))errors.push(label+' · нужен массив')
  return list(raw[key]).map(normalize).filter((item,j)=>{
   const prefix=label+' '+(item?.name||j+1)+' · '
   if(!id(item?.id)||!str(item?.name)){errors.push(prefix+'нужны id и название');return false}
   if(seen.has(item.id)){errors.push(prefix+'повтор id '+item.id);return false}
   seen.add(item.id)
   const issues=check(item)
   errors.push(...issues.map(e=>prefix+e))
   return !issues.length
  })
 }
 g.expansions=unique('expansions','Дополнение',e=>[
  ...(e.max!=null&&!whole(e.max,1,100)?['неверный лимит игроков']:[]),
  ...(g.resultMode==='dungeon-campaign'&&e.questCount!=null&&!whole(e.questCount,1,100)?['неверное число сценариев']:[]),
  ...(e.tileCount!=null&&!whole(e.tileCount,0,10000)?['неверное число тайлов']:[])
 ])
 if(!g.expansions.some(e=>e.id==='base'))g.expansions.unshift({id:'base',name:'Базовая игра'})
 g.setupOptions=unique('setupOptions','Условие партии',o=>{
  if(!g.expansions.some(x=>x.id===o.expansion))return ['неизвестное дополнение']
  if(!Number.isInteger(o.minPlayers)||o.minPlayers<1||o.requiredFrom!=null&&(!Number.isInteger(o.requiredFrom)||o.requiredFrom<o.minPlayers))return ['неверные границы числа игроков']
  return []
 })
 g.decks=unique('decks','Колода',d=>{
  if(d.requiresOption&&!g.setupOptions.some(o=>o.id===d.requiresOption))return ['неизвестное условие партии']
  if(d.expansion&&!g.expansions.some(x=>x.id===d.expansion))return ['неизвестное дополнение']
  const {when,count,pick}=d.scenario||{}
  return [
   ...(!str(when)||!whole(count,1,100)?['задайте момент и число карт от 1 до 100']:[]),
   ...(pick!=null&&!validPick(pick)?['для выбора укажите 2–100 карт, одну оставляемую карту и направление для остатка']:[]),
   ...(d.filterByTag!=null&&(!obj(d.filterByTag)||!str(d.filterByTag.label))?['для фильтра по тегу укажите подпись']:[]),
   ...(d.hideFromLedger!=null&&typeof d.hideFromLedger!=='boolean'?['укажите true или false для скрытия с игрового стола']:[]),
   ...(d.maxPlayers!=null&&!whole(d.maxPlayers,1,100)?['неверный предел числа игроков']:[])
  ]
 })
 const legacyCounters=unique('tableCounters','Счётчик',c=>{
  const {min,max,start,step=1,warning}=c
  return [min,max,start,step].every(Number.isSafeInteger)&&min>=0&&min<=start&&start<=max&&step>0&&
   (c.warningHigh==null||typeof c.warningHigh==='boolean')&&
   (warning==null||Number.isSafeInteger(warning)&&warning>=min&&warning<=max)?[]:['неверный диапазон']
 })
 delete g.tableCounters
 if(legacyCounters.length&&(raw.counters==null||Array.isArray(raw.counters)))
  g.counters=mergeCounters(raw.counters??[],legacyCounters.map(legacyCounter))
 g.cards=unique('cards','Карта',c=>{
  const problems=[]
  if(c.game!==g.id)problems.push('неверная игра')
  if(!g.decks.some(d=>d.id===c.deck))problems.push('неизвестная колода '+c.deck)
  if(!g.expansions.some(e=>e.id===c.expansion))problems.push('неизвестное дополнение '+c.expansion)
  if(!Number.isSafeInteger(c.count)||c.count<0||c.count>10000)problems.push('число копий должно быть целым от 0 до 10 000')
  if(!str(c.type))problems.push('укажите тип')
  if(c.physicalNumber!=null&&!whole(c.physicalNumber,1,100000))problems.push('неверный номер физической карты')
  if(c.sample!=null&&typeof c.sample!=='boolean')problems.push('неверная отметка карты-примера')
  if(c.controlLimit!=null&&!whole(c.controlLimit,1,1000))problems.push('неверный лимит меток контроля')
  if(c.choices!=null&&(![2,3].includes(list(c.choices).length)||!c.choices.every(x=>str(x?.title)&&str(x?.text))))problems.push('нужно 2–3 заполненных варианта')
  if(!str(c.effectText)&&!c.choices&&!c.photo&&!isPhysical(c))problems.push('нужен текст, варианты или фотография')
  if(c.scaling!=null&&(c.scaling.type!=='per-player'||!str(c.scaling.text)||!c.scaling.text.includes('{N}')))problems.push('для пересчёта укажите {N}')
  if(c.levels!=null&&(!obj(c.levels)||!['blue','yellow','orange','red'].every(k=>Number.isSafeInteger(c.levels[k])&&c.levels[k]>=0)))problems.push('укажите число зомби для всех уровней опасности')
  return problems
 },normalizeCard)
 g.roster=unique('roster','Персонаж',r=>[
  ...(!str(r.source)?['укажите источник']:[]),
  ...(r.hp!=null&&!whole(r.hp,1,999)?['неверный запас здоровья']:[]),
  ...(r.sidekicks!=null&&(!Array.isArray(r.sidekicks)||!r.sidekicks.every(s=>obj(s)&&str(s.name)&&whole(s.hp,1,999)&&whole(s.count,1,12)))?['неверные данные помощников']:[]),
  ...(r.color!=null&&!/^#[\da-f]{6}$/i.test(r.color)?['неверный цвет']:[]),
  ...(r.expansion!=null&&!g.expansions.some(box=>box.id===r.expansion)?['неизвестное дополнение']:[]),
  ...(r.faction!=null&&!str(r.faction)||r.note!=null&&!str(r.note)?['неверная фракция или памятка']:[]),
  ...(r.minSeats!=null&&!whole(r.minSeats,0,g.players.max)||r.maxSeats!=null&&!whole(r.maxSeats,r.minSeats||0,g.players.max)?['неверное число участников для роли']:[])
 ])
 g.maps=unique('maps','Арена',r=>str(r.source)&&(!r.max||Number.isInteger(r.max)&&r.max>=2)?[]:['проверьте набор и вместимость'])
 g.expansionScores=Object.fromEntries(Object.entries(obj(raw.expansionScores)?raw.expansionScores:{})
  .filter(([key])=>g.expansions.some(x=>x.id===key)).map(([key,labels])=>[key,list(labels).filter(str)]))
 g.sources=list(g.sources).filter(s=>typeof s==='string'&&/^https:\/\//.test(s))
 g.scores=list(g.scores).filter(str)
 g.types=obj(g.types)?g.types:{}
 if(raw.turnReference!=null){
  g.turnReference=list(raw.turnReference).filter(r=>obj(r)&&str(r.title)&&textList(r.steps)&&r.steps.length>0)
  if(!Array.isArray(raw.turnReference)||g.turnReference.length!==raw.turnReference.length)errors.push('Памятка · проверьте заголовки и шаги')
 }
 if(raw.customDice!=null)g.customDice=unique('customDice','Кубик',d=>
  Array.isArray(d.faces)&&whole(d.faces.length,2,100)&&d.faces.every(f=>obj(f)&&str(f.label)&&str(f.symbol)&&whole(f.success??0,0,100))&&
  whole(d.max,1,20)?[]:['проверьте грани и число кубиков'])
 if(raw.resultMode!=null&&!resultModes.includes(raw.resultMode)){delete g.resultMode;errors.push('Неизвестный режим итогов партии')}
 if(raw.baseTiles!=null&&!whole(raw.baseTiles,1,10000)){delete g.baseTiles;errors.push('Неверное базовое число тайлов')}
 if(raw.adventure!=null&&(!obj(raw.adventure)||!textList(raw.adventure.villains)||!raw.adventure.villains.length||!textList(raw.adventure.minions)||
  raw.adventure.trackHealth!=null&&typeof raw.adventure.trackHealth!=='boolean')){
  delete g.adventure;errors.push('Приключения · проверьте злодеев и приспешников')
 }
 g.goal=Number.isInteger(g.goal)&&g.goal>1?g.goal:10
 validateWidgets(g,{...raw,counters:g.counters},errors,id)
 validateFeatures(g,errors)
 return {game:g,errors}
}
export function limit(g,extras=[]){return Math.max(g.players.max,...(g.expansions||[]).filter(e=>extras.includes(e.id)).map(e=>e.max||0))}
export function inspect(raws){
 const games=[],errors=[]
 for(const raw of raws){
  const r=validate(raw)
  errors.push(...r.errors.map(x=>(raw?.name||'Игра')+' · '+x))
  if(!r.game)continue
  if(games.some(g=>g.id===r.game.id)){errors.push('Повтор id игры '+r.game.id);continue}
  games.push(r.game)
 }
 return {games,errors}
}

export const isPhysical=c=>Number.isSafeInteger(c?.physicalNumber)&&c.physicalNumber>0&&!c.effectText&&!c.photo&&!c.choices
export function playableDecks(game,decks=game.decks){
 const disabled=game?.deckPlay?.disabledDecks
 return disabled?.length?decks.filter(deck=>!disabled.includes(deck.id)):decks
}
export function setupRules(g,players,expansions=[],selected=[]){
 const options=(g.setupOptions||[]).filter(o=>o.expansion==='base'||expansions.includes(o.expansion)).map(o=>{
  const available=players>=o.minPlayers,required=available&&o.requiredFrom!=null&&players>=o.requiredFrom
  return {...o,available,required,enabled:available&&(required||selected.includes(o.id))}
 })
 const enabled=options.filter(o=>o.enabled).map(o=>o.id)
 const decks=playableDecks(g).filter(d=>(!d.expansion||d.expansion==='base'||expansions.includes(d.expansion))&&
  (!d.requiresOption||enabled.includes(d.requiresOption))&&(!d.maxPlayers||players<=d.maxPlayers))
 // Changing the player count mid-session must not silently add or drop a deck.
 const limits={min:g.players.min,max:limit(g,expansions)}
 for(const o of options){
  if(o.enabled)limits.min=Math.max(limits.min,o.minPlayers)
  else if(o.requiredFrom!=null)limits.max=Math.min(limits.max,o.requiredFrom-1)
 }
 return {options,enabled,decks,limits}
}

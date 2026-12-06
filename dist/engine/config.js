export const modules={'decks':'Колоды','match-log':'Журнал','score-tracker':'Счёт'}
const obj=x=>!!x&&typeof x==='object'&&!Array.isArray(x)
const str=x=>typeof x==='string'&&!!x.trim()
const id=x=>str(x)&&/^[\w.-]+$/.test(x)&&!['__proto__','prototype','constructor'].includes(x)
const list=x=>Array.isArray(x)?x:[]
export function parse(raw){
 try{return {value:JSON.parse(raw),errors:[]}}catch(e){return {value:null,errors:['Ошибка JSON · '+e.message]}}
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
 function unique(key,label,check){
  const seen=new Set()
  if(raw[key]!=null&&!Array.isArray(raw[key]))errors.push(label+' · нужен массив')
  return list(raw[key]).filter((item,j)=>{
   const prefix=label+' '+(item?.name||j+1)+' · '
   if(!id(item?.id)||!str(item?.name)){errors.push(prefix+'нужны id и название');return false}
   if(seen.has(item.id)){errors.push(prefix+'повтор id '+item.id);return false}
   seen.add(item.id)
   const issues=check(item)
   errors.push(...issues.map(e=>prefix+e))
   return !issues.length
  })
 }
 g.expansions=unique('expansions','Дополнение',e=>e.max!=null&&(!Number.isInteger(e.max)||e.max<1||e.max>100)?['неверный лимит игроков']:[])
 if(!g.expansions.some(e=>e.id==='base'))g.expansions.unshift({id:'base',name:'Базовая игра'})
 g.setupOptions=unique('setupOptions','Условие партии',o=>{
  if(!g.expansions.some(x=>x.id===o.expansion))return ['неизвестное дополнение']
  if(!Number.isInteger(o.minPlayers)||o.minPlayers<1||o.requiredFrom!=null&&(!Number.isInteger(o.requiredFrom)||o.requiredFrom<o.minPlayers))return ['неверные границы числа игроков']
  return []
 })
 g.decks=unique('decks','Колода',d=>{
  if(d.requiresOption&&!g.setupOptions.some(o=>o.id===d.requiresOption))return ['неизвестное условие партии']
  return !str(d.scenario?.when)||!Number.isInteger(d.scenario?.count)||d.scenario.count<1||d.scenario.count>100?['задайте момент и число карт от 1 до 100']:[]
 })
 g.cards=unique('cards','Карта',c=>{
  const problems=[]
  if(c.game!==g.id)problems.push('неверная игра')
  if(!g.decks.some(d=>d.id===c.deck))problems.push('неизвестная колода '+c.deck)
  if(!g.expansions.some(e=>e.id===c.expansion))problems.push('неизвестное дополнение '+c.expansion)
  if(!Number.isSafeInteger(c.count)||c.count<0||c.count>10000)problems.push('число копий должно быть целым от 0 до 10 000')
  if(!str(c.type))problems.push('укажите тип')
  if(c.choices!=null&&(![2,3].includes(list(c.choices).length)||!c.choices.every(x=>str(x?.title)&&str(x?.text))))problems.push('нужно 2–3 заполненных варианта')
  if(!str(c.effectText)&&!c.choices&&!c.photo&&!isPhysical(c))problems.push('нужен текст, варианты или фотография')
  if(c.scaling!=null&&(c.scaling.type!=='per-player'||!str(c.scaling.text)||!c.scaling.text.includes('{N}')))problems.push('для пересчёта укажите {N}')
  return problems
 })
 g.roster=unique('roster','Персонаж',r=>str(r.source)?[]:['укажите источник'])
 g.sources=list(g.sources).filter(s=>typeof s==='string'&&/^https:\/\//.test(s))
 g.scores=list(g.scores).filter(str)
 g.types=obj(g.types)?g.types:{}
 g.goal=Number.isInteger(g.goal)&&g.goal>1?g.goal:10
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
export function setupRules(g,players,expansions=[],selected=[]){
 const options=(g.setupOptions||[]).filter(o=>expansions.includes(o.expansion)).map(o=>{
  const available=players>=o.minPlayers,required=available&&o.requiredFrom!=null&&players>=o.requiredFrom
  return {...o,available,required,enabled:available&&(required||selected.includes(o.id))}
 })
 const enabled=options.filter(o=>o.enabled).map(o=>o.id)
 const decks=g.decks.filter(d=>!d.requiresOption||enabled.includes(d.requiresOption))
 // Changing the player count mid-session must not silently add or drop a deck.
 const limits={min:g.players.min,max:limit(g,expansions)}
 for(const o of options){
  if(o.enabled)limits.min=Math.max(limits.min,o.minPlayers)
  else if(o.requiredFrom!=null)limits.max=Math.min(limits.max,o.requiredFrom-1)
 }
 return {options,enabled,decks,limits}
}

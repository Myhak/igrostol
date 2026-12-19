import {deckPlan,modes} from '../engine/deck-plan.js'
import {beasts,planets,colors} from '../engine/deck-recipes.js'
import {ctx,e,field,check,opt,select} from './common.js'

export const originals=g=>ctx.defaults?.find(x=>x.id===g.id)
export const deckModes=()=>select('Как играть','playMode',Object.entries(modes).map(([v,name])=>opt(v,name)).join(''))
export function planInputs(g,settings){
 const {expansions,inputs,players,mode}=settings
 const has=id=>expansions.includes(id),id=g.id
 const flag=(k,label)=>check(label,'plan-'+k,'yes',inputs[k]==='yes')
 const num=(k,label,start=0,max=500)=>field(label,'plan-'+k,inputs[k]??start,'number','min="0" max="'+max+'"')
 const choose=(k,label,options)=>select(label,'plan-'+k,options.map(v=>opt(v,v,v===inputs[k])).join(''))
 const count=(k,label,n)=>mode==='numbers'?num(k,label,n):''
 const rows=[]
 if(id==='white-death-demo'||id==='zombicide-undead-or-alive'){
  if(id==='white-death-demo'){
   if(has('x1'))rows.push(flag('advanced','Заменить базовую колоду продвинутой'))
   if(has('x5'))rows.push(num('walkers','Карт ходоков',0,18),num('climbers','Карт лазунов',0,18))
   if(has('x2'))rows.push(...beasts.map((name,i)=>count('beast'+i,name+' · карт действий',3)))
  }
  rows.push(num('bosses','Выбранных отродий',1,100))
 }else if(id==='thrones'&&has('x1')&&has('x2')&&has('x3')){
  rows.push(flag('alternate','Альтернативные карты домов вместо сценариев'))
 }else if(id==='outer-rim'&&has('x1')){
  if(players===1)rows.push(choose('bot','Стартовая карта ИИ',['90','91','92']))
  rows.push(count('nav','Карт навигации'),...planets.map((name,i)=>count('planet'+i,name)),count('core','Карт Ядра'))
 }else if(id==='unfathomable'&&has('x1'))rows.push(count('myths','Мифов после замены личных карт'))
 else if(id==='maximum-apocalypse'){
  rows.push(field('Миссия','plan-mission',inputs.mission||'','text','maxlength="100"'))
  rows.push(...colors.map((name,i)=>num('find'+i,name+' · карт по миссии')))
 }else if(id==='defenders-of-the-wild')rows.push(num('difficulty','Усиленных карт вместо обычных',0,6))
 else if(id==='hogwarts-battle'){
  if(has('x1')||has('x2'))rows.push(choose('stage','Комплект',['База',...['x1','x2'].flatMap((key,i)=>has(key)?[1,2,3,4].map(n=>(i?'Урок ':'История ')+n):[])]))
  if(has('y2'))rows.push(count('dark','Событий после подготовки части'))
 }
 return rows.join('')
}

export function preview(g,settings,preferences){
 const plan=deckPlan(g,settings,originals(g))
 const {mode,guide,issue}=plan
 const active=plan.decks.filter(({d,problem})=>preferences?.get(d.id)??(mode!=='demo'||!problem)).map(({d})=>d.id)
 const trouble=plan.decks.filter(x=>x.problem&&active.includes(x.d.id))
 const problem=issue||(mode!=='box'&&(!active.length?'Выберите хотя бы одну стопку.':trouble.length?'Снимите отметки с неполных стопок или выберите «Играем с коробкой».':''))
 const tips={
  box:'Карты остаются у игроков. Памятка, инструменты и запись результата доступны сразу.',
  numbers:'Разложите каждую подготовленную стопку по номерам. Если их нет, присвойте картам постоянные номера от 1. Приложение называет номер, текст читайте на карте.',
  own:'Используются ваши записи, фото и номера. Снимите отметку, если стопка остаётся на столе.',
  demo:'Только карты-примеры. Состав и эффекты учебные. Стопки без примеров изначально отключены.'
 }
 const fields=plan.decks.map(({d,total,problem})=>{
  const need=d.size&&mode!=='numbers'?' / '+d.size:''
  const display=mode==='box'?(d.size?' · '+(d.pairs?'7 из 13':d.size)+' карт':''):' · '+total+(mode==='demo'?'':need)+(problem?' · '+problem:'')
  return check(d.name+display,'active',d.id,active.includes(d.id))
 }).join('')
 const machines=g.id==='defenders-of-the-wild'&&['numbers','own'].includes(mode)
 const group=mode==='own'?({
  'white-death-demo':'Действия зверей заносите в «Отродья» набора зверей с группой по имени. Для лазунов и ходоков задайте группу в колоде зомби.',
  'outer-rim':'Для каждой планетной встречи укажите группу по рубашке. Для дополнения ИИ выберите группу стартовой карты.',
  'maximum-apocalypse':'В редакторе укажите цвет каждой находки в поле «Группа для сборки колоды».',
  unfathomable:'Для кошмаров используйте группу «Кошмары» в прежней стопке благословений. Отметьте персональные мифы отдельной группой.',
  'hogwarts-battle':'Для событий дополнений укажите историю или урок в редакторе карт.',
  thrones:'Для штатных карт одичалых и номеров подтвердите сверку в редакторе.'
 })[g.id]:''
 const notes=[tips[mode],...guide,group,machines?'Позиции 1–6 — обычные, 8–13 — их усиленные пары в том же порядке. Позиция 7 без пары. В редакторе задайте позицию через группу.':''].filter(Boolean)
 return {active,problem,fields,notes:notes.map(x=>'<p>'+e(x)+'</p>').join('')}
}

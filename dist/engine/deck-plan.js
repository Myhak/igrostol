import {setupRules} from './config.js'
import {createSession,shuffle} from './decks.js'
import {recipes} from './deck-recipes.js'

export const modes={box:'Играем с коробкой',own:'Мои карты',numbers:'По номерам из коробки',demo:'Демонстрация'}
const count=cards=>cards.reduce((sum,c)=>sum+c.count,0)
const numbered=(g,d,n)=>Array.from({length:n},(_,i)=>{
 const physicalNumber=(d.first||1)+i
 return {id:d.id+'-'+physicalNumber,game:g.id,deck:d.id,expansion:'base',type:'event',count:1,
  name:d.name+' № '+physicalNumber,physicalNumber}
})

// Resolve the recipe before shuffling. The catalogue and existing sessions stay untouched.
export function deckPlan(game,settings,defaults){
 const {players,expansions=[],setupOptions=[],mode='box',inputs={}}=settings
 const rules=setupRules(game,players,expansions,setupOptions)
 const profile=recipes({...game,deckRecipeIds:defaults?.decks.map(d=>d.id)},rules,settings)
 const stock=new Map((defaults?.cards||[]).map(c=>[c.id,c]))
 const rows=game.cards.filter(c=>{
  if(!c.count||!['base',...expansions].includes(c.expansion))return false
  if(mode==='demo')return c.sample===true
  if(mode!=='own'||c.sample)return false
  // Old unverified stock cards and unfilled catalogue numbers are never personal cards.
  const original=stock.get(c.id)
  return !original||c.photo||(c.effectText||'')!==(original.effectText||'')||original.sample&&!c.sample||
    c.name!==original.name||c.deckGroup||c.verified===true
 })
 const decks=profile.decks.map(def=>{
  const {source=def.id,accept=()=>true,...d}=def
  const cards=rows.filter(c=>c.deck===source&&accept(c)).map(c=>({...c,deck:d.id}))
  const total=d.pairs&&mode==='demo'?Math.min(7,count(cards)):count(cards)
  const expected=d.size
  const need=mode==='numbers'?expected:total
  const problem=mode==='box'?'':mode==='numbers'&&!expected?'Укажите размер стопки':
    !need?'Нет карт':mode==='own'&&expected&&expected!==total?'Проверьте состав':''
  return {d,cards,total:mode==='numbers'?expected||0:total,problem}
 })
 return {...profile,mode,rules,decks}
}

export function startDeckGame(game,settings,defaults,random){
 const plan=deckPlan(game,settings,defaults)
 const {mode,issue}=plan
 const guide=[...plan.guide]
 if(!Object.hasOwn(modes,mode))throw Error('Выберите источник карт')
 if(issue)throw Error(issue)
 const selected=plan.decks.filter(x=>!settings.active||settings.active.includes(x.d.id))
 if(!selected.length&&mode!=='box')throw Error('Выберите колоду или играйте с коробкой')
 const cards=[],decks=[]
 for(const row of selected){
  const {d,problem}=row
  if(problem)throw Error(d.name+' · '+problem+'. Снимите отметку для игры с этой стопкой на столе.')
  if(mode==='box')continue
  let pool=mode==='numbers'?numbered(game,d,d.size):row.cards
  if(d.pairs&&mode==='demo'){
   let remaining=7
   pool=pool.map(c=>{const count=Math.min(remaining,c.count);remaining-=count;return {...c,count}}).filter(c=>c.count)
  }else if(d.pairs){
   const bySlot=new Map(pool.map(c=>[Number(c.deckGroup||c.physicalNumber),c]))
   if(pool.length!==13||pool.some(c=>c.count!==1)||Array.from({length:13},(_,i)=>i+1).some(n=>!bySlot.has(n)))
    throw Error('Укажите для машин уникальные позиции от 1 до 13.')
   const upgraded=shuffle([1,2,3,4,5,6],random).slice(0,d.difficulty)
   pool=[1,2,3,4,5,6,7].map(n=>bySlot.get(upgraded.includes(n)?n+7:n))
  }
  if(d.ordered)pool.sort((a,b)=>(a.physicalNumber||0)-(b.physicalNumber||0))
  decks.push(d)
  cards.push(...pool)
 }
 // One non-drawable placeholder keeps the established undo and backup format for physical play.
 if(mode==='box'&&plan.decks.length)guide.unshift('На столе · '+plan.decks.map(({d})=>d.name+(d.size?' ('+(d.pairs?'7 из 13':d.size)+')':'')).join(', '))
 if(mode==='box')decks.push({id:'physical-table',manual:true,name:'Партия с коробкой',symbol:'layers',scenario:{when:'table',count:1}})
 const s=createSession({...game,decks,cards},{...settings,active:decks.map(d=>d.id),setupOptions:plan.rules.enabled},random)
 if(game.id==='outer-rim'&&s.players>1)s.limits.min=Math.max(2,s.limits.min)
 if(plan.fixedPlayers||game.id==='outer-rim'&&s.players===1)s.limits={min:s.players,max:s.players}
 return {...s,playMode:mode,guide,inputs:settings.inputs||{},availableDecks:plan.decks.map(x=>x.d.id)}
}

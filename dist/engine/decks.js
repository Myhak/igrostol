import {setupRules,limit} from './config.js'
// Pure session transitions. A physical copy has its own integer key.
// The last array element is the top of the stack.
const check = (ok, message) => { if (!ok) throw new Error(message) }
const uint32 = () => globalThis.crypto.getRandomValues(new Uint32Array(1))[0]
export function uniform(bound, random = uint32) {
  check(Number.isInteger(bound) && bound > 0 && bound <= 2 ** 32, 'Неверный диапазон')
  const limit = 2 ** 32 - (2 ** 32 % bound)
  let n
  do { n = random() } while (n >= limit)
  return n % bound
}
export function shuffle(items, random) {
  const result = [...items]
  for (let i = result.length - 1; i > 0; --i) {
    const j = uniform(i + 1, random)
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}
export const rollDice=(count,sides,random)=>Array.from({length:count},()=>uniform(sides,random)+1)
export function scale(card, players) {
  return card.scaling?.type === 'per-player' ? card.scaling.text.replaceAll('{N}', String(players)) : null
}
export function createSession(game, options = {}, random) {
  const {players = game.players.min, expansions = [], active = game.decks.map(d => d.id), ordered = false} = options
  check(game.modules.includes('decks'), 'В игре нет модуля колод')
  const rules=setupRules(game,players,expansions,options.setupOptions)
  check(Number.isInteger(players) && players >= game.players.min && players <= limit(game,expansions), 'Проверьте число игроков')
  const enabled = new Set(['base', ...expansions])
  const cards = [], copies = [], decks = []
  for (const def of rules.decks.filter(d => active.includes(d.id))) {
    check(!decks.some(d => d.id === def.id), 'Повтор колоды')
    const pile = []
    for (const card of game.cards.filter(c => c.game === game.id && c.deck === def.id && enabled.has(c.expansion))) {
      check(Number.isSafeInteger(card.count) && card.count >= 0, 'Некорректное число копий')
      check(!cards.some(c => c.id === card.id), 'Повтор карты')
      const index = cards.push(structuredClone(card)) - 1
      for (let i = 0; i < card.count; ++i) pile.push(copies.push(index) - 1)
    }
    decks.push({...structuredClone(def), pile:ordered ? pile.reverse() : shuffle(pile,random), discard:[], open:null, choice:null})
  }
  check(decks.length, 'Выберите хотя бы одну колоду')
  const session={version:1,game:game.id,limits:rules.limits,setupOptions:rules.enabled,availableDecks:rules.decks.map(d=>d.id),players,expansions:[...enabled],cards,copies,decks,selected:decks[0].id,history:[]}
  if(game.tableCounters?.length)session.counterValues=Object.fromEntries(game.tableCounters.map(def=>[
    def.id,def.setup?counterValue({counterValues:options.counterValues},def):def.start
  ]))
  if(game.dangerTrack)session.danger='blue'
  return session
}
export const cardFor = (s, key) => key == null ? null : s.cards[s.copies[key]]
export const current = s => s.decks.find(d => d.id === s.selected)
export function select(s, id) {
  check(s.decks.some(d => d.id === id), 'Нет такой колоды')
  const {roundSheet,...state}=s
  return {...state,selected:id}
}
export function setPlayers(s,n) {
  check(Number.isInteger(n) && n >= s.limits.min && n <= s.limits.max,'Проверьте число игроков')
  return {...s,players:n}
}
export const dangerLevels={blue:'Синий',yellow:'Жёлтый',orange:'Оранжевый',red:'Красный'}
export function counterValue(s,def){
  const value=s?.counterValues?.[def.id]
  return Number.isSafeInteger(value)&&value>=def.min&&value<=def.max?value:def.start
}
function tableChange(s,field,value,event){
  return {...s,[field]:value,history:[...s.history,{deck:s.selected,command:event.kind,beforeTable:{field,value:s[field]},events:[event]}]}
}
export function adjustCounter(s,def,direction){
  check(direction===1||direction===-1,'Неверное изменение счётчика')
  const old=counterValue(s,def)
  const value=Math.max(def.min,Math.min(def.max,old+direction*(def.step||1)))
  return value===old?s:tableChange(s,'counterValues',{...s.counterValues,[def.id]:value},{kind:'counter',label:def.name,value})
}
export function setDanger(s,level){
  check(Object.hasOwn(dangerLevels,level),'Неизвестный уровень опасности')
  return (s.danger||'blue')===level?s:tableChange(s,'danger',level,{kind:'danger',value:dangerLevels[level]})
}
// One press = one undo transaction. Sub-events remain visible in order.
// The pre-image only stores mutable fields of the affected deck, never card texts.
export function act(s, command, random) {
  const original = current(s)
  const {pile,discard,open,choice} = original
  const before = {pile,discard,open,choice}
  const deck = {...original,pile:[...pile],discard:[...discard]}
  const events = []
  function mix(recycle) {
    if (recycle) {
      check(!deck.pile.length && deck.discard.length, 'Сброс пока нельзя вернуть')
      deck.pile = deck.discard
      deck.discard = []
    }
    check(deck.pile.length, 'Нет карт для перемешивания')
    deck.pile = shuffle(deck.pile,random)
    events.push({kind:'shuffle',recycle})
  }
  function put() {
    check(deck.open != null,'Сначала откройте карту')
    events.push({kind:'discard',key:deck.open,choice:deck.choice,players:s.players})
    deck.discard.push(deck.open)
    deck.open = null
    deck.choice = null
  }
  function take() {
    check(deck.open == null,'Сначала сбросьте открытую карту')
    if (!deck.pile.length && deck.discard.length) mix(true)
    check(deck.pile.length,'В колоде и сбросе нет карт')
    deck.open = deck.pile.pop()
    events.push({kind:'draw',key:deck.open,players:s.players})
  }
  switch (command.type) {
    case 'draw': take(); break
    case 'discard': put(); break
    case 'next': put(); take(); break
    case 'shuffle': mix(!deck.pile.length); break
    case 'choose': {
      const i = command.index
      check(Number.isInteger(i) && !!cardFor(s,deck.open)?.choices?.[i], 'Нет такого варианта')
      check(i !== deck.choice, 'Вариант уже выбран')
      deck.choice = i
      events.push({kind:'choose',key:deck.open,choice:i})
      break
    }
    default: throw new Error('Неизвестное действие')
  }
  return {...s,decks:s.decks.map(d => d === original ? deck : d),
    history:[...s.history,{deck:deck.id,command:command.type,before,events}]}
}
export function undo(s) {
  const last = s.history.at(-1)
  if (!last) return s
  if(last.beforeTable){
    const {field,value}=last.beforeTable
    const restored={...s,selected:last.deck,history:s.history.slice(0,-1)}
    if(value==null)delete restored[field]
    else restored[field]=value
    return restored
  }
  if(last.beforeRound){
    const {decks,counterValues,roundSheet}=last.beforeRound
    const saved=new Map(decks.map(d=>[d.deck,d.before]))
    const restored={...s,selected:last.deck,history:s.history.slice(0,-1),
      decks:s.decks.map(d=>saved.has(d.id)?{...d,...saved.get(d.id)}:d)}
    if(counterValues==null)delete restored.counterValues
    else restored.counterValues=counterValues
    if(roundSheet==null)delete restored.roundSheet
    else restored.roundSheet=roundSheet
    return restored
  }
  if(last.beforeSheet){
    const {sheet,choice}=last.beforeSheet
    return {...s,selected:last.deck,roundSheet:sheet,history:s.history.slice(0,-1),
      decks:Object.hasOwn(last.beforeSheet,'choice')?s.decks.map(d=>d.id===last.deck?{...d,choice}:d):s.decks}
  }
  return {...s,selected:last.deck,history:s.history.slice(0,-1),
    decks:s.decks.map(d => d.id === last.deck ? {...d,...last.before} : d)}
}
// Project a visit per draw (a recycled copy may appear many times).
export function visits(s) {
  const list = [], active = new Map()
  for (const entry of s.history) for (const e of entry.events) {
    const deck=e.deck||entry.deck
    if (e.kind === 'draw') {
      const row = {deck,key:e.key,players:e.players,choice:null,discarded:false}
      list.push(row)
      active.set(deck,row)
    } else if (e.kind === 'choose') active.get(deck).choice = e.choice
    else if (e.kind === 'choose-round'&&list[e.visit])list[e.visit].choice=e.choice
    else if (e.kind === 'discard') Object.assign(active.get(deck),{discarded:true,players:e.players})
  }
  return list.reverse()
}
// The host signals a boundary. Each task is confirmed at the table, so a
// choice is never silently skipped when multiple cards are requested.
export function schedule(s, when) {
  return s.decks.flatMap(d => d.scenario?.when === when
    ? Array.from({length:d.scenario.count ?? 1},(_,i)=>({deck:d.id,ordinal:i+1})) : [])
}
export function roundOptions(s){
  const decks=s.decks.filter(d=>d.scenario?.when&&(d.pile.length||d.discard.length||d.open!=null))
  if(!decks.length||decks.length===1&&decks[0].scenario.count<2)return []
  const phases=new Map()
  for(const d of decks){
    const phase=d.scenario.when
    if(!phases.has(phase))phases.set(phase,{phase,label:d.timing||d.name,decks:[]})
    phases.get(phase).decks.push(d.name)
  }
  const available=[...phases.values()]
  const round=available.filter(p=>['westeros','round-start','round-end'].includes(p.phase))
  if(round.length)return round
  const multiple=available.filter(p=>p.decks.length>1)
  return multiple.length?multiple:available
}
export function nextRound(s,when,roundDef,random){
  check(roundOptions(s).some(p=>p.phase===when),'Нет активных колод для этого этапа')
  const before=new Map(),events=[],cards=[]
  let working=s
  let counterValues=s.counterValues
  if(roundDef){
    const value=counterValue(s,roundDef)
    check(value<roundDef.max,'Достигнут последний раунд')
    counterValues={...counterValues,[roundDef.id]:Math.min(roundDef.max,value+(roundDef.step||1))}
    events.push({kind:'counter',label:roundDef.name,value:counterValues[roundDef.id]})
  }
  for(const {deck} of schedule(s,when)){
    const selected=select(working,deck),d=current(selected)
    if(!d.pile.length&&!d.discard.length&&d.open==null)continue
    const next=act(selected,{type:d.open==null?'draw':'next'},random),entry=next.history.at(-1)
    if(!before.has(deck))before.set(deck,entry.before)
    events.push(...entry.events.map(e=>({...e,deck})))
    cards.push({deck,key:current(next).open})
    working={...next,history:s.history}
  }
  check(cards.length,'Для этого этапа нет карт')
  const beforeRound={decks:[...before].map(([deck,before])=>({deck,before})),counterValues:s.counterValues,roundSheet:s.roundSheet}
  return {...working,...(counterValues?{counterValues}:{}),selected:cards[0].deck,roundSheet:{cards,index:0},
    history:[...s.history,{deck:s.selected,command:'round',beforeRound,events}]}
}
export function turnRoundPage(s,direction){
  const sheet=s.roundSheet
  check(sheet&&[1,-1].includes(direction),'Неверная страница раунда')
  const index=Math.max(0,Math.min(sheet.cards.length-1,sheet.index+direction))
  return {...s,selected:sheet.cards[index].deck,roundSheet:{...sheet,index}}
}
export function chooseRoundCard(s,choice){
  const sheet=s.roundSheet,page=sheet?.cards[sheet.index],d=current(s)
  check(page&&Number.isInteger(choice)&&!!cardFor(s,page.key)?.choices?.[choice],'Нет такого варианта')
  const stillOpen=!sheet.cards.slice(sheet.index+1).some(c=>c.deck===d.id)&&d.open===page.key
  const previous=page.choice??(stillOpen?d.choice:null)
  if(previous===choice)return s
  const roundIndex=s.history.findLastIndex(entry=>entry.command==='round')
  check(roundIndex>=0,'Лист раунда не найден')
  const drawCount=s.history.slice(0,roundIndex).reduce((n,entry)=>n+entry.events.filter(e=>e.kind==='draw').length,0)
  const cards=sheet.cards.map((c,index)=>index===sheet.index?{...c,choice}:c)
  return {...s,roundSheet:{...sheet,cards},
    decks:stillOpen?s.decks.map(x=>x===d?{...x,choice}:x):s.decks,
    history:[...s.history,{deck:d.id,command:'choose-round',beforeSheet:{sheet,...(stillOpen?{choice:d.choice}:{})},
      events:[{kind:'choose-round',visit:drawCount+sheet.index,key:page.key,choice}]}]}
}
export function example(game) {
  const demo = game.example
  let s = createSession(game,{...demo,ordered:true})
  for (const command of demo.actions) s = act(select(s,command.deck),command)
  return s
}

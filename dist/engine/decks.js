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
  return {version:1,game:game.id,limits:rules.limits,setupOptions:rules.enabled,players,expansions:[...enabled],cards,copies,decks,selected:decks[0].id,history:[]}
}
export const cardFor = (s, key) => key == null ? null : s.cards[s.copies[key]]
export const current = s => s.decks.find(d => d.id === s.selected)
export function select(s, id) {
  check(s.decks.some(d => d.id === id), 'Нет такой колоды')
  return {...s,selected:id}
}
export function setPlayers(s,n) {
  check(Number.isInteger(n) && n >= s.limits.min && n <= s.limits.max,'Проверьте число игроков')
  return {...s,players:n}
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
  return {...s,selected:last.deck,history:s.history.slice(0,-1),
    decks:s.decks.map(d => d.id === last.deck ? {...d,...last.before} : d)}
}
// Project a visit per draw (a recycled copy may appear many times).
export function visits(s) {
  const list = [], active = new Map()
  for (const entry of s.history) for (const e of entry.events) {
    if (e.kind === 'draw') {
      const row = {deck:entry.deck,key:e.key,players:e.players,choice:null,discarded:false}
      list.push(row)
      active.set(entry.deck,row)
    } else if (e.kind === 'choose') active.get(entry.deck).choice = e.choice
    else if (e.kind === 'discard') Object.assign(active.get(entry.deck),{discarded:true,players:e.players})
  }
  return list.reverse()
}
// The host signals a boundary. Each task is confirmed at the table, so a
// choice is never silently skipped when multiple cards are requested.
export function schedule(s, when) {
  return s.decks.flatMap(d => d.scenario?.when === when
    ? Array.from({length:d.scenario.count ?? 1},(_,i)=>({deck:d.id,ordinal:i+1})) : [])
}
export function example(game) {
  const demo = game.example
  let s = createSession(game,{...demo,ordered:true})
  for (const command of demo.actions) s = act(select(s,command.deck),command)
  return s
}

import {btn,e,i,ib,photo,players} from './common.js'
import {copy as themeCopy,mark} from './design.js'

const layouts = ['field-report','wanted','chronicle','terminal','logbook']
export function deckLayout(game) {
 const layout = game?.visual?.deckLayout
 return layouts.includes(layout) ? layout : ''
}

export function deckLinks(session) {
 return session.decks.map(deck => `<button type="button" class="deck-table__deck" data-do="switch" data-k="${e(deck.id)}" aria-pressed="${deck.id===session.selected}">
  ${i(deck.symbol,24)}<span><strong>${e(deck.name)}</strong><small>Колода ${deck.pile.length} · Сброс ${deck.discard.length}</small></span>
 </button>`).join('')
}

function toolbar(game,state) {
 const ready = Boolean(state)
 const settings = ib(ready?'deckMenu':'setup','settings','Настройки партии')
 const shortcuts = ready
  ? ib('visits','history',themeCopy(game,'log','История партии'))+ib('pickDeck','layers',themeCopy(game,'decks','Колоды'))
  : ib('go','cards','Редактор карт','admin/'+game.id)
 return `<header class="deck-table__bar" aria-label="Управление партией">
  ${ib('go','back','Мои игры')}
  <div class="deck-table__game"><strong>${e(game.visual.tableTitle||game.name)}</strong></div>
  ${ready?btn('count',players(state.players),'','deck-table__players'):''}
  <div class="deck-table__tools">${shortcuts}${settings}</div>
 </header>`
}

function ledger(game,state,deck) {
 const label = 'Колоды'
 const list = state ? deckLinks(state) : game.decks.filter(d=>!d.requiresOption)
  .map(d=>`<li>${i(d.symbol,20)}${e(d.name)}</li>`).join('')
 return `<aside class="deck-table__ledger" aria-label="${e(label)}">
  <h2>${e(label)}</h2>
  ${deck?`<dl class="deck-table__counts"><div><dt>В колоде</dt><dd>${deck.pile.length}</dd></div><div><dt>В сбросе</dt><dd>${deck.discard.length}</dd></div></dl>`:''}
  ${state?`<div class="deck-table__links">${list}</div>`:`<ul class="deck-table__links">${list}</ul>`}
 </aside>`
}

function commands(game,state,card) {
 if(!state)return `<div class="deck-table__actions">${btn('setup','Настроить партию','','primary')}</div>`
 const label=card?themeCopy(game,'next','Сбросить и открыть следующую'):themeCopy(game,'draw','Открыть карту')
 return `<footer class="deck-table__actions">
  ${btn(card?'next':'draw',label,'','primary','',card?'title="Сбросить и открыть следующую"':'')}
  <div class="deck-table__secondary">
   ${btn('discard','Сброс','','secondary','',card?'title="Только сбросить"':'disabled title="Только сбросить"')}
   ${btn('undo','Отмена','','secondary','',state.history.length?'title="Отменить действие"':'disabled title="Отменить действие"')}
  </div>
 </footer>`
}

export function themedDeckTable(game,state,deck,card,draws,effect) {
 const layout = deckLayout(game)
 const artifact = game.visual.sheetLabel || game.visual.artifact
 const title = card?.name || deck?.name || themeCopy(game,'header',game.name)
 const scan = card ? photo(card.photo) : ''
 const type = card ? game.types[card.type] || card.type : ''
 const typed = layout==='terminal' || layout==='logbook'
 const stamp = game.visual.tableSeal || (typed && type) || deck?.name || ''
 const image = scan
  ? `<button type="button" class="deck-table__scan" data-do="zoom" data-k="${e(card.photo)}" aria-label="Увеличить фото карты"><img src="${e(scan)}" alt="Фото карты">${i('expand')}</button>`
  : !card ? mark(game,'deck-table__emblem') : ''
 return `<section class="deck-table" data-layout="${layout}">
  ${toolbar(game,state)}
  <div class="deck-table__layout">
   <article class="deck-table__sheet face" aria-label="Игровая карта">
    <div class="deck-table__inner">
     <header class="deck-table__sheet-header">
      ${layout!=='wanted'?'<span class="deck-table__artifact">'+e(artifact)+'</span>':''}
      ${stamp?`<span class="deck-table__stamp">${e(stamp)}</span>`:''}
     </header>
     <div class="deck-table__content" aria-live="polite">
      ${image}
      <h1>${e(title)}</h1>
      ${layout==='wanted'?'<div class="deck-table__flourish" aria-hidden="true"><span></span></div>':''}
      ${effect}
      ${!state?'<p class="deck-table__intro">Выберите игроков и колоды, чтобы начать партию.</p>':''}
      ${card?.sample?'<span class="deck-table__example">Карта-пример</span>':''}
     </div>
     ${deck?`<div class="deck-table__folio bg-card__footer"><span>${e(typed && deck.timing ? deck.name+' · '+deck.timing : deck.timing || deck.name)}</span>${card?`<span>${typed?'':e(type)+' · '}${e(themeCopy(game,'entry','Карта'))} ${String(draws).padStart(2,'0')}</span>`:''}</div>`:''}
     ${commands(game,state,card)}
    </div>
   </article>
   ${ledger(game,state,deck)}
  </div>
 </section>`
}

import {btn,e,i,ib,opt,photo,players,gameTools} from './common.js'
import {copy as themeCopy,mark,gameName} from './design.js'
import {counterValue,dangerLevels,roundOptions} from '../engine/decks.js'
import {deckFeatures,deckStatuses,deckCounterExtras} from './deck-actions.js'

const layouts = ['field-report','wanted','chronicle','terminal','logbook']
export function deckLayout(game) {
 const layout = game?.visual?.deckLayout
 return layouts.includes(layout) ? layout : ''
}
function deckAlert(session,game,deck){
 const def=game?.tableCounters?.find(c=>c.id===deck.trackerAlert)
 return def&&counterValue(session,def)===def.max?def:null
}

export function deckLinks(session,game) {
 return session.decks.map(deck => {
  const alert=deckAlert(session,game,deck)
  return `<button type="button" class="deck-table__deck" data-do="switch" data-k="${e(deck.id)}" aria-pressed="${deck.id===session.selected}" ${alert?'data-deck-alert':''}>
   ${i(deck.symbol,24)}<span><strong>${e(deck.name)}</strong><small>Колода ${deck.pile.length} · Сброс ${deck.discard.length}</small>${alert?'<span class="deck-table__alert">Максимальная угроза</span>':''}</span>
  </button>`
 }).join('')
}

function toolbar(game,state) {
 const ready = Boolean(state)
 const settings = btn(ready?'deckMenu':'setup',ready?'Партия':'Настройка','settings','deck-table__menu')
 const shortcuts = ready
  ? btn('visits','История','history')+btn('pickDeck','Колоды','layers')
  : btn('go','Карты','cards','','admin/'+game.id)
 const round=ready?roundButton(game,state):''
 const alert=ready&&state.decks.map(deck=>deckAlert(state,game,deck)).find(Boolean)
 return `<header class="deck-table__bar" aria-label="Управление партией">
  ${btn('go','Игры','back','deck-table__home')}
  <div class="deck-table__game"><strong>${e(gameName(game))}</strong></div>
  ${settings}
  ${ready?`<div class="deck-table__setup-info" ${game.dangerTrack?'data-danger-track':''}>${btn('count',players(state.players),'','deck-table__players')}${
   game.dangerTrack?`<label class="deck-table__danger"><span>Опасность</span><select name="deck-danger">${Object.entries(dangerLevels).map(([key,label])=>opt(key,label,key===state.danger||key==='blue'&&!state.danger)).join('')}</select></label>`:''}
   ${round}<span role="status" class="deck-table__notice" ${alert?'':'hidden'}>${alert?e(alert.name+' · '+alert.max):''}</span></div>`:''}
  <div class="deck-table__tools">${shortcuts}${gameTools(true)}</div>
 </header>`
}

function counterRows(game,state){
 const counters=game.tableCounters||[]
 if(!state||!counters.length)return ''
 return `<div class="deck-table__counters" aria-label="Счётчики партии">${counters.map(def=>{
  const value=counterValue(state,def)
  return `<div class="deck-table__counter" ${(def.warningHigh?value>=def.warning:value<=def.warning)?'data-low':''}>
   <span>${e(def.name)}</span>
   ${ib('tableCounter','minus','Уменьшить: '+def.name,def.id+':-1',value<=def.min?'disabled':'')}
   <output aria-label="${e(def.name)}">${value}</output>
   ${ib('tableCounter','plus','Увеличить: '+def.name,def.id+':1',value>=def.max?'disabled':'')}
  </div>${deckCounterExtras(game,def)}`
 }).join('')}</div>`
}

function ledger(game,state,deck) {
 const label = 'Колоды'
 const list = state ? deckLinks(state,game) : game.decks.filter(d=>!d.requiresOption&&!d.expansion)
  .map(d=>`<li>${i(d.symbol,20)}${e(d.name)}</li>`).join('')
 return `<aside class="deck-table__ledger" aria-label="${e(label)}">
  <h2>${e(label)}</h2>
  ${deck?`<dl class="deck-table__counts"><div><dt>В колоде</dt><dd>${deck.pile.length}</dd></div><div><dt>В сбросе</dt><dd>${deck.discard.length}</dd></div></dl>`:''}
  ${state?`<div class="deck-table__links">${list}</div>`:`<ul class="deck-table__links">${list}</ul>`}
  ${counterRows(game,state)}
 </aside>`
}
export function roundButton(game,state){
 const phases=roundOptions(state),round=game.tableCounters?.find(c=>c.id==='round')
 if(game.tableCounters?.some(c=>c.id==='spawn-zones')&&state.decks.some(d=>d.id==='spawn'))return btn('spawnRound','Новый раунд','draw','secondary round-start')
 const disabled=phases.length===1&&phases[0].phase==='westeros'&&round&&counterValue(state,round)>=round.max
 return phases.length?btn('newRound','Новый раунд','draw','secondary round-start','',disabled?'disabled':''):''
}
export function roundNavigation(state){
 const {cards,index,label}=state.roundSheet
 return `<footer class="deck-table__round" aria-label="${e(label||'Лист раунда')}">
  <div class="round-pages">
   ${ib('roundPage','back','Предыдущая карта раунда','-1',index===0?'disabled':'')}
   <output aria-live="polite">${e(cards[index].page||'Карта '+(index+1)+' из '+cards.length)}</output>
   ${ib('roundPage','right','Следующая карта раунда','1',index===cards.length-1?'disabled':'')}
  </div><div class="inline">${btn('endRoundSheet','К столу','','','','data-focus="primaryCard"')}${btn('undo','Отменить действие','undo','secondary')}</div></footer>`
}

function commands(game,state,card) {
 if(!state)return `<div class="deck-table__actions">${btn('setup','Настроить партию','','primary')}</div>`
 if(state.roundSheet)return roundNavigation(state)
 const label=card?themeCopy(game,'next','Сбросить и открыть следующую'):themeCopy(game,'draw','Открыть карту')
 return `<footer class="deck-table__actions">
  ${btn(card?'next':'draw',label,'','primary','','data-focus="primaryCard" '+(card?'title="Сбросить и открыть следующую"':''))}
  <div class="deck-table__secondary">
   ${btn('discard','Сброс','','secondary','',card?'title="Только сбросить"':'disabled title="Только сбросить"')}
   ${btn('undo','Отмена','','secondary','',state.history.length?'title="Отменить действие"':'disabled title="Отменить действие"')}
  </div>
 </footer>`
}

export function themedDeckTable(game,state,deck,card,draws,effect,recent='') {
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
  ${state?deckStatuses(game,state):''}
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
     ${state?deckFeatures(game,state):''}
     <div id="deck-feedback" data-live-slot></div>
    </div>
   </article>
   ${ledger(game,state,deck)}
  </div>
  ${state?`<section class="deck-table__recent panel"><div class="panel-head"><h2>Последние карты</h2>${btn('visits','Вся история','history')}</div>${recent||'<p class="muted">Здесь появятся сброшенные карты.</p>'}</section>`:''}
 </section>`
}

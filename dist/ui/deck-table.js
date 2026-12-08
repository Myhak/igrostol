import {btn,ctx,e,i,ib,modal,on,opt,photo,players,gameTools} from './common.js'
import {copy as themeCopy,mark,gameName} from './design.js'
import {counterValue,dangerLevels,roundOptions,phaseCounter,activeSpawn,tableCounter} from '../engine/decks.js'
import {tableCounters} from '../engine/counters.js'
import {widgetCounter} from '../engine/table-widgets.js'
import {deckFeatures,deckStatuses,deckCounterExtras} from './deck-actions.js'
import {counterControls,widgetCounters,widgetPanels} from './table-widgets.js'

const artifacts=['survival-map','forest-journal','broadsheet','stone-quest','quarantine']
const layouts = ['field-report','wanted','chronicle','terminal','logbook',...artifacts]
export function deckLayout(game) {
 const layout = game?.visual?.deckLayout
 return layouts.includes(layout) ? layout : ''
}
function deckAlert(session,game,deck){
 const def=game&&deck.trackerAlert?tableCounter(game,deck.trackerAlert):null
 return def&&counterValue(session,def)===def.max?def:null
}
const deckName=(game,deck)=>game?.visual?.deckLabels?.[deck.id]||deck.name
const deckIcon=(game,deck)=>game?.visual?.deckIcons?.[deck.id]||deck.symbol

export function deckLinks(session,game,layout='') {
 const compact=['quarantine','broadsheet','stone-quest','logbook'].includes(layout)
 return session.decks.map(deck => {
  const alert=deckAlert(session,game,deck)
  const name=`<strong>${e(deckName(game,deck))}</strong>`
  const stock=`В колоде ${deck.pile.length}, в сбросе ${deck.discard.length}`
  return `<button type="button" class="deck-table__deck" data-do="switch" data-k="${e(deck.id)}" aria-pressed="${deck.id===session.selected}" ${compact&&layout!=='quarantine'?`aria-description="${stock}${alert?'. Максимальная угроза':''}"`:''} ${alert?'data-deck-alert':''}>
   ${compact?`<span>${name}</span>${layout==='quarantine'?`<span class="register-stock" aria-label="${stock}">${deck.pile.length}</span>`:''}`:
    `${i(deckIcon(game,deck),24)}<span>${name}<small>Колода ${deck.pile.length} · Сброс ${deck.discard.length}</small>${alert?'<span class="deck-table__alert">Максимальная угроза</span>':''}</span>`}
  </button>`
 }).join('')
}

function registerCounter(game,state,def,day=false){
 const counter=widgetCounter(state,def,-1)
 const label=game.visual.counterLabels?.[def.id]||def.label
 const summary=day?`<span aria-live="polite">${e(label)} ${counter.value} / ${counter.max}</span>`:
  `<span>${e(label)}</span><output aria-live="polite" aria-label="${e(def.label)}">${counter.value}</output>`
 return `<details class="register-counter${day?' register-day':''}" data-counter="${e(def.id)}" ${counter.alert?'data-alert="true"':''}><summary>${summary}${i('down',17)}</summary>
  <div class="inline register-buttons">${counterControls(state,def,-1,counter,true)}</div></details>`
}

function yearLabel(game,state){
 const years=game.progression?.expansions||[]
 const selected=years.findLast(id=>state?.expansions?.includes(id))||years[0]
 return game.expansions.find(expansion=>expansion.id===selected)?.name||''
}
function artifactToolbar(game,state,year){
 const def=game.counters?.find(c=>c.id===game.visual.counterSpotlight)
 const counter=state?.widgets&&def?widgetCounter(state,def,-1):null
 const register=deckLayout(game)==='quarantine'
 const status=counter?(game.visual.counterLabels?.[def.id]||def.label)+' '+counter.value+
  (game.visual.counterSpotlightMax&&counter.max!=null?' / '+counter.max:''):state?players(state.players):''
 const settings=ib(state?'deckMenu':'setup','settings',state?'Параметры партии':'Настройка партии')
 const reference=game.turnReference?.length?ib('turnReference','book','Памятка по ходу'):''
 return `<header class="deck-table__bar artifact-bar" aria-label="Управление партией">
  ${ib('go','back','Мои игры','','data-home')}
  <div class="deck-table__game"><strong>${e(themeCopy(game,'toolbar',gameName(game)))}</strong></div>
  ${year?`<span class="artifact-year">${e(year)}</span>`:
   counter&&register?registerCounter(game,state,def,true):
   status?`<div class="artifact-players">${counter?'':i('users',22)}${e(status)}</div>`:''}
  <div class="artifact-tools">${year||deckLayout(game)==='stone-quest'?reference+settings:settings+reference}</div>
  <div class="artifact-utilities" aria-label="Утилиты стола">${gameTools()}</div>
 </header>`
}

function toolbar(game,state) {
 const ready = Boolean(state)
 const settings = btn(ready?'deckMenu':'setup','',ready?'more':'settings','deck-table__menu icon','',
  ready?'aria-label="Параметры партии" title="Параметры партии"':'aria-label="Настройка партии" title="Настройка партии"')
 const shortcuts = ready
  ? btn('visits','История','history')+btn('pickDeck','Колоды','layers')
  : btn('go','Карты','cards','','admin/'+game.id)
 const round=ready?roundButton(game,state):''
 const alert=ready&&state.decks.map(deck=>deckAlert(state,game,deck)).find(Boolean)
 return `<header class="deck-table__bar classic-bar" aria-label="Управление партией">
  ${btn('go','','back','deck-table__home icon','','aria-label="Мои игры" title="Мои игры"')}
  <div class="deck-table__game"><strong>${e(gameName(game))}</strong></div>
  ${settings}
  ${ready?`<div class="deck-table__setup-info" ${game.dangerTrack?'data-danger-track':''}>${btn('count',players(state.players),'','deck-table__players')}${
   game.dangerTrack?`<label class="deck-table__danger"><span>Опасность:</span><select name="deck-danger">${Object.entries(dangerLevels).map(([key,label])=>opt(key,label,key===state.danger||key==='blue'&&!state.danger)).join('')}</select></label>`:''}
   ${round}<span role="status" class="deck-table__notice" ${alert?'':'hidden'}>${alert?e(alert.name+' · '+alert.max):''}</span></div>`:''}
  <div class="deck-table__tools">${shortcuts}${gameTools(true)}</div>
 </header>`
}

function counterRows(game,state){
 const counters=tableCounters(game)
 if(!state||!counters.length)return ''
 const rows=counters.map(def=>{
  const {value,max,alert}=widgetCounter(state,def)
  return `<div class="deck-table__counter" ${alert?'data-low':''}>
   <span>${e(def.label)}</span>
   ${ib('tableCounter','minus','Уменьшить: '+def.label,def.id+':-1',value<=def.min?'disabled':'')}
   <output aria-label="${e(def.label)}">${value}</output>
   ${ib('tableCounter','plus','Увеличить: '+def.label,def.id+':1',value>=(max??Number.MAX_SAFE_INTEGER)?'disabled':'')}
  </div>${deckCounterExtras(game,def)}`
 })
 if(deckLayout(game)==='logbook'){
  const resources=[],other=[]
  counters.forEach((def,index)=>(def.group==='resources'?resources:other).push(rows[index]))
  return `<div class="deck-table__resources" role="group" aria-label="Ресурсы корабля">${resources.join('')}</div>
   ${other.length?`<details class="deck-table__navigation"><summary>Путь и состояние корабля</summary><div class="deck-table__counters">${other.join('')}</div></details>`:''}`
 }
 return `<div class="deck-table__counters" aria-label="Счётчики партии">${rows.join('')}</div>`
}

function ledger(game,state,deck) {
 const label = 'Колоды'
 const logbook=deckLayout(game)==='logbook'
 const list = state ? deckLinks(state,game,logbook?'logbook':'') : game.decks.filter(d=>!d.requiresOption&&!d.expansion)
  .map(d=>`<li>${i(d.symbol,20)}${e(d.name)}</li>`).join('')
 return `<aside class="deck-table__ledger" aria-label="${e(label)}">
  <h2>${e(label)}</h2>
  ${logbook?counterRows(game,state):''}
  ${deck?`<dl class="deck-table__counts"><div><dt>В колоде</dt><dd>${deck.pile.length}</dd></div><div><dt>В сбросе</dt><dd>${deck.discard.length}</dd></div></dl>`:''}
  ${state?`<div class="deck-table__links">${list}</div>`:`<ul class="deck-table__links">${list}</ul>`}
  ${logbook?'':counterRows(game,state)}
 </aside>`
}
function artifactLedger(game,state,deck){
 const label=themeCopy(game,'decks','Колоды'),forest=Boolean(game.visual.factionIcons)
 const layout=deckLayout(game),register=layout==='quarantine',illustrated=layout==='broadsheet'||layout==='stone-quest'
 const list=state?deckLinks(state,game,layout):game.decks.filter(d=>!d.requiresOption&&!d.expansion)
  .map(d=>`<li>${i(deckIcon(game,d),20)}${e(deckName(game,d))}</li>`).join('')
 const factions=Object.entries(game.visual.factionIcons||{})
 const roles=game.visual.rosterIcons?game.roster.filter(row=>Object.hasOwn(game.visual.rosterIcons,row.id)):[]
 const counters=register&&state?.widgets?game.counters.filter(def=>def.id!==game.visual.counterSpotlight)
  .map(def=>registerCounter(game,state,def)).join(''):widgetCounters(game,state,'ledger',game.visual)
 const commands=state?roundButton(game,state)+deckFeatures(game,state):''
 const stock=deck&&!register?`<p class="artifact-stock">В колоде <b>${deck.pile.length}</b> <span aria-hidden="true">·</span> В сбросе <b>${deck.discard.length}</b></p>`:''
 return `<aside class="deck-table__ledger artifact-ledger" aria-label="${e(label)}">
  <h2>${forest?i('settings',23):''}${e(label)}</h2>
  ${counters}
  ${roles.length?`<div class="field-factions field-roster" aria-label="Роли города">${roles.map(row=>btn('fieldCharacter',row.name,game.visual.rosterIcons[row.id],'',row.id)).join('')}</div>`:''}
  ${illustrated?'':stock}
  ${!forest||state?.decks.length>1?(state?`<div class="deck-table__links">${list}</div>`:`<ul class="deck-table__links">${list}</ul>`):''}
  ${illustrated?stock:''}
  ${factions.length?`<h3>Фракции</h3><div class="field-factions">${factions.map(([name,icon])=>btn('fieldFaction',name,icon,'',name)).join('')}</div>`:''}
  ${(register||illustrated)&&commands?`<details class="${register?'register':'artifact'}-commands"><summary>Действия партии${i('down',17)}</summary><div class="stack">${commands}</div></details>`:commands}
 </aside>`
}
on({fieldCharacter:id=>{
 const game=ctx.game,row=game.roster.find(member=>member.id===id)
 if(!row)return
 const seats=ctx.db.sessions[game.id]?.widgets?.seats||[]
 const assigned=seats.flatMap((seat,index)=>seat.actor===id?[seat.name||'Игрок '+(index+1)]:[])
 modal(row.name,`<p>${assigned.length?e(assigned.join(', ')):'Роль назначается в настройке партии или в списке участников.'}</p>`+
  (row.note?`<p>${e(row.note)}</p>`:''))
},fieldFaction:name=>{
 const game=ctx.game,seats=ctx.db.sessions[game.id]?.widgets?.seats||[]
 const members=game.roster.filter(row=>row.faction===name)
 const rows=members.map(row=>{
  const assigned=seats.filter(seat=>seat.actor===row.id).map(seat=>seat.name).filter(Boolean)
  return `<li>${e(row.name)}${assigned.length?` · ${e(assigned.join(', '))}`:''}</li>`
 }).join('')
 if(rows)modal('Фракция · '+name,`<ul>${rows}</ul>`)
}})
export function roundButton(game,state){
 const phases=roundOptions(state),round=phases.length===1&&phaseCounter(game,phases[0].phase)
 if(activeSpawn(game,state))return btn('spawnRound','Новый раунд','draw','secondary round-start')
 const disabled=round&&counterValue(state,round)>=round.max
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
 const artifactLayout=artifacts.includes(layout)
 const newspaper=layout==='broadsheet',engraving=newspaper||layout==='stone-quest'
 const year=newspaper?yearLabel(game,state):''
 const name=deck?deckName(game,deck):''
 const artifact = (newspaper&&name) || game.visual.sheetLabel || game.visual.artifact
 const title = card?.name || (!newspaper&&name) || themeCopy(game,'header',game.name)
 const scan = card ? photo(card.photo) : ''
 const type = card ? game.types[card.type] || card.type : ''
 const typed = layout==='terminal' || layout==='logbook'
 const stamp = year || game.visual.deckStamps?.[deck?.id] || game.visual.tableSeal || (typed && type) || deck?.name || ''
 const image = scan
  ? `<button type="button" class="deck-table__scan" data-do="zoom" data-k="${e(card.photo)}" aria-label="Увеличить фото карты"><img src="${e(scan)}" alt="Фото карты">${i('expand')}</button>`
  : engraving?`<div class="deck-table__engraving" aria-hidden="true"></div>`:
   !card||layout==='forest-journal'?mark(game,'deck-table__emblem'):''
 const imageFirst=newspaper||!artifactLayout||Boolean(scan)
 return `<section class="deck-table${artifactLayout?' artifact-table':''}" data-layout="${layout}">
  ${artifactLayout?artifactToolbar(game,state,year):toolbar(game,state)}
  ${state?deckStatuses(game,state):''}
  <div class="deck-table__layout">
   <article class="deck-table__sheet face" aria-label="Игровая карта" ${engraving&&deck?`data-sheet-deck="${e(deck.id)}"`:''}>
    <div class="deck-table__inner">
     <header class="deck-table__sheet-header">
      ${layout!=='wanted'?'<span class="deck-table__artifact">'+e(artifact)+'</span>':''}
      ${stamp?`<span class="deck-table__stamp"${year?' aria-hidden="true"':''}>${year?`<span>Год</span><b>${e(year.split(' ').at(-1))}</b>`:e(stamp)}</span>`:''}
     </header>
     <div class="deck-table__content" aria-live="polite" ${scan?'data-scan':''}>
      ${imageFirst?image:''}
      <h1>${e(title)}</h1>
      ${!imageFirst?image:''}
      ${layout==='wanted'?'<div class="deck-table__flourish" aria-hidden="true"><span></span></div>':''}
      ${effect}
      ${!state?'<p class="deck-table__intro">Выберите игроков и колоды, чтобы начать партию.</p>':''}
      ${artifactLayout&&state&&!card?'<p class="deck-table__intro">Откройте карту выбранной колоды.</p>':''}
      ${card?.sample?'<span class="deck-table__example">Карта-пример</span>':''}
     </div>
     ${deck?`<div class="deck-table__folio bg-card__footer"><span>${e(typed && deck.timing ? deck.name+' · '+deck.timing : deck.timing || deck.name)}</span>${card?`<span>${typed?'':e(type)+' · '}${e(themeCopy(game,'entry','Карта'))} ${String(draws).padStart(2,'0')}</span>`:''}</div>`:''}
     ${commands(game,state,card)}
     ${state&&!artifactLayout?deckFeatures(game,state):''}
     <div id="deck-feedback" data-live-slot></div>
    </div>
   </article>
   ${artifactLayout?artifactLedger(game,state,deck):ledger(game,state,deck)}
  </div>
  ${state?`<section class="deck-table__recent panel"><div class="panel-head"><h2>${e(artifactLayout?themeCopy(game,'log','Последние карты'):'Последние карты')}</h2>${btn('visits','Вся история','history')}</div>${recent||'<p class="muted">Здесь появятся сброшенные карты.</p>'}</section>`:''}
  ${artifactLayout&&state?`<div class="artifact-participants">${widgetPanels(game,state)}</div>`:''}
 </section>`
}

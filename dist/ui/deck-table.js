import {offeredDecks} from '../engine/deck-recipes.js'
import {modes} from '../engine/deck-plan.js'
import {btn,ctx,e,i,ib,modal,on,opt,photo,players} from './common.js'
import {copy as themeCopy,mark} from './design.js'
import {cardFor,current,counterValue,dangerLevels,tableCounter} from '../engine/decks.js'
import {tableCounters} from '../engine/counters.js'
import {widgetCounter} from '../engine/table-widgets.js'
import {deckActionsButton,deckFeatures,deckStatuses,deckCounterExtras,deckSession} from './deck-actions.js'
import {counterControls,widgetCounters,widgetPanels} from './table-widgets.js'
import {playableDecks} from '../engine/config.js'

const artifacts=['survival-map','forest-journal','broadsheet','stone-quest','quarantine']
const layouts = ['field-report','wanted','chronicle','terminal','logbook',...artifacts]
export function deckLayout(game) {
 const layout = game?.visual?.deckLayout
 return layouts.includes(layout) ? layout : ''
}
export const isArtifactDeckLayout=layout=>artifacts.includes(layout)
function deckAlert(session,game,deck){
 const def=game&&deck.trackerAlert?tableCounter(game,deck.trackerAlert):null
 return def&&counterValue(session,def)===def.max?def:null
}
const deckName=(game,deck)=>game?.visual?.deckLabels?.[deck.id]||deck.name
const deckIcon=(game,deck)=>game?.visual?.deckIcons?.[deck.id]||
 (deckLayout(game)==='field-report'&&deck.id==='abominations'?'sword':deck.symbol)

function deckMark(game,deck,size){
 if(deckLayout(game)==='chronicle'){
  const n=({w0:1,w1:2,w2:3,w3:4,wildlings:5,tides:6,objectives:3,'iron-bank':4})[deck.id]
  if(Number.isInteger(n))return `<img class="royal-letter" src="./assets/pilot/letter-${n}.svg" alt="">`
 }
 return i(deckIcon(game,deck),size)
}

export function deckLinks(session,game,layout='',decks=session.decks) {
 const compact=['quarantine','broadsheet','stone-quest','logbook'].includes(layout)
 return playableDecks(game,decks).map(deck => {
  const alert=deckAlert(session,game,deck)
  const name=`<strong>${e(deckName(game,deck))}</strong>`
  if(deck.manual)return '<p class="physical-label">Карты на столе</p>'
  const stock=`В колоде ${deck.pile.length}, в сбросе ${deck.discard.length}`
  return `<button type="button" class="deck-table__deck" data-do="switch" data-k="${e(deck.id)}" aria-pressed="${deck.id===session.selected}" ${compact&&layout!=='quarantine'?`aria-description="${stock}${alert?'. Максимальная угроза':''}"`:''} ${alert?'data-deck-alert':''}>
   ${compact?`<span>${name}</span>${layout==='quarantine'?`<span class="register-stock" aria-label="${stock}">${deck.pile.length}</span>`:''}`:
    `${deckMark(game,deck,24)}<span>${name}<small>Колода ${deck.pile.length} · Сброс ${deck.discard.length}</small>${alert?'<span class="deck-table__alert">Максимальная угроза</span>':''}</span>`}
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
function artifactStatus(game,state){
 const year=deckLayout(game)==='broadsheet'?yearLabel(game,state):''
 const def=game.counters?.find(c=>c.id===game.visual.counterSpotlight)
 const counter=state?.widgets&&def?widgetCounter(state,def,-1):null
 if(deckLayout(game)==='quarantine')return counter?registerCounter(game,state,def,true):''
 const status=counter?(game.visual.counterLabels?.[def.id]||def.label)+' '+counter.value+
  (game.visual.counterSpotlightMax&&counter.max!=null?' / '+counter.max:''):state?players(state.players):''
 if(year)return `<span class="artifact-year">${e(year)}</span>`
 return status?`<div class="artifact-players">${counter?'':i('users',22)}${e(status)}</div>`:''
}

function deckHeaderStatus(game,state) {
 if(isArtifactDeckLayout(deckLayout(game)))return artifactStatus(game,state)
 if(!state)return ''
 const alert=state.decks.map(deck=>deckAlert(state,game,deck)).find(Boolean)
 return `<div class="deck-table__setup-info" ${game.dangerTrack?'data-danger-track':''}>${btn('count',players(state.players),'','deck-table__players')}${
   game.dangerTrack?`<label class="deck-table__danger"><span>Опасность:</span><select name="deck-danger">${Object.entries(dangerLevels).map(([key,label])=>opt(key,label,key===state.danger||key==='blue'&&!state.danger)).join('')}</select></label>`:''}
   <span role="status" class="deck-table__notice" ${alert?'':'hidden'}>${alert?e(alert.label+' · '+alert.max):''}</span></div>`
}

export function deckNavigation(game) {
 const layout=deckLayout(game),saved=ctx.db.sessions[game.id],state=deckSession(game)
 const reference=game.turnReference?.length?
  btn('turnReference','Памятка','book','','','aria-label="Памятка по ходу"'):''
 const decks=state?btn('pickDeck',state.playMode==='box'?'Подготовка':'Колоды','layers'):''
 const history=label=>btn('visits',label,'history','','','aria-label="История партии"')
 const editor=label=>btn('openGameCards',label,'cards','',game.id)
 return {
  status:layout?deckHeaderStatus(game,state):'',
  actions:layout?(isArtifactDeckLayout(layout)?reference:'')+(state?history('История')+decks:editor('Карты')):'',
  party:(saved?history('История партии'):'')+decks+(state&&state.playMode!=='box'&&!current(state).ordered&&(!current(state).finite||current(state).pile.length)?btn('mix','Перемешать колоду','shuffle'):''),
  reference,
  manage:editor(saved?'Редактор карт':'Карты')+(!layout&&!saved?btn('go','Настроить игру','settings','','admin/'+game.id):''),
  lifecycle:saved?btn('setup','Новая партия','plus')+btn('endDeck','Завершить партию','trophy'):
   btn('setup','Настроить партию','layers'),
  hint:state?'Отменить действие можно жестом вправо по карте или сочетанием Ctrl + Z (⌘ + Z).':''
 }
}

function counterRows(game,state){
 const counters=tableCounters(game)
 if(!state||!counters.length)return ''
 const rows=counters.map(def=>{
  const {value,max,alert}=widgetCounter(state,def)
  return `<div class="deck-table__counter" ${deckLayout(game)==='logbook'?`style="--reading:${Math.round(value/max*100)}%"`:''} ${alert?'data-low':''}>
   <span>${e(def.label)}</span>
   ${ib('tableCounter','minus','Уменьшить: '+def.label,def.id+':-1',value<=def.min?'disabled':'')}
   <output aria-label="${e(def.label)}">${value}</output>
   ${ib('tableCounter','plus','Увеличить: '+def.label,def.id+':1',value>=(max??Number.MAX_SAFE_INTEGER)?'disabled':'')}
  </div>${deckCounterExtras(game,def)}${def.id==='wildling-threat'&&game.id==='thrones'?
    `<div class="ice-wall" aria-hidden="true">${Array.from({length:6},(_,n)=>`<i ${n*2<value?'data-ice':''}></i>`).join('')}</div>`:''}`
 })
 if(deckLayout(game)==='logbook'){
  const resources=[],other=[]
  counters.forEach((def,index)=>(def.group==='resources'?resources:other).push(rows[index]))
  return `<div class="deck-table__counter-grid" role="group" aria-label="Ресурсы корабля">${resources.join('')}</div>
   ${other.length?`<section class="deck-table__ship-status" aria-labelledby="ship-status-heading">
    <h3 id="ship-status-heading">Путь и состояние корабля</h3>
    <div class="deck-table__counter-grid">${other.join('')}</div>
   </section>`:''}`
 }
 return `<div class="deck-table__counters" aria-label="Счётчики партии">${rows.join('')}</div>`
}

function ledgerDecks(game,state){
 const hidden=new Set(game.decks.filter(d=>d.hideFromLedger).map(d=>d.id))
 return playableDecks(game,state?.decks??offeredDecks(game,game.decks.filter(d=>!d.requiresOption&&!d.expansion))).filter(d=>!hidden.has(d.id))
}
function ledger(game,state,deck) {
 const label = 'Колоды'
 const logbook=deckLayout(game)==='logbook',visible=ledgerDecks(game,state)
 const list = state ? deckLinks(state,game,logbook?'logbook':'',visible) : visible
  .map(d=>`<li>${deckMark(game,d,20)}${e(d.name)}</li>`).join('')
 return `<aside class="deck-table__ledger" aria-label="${e(label)}">
  <h2>${e(label)}</h2>
  ${logbook?counterRows(game,state):''}
  ${deck&&!deck.manual?`<dl class="deck-table__counts"><div><dt>В колоде</dt><dd>${deck.pile.length}</dd></div><div><dt>В сбросе</dt><dd>${deck.discard.length}</dd></div></dl>`:''}
  ${state?`<div class="deck-table__links">${list}</div>`:`<ul class="deck-table__links">${list}</ul>`}
  ${logbook?'':counterRows(game,state)}
  ${state?deckActionsButton(state):''}
 </aside>`
}
function artifactLedger(game,state,deck){
 const label=themeCopy(game,'decks','Колоды'),forest=Boolean(game.visual.factionIcons)
 const layout=deckLayout(game),register=layout==='quarantine',illustrated=layout==='broadsheet'||layout==='stone-quest'
 const visible=ledgerDecks(game,state)
 const list=state?deckLinks(state,game,layout,visible):visible
  .map(d=>`<li>${i(deckIcon(game,d),20)}${e(deckName(game,d))}</li>`).join('')
 const factions=Object.entries(game.visual.factionIcons||{})
 const roles=game.visual.rosterIcons?game.roster.filter(row=>Object.hasOwn(game.visual.rosterIcons,row.id)):[]
 const counters=register&&state?.widgets?(game.counters??[]).filter(def=>def.id!==game.visual.counterSpotlight)
  .map(def=>registerCounter(game,state,def)).join(''):widgetCounters(game,state,'ledger',game.visual)
 const commands=state?deckFeatures(game,state):''
 const stock=deck&&!deck.manual&&!register?`<p class="artifact-stock">В колоде <b>${deck.pile.length}</b> <span aria-hidden="true">·</span> В сбросе <b>${deck.discard.length}</b></p>`:''
 return `<aside class="deck-table__ledger artifact-ledger" aria-label="${e(label)}">
  <h2>${forest?i('settings',23):''}${e(label)}</h2>
  ${counters}
  ${roles.length?`<div class="field-factions field-roster" aria-label="Роли города">${roles.map(row=>btn('fieldCharacter',row.name,game.visual.rosterIcons[row.id],'',row.id)).join('')}</div>`:''}
  ${illustrated?'':stock}
  ${!forest||state?.decks.length>1?(state?`<div class="deck-table__links">${list}</div>`:`<ul class="deck-table__links">${list}</ul>`):''}
  ${illustrated?stock:''}
  ${factions.length?`<h3>Фракции</h3><div class="field-factions">${factions.map(([name,icon])=>btn('fieldFaction',name,icon,'',name)).join('')}</div>`:''}
  ${(register||illustrated)&&commands?`<details class="${register?'register':'artifact'}-commands"><summary>Действия партии${i('down',17)}</summary><div class="stack">${commands}</div></details>`:commands}
  ${state?deckActionsButton(state):''}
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
 const d=current(state)
 if(d.manual)return state.history.length?'<div class="deck-table__actions">'+btn('undo','Отменить действие','undo')+'</div>':''
 const held=d.returnTo==='hold',bottom=d.returnTo==='bottom'
 const empty=d.privatePick?d.pile.length<d.scenario.pick.draw:!d.pile.length&&(d.finite||!d.discard.length&&(!card||held))
 const full=d.holdLimit&&(d.exiled?.length||0)+Number(Boolean(card))>=d.holdLimit
 const disabled=empty||full||d.privatePick&&card
 const done=held?'Оставить на столе':bottom?'Под низ колоды':'Сброс'
 const action=d.privatePick?'pickCards':card?'next':'draw'
 const label=full?'Сначала завершите миссию':empty?'Колода закончилась':d.privatePick?'Выбор капитана':card&&held?'Оставить и открыть следующую':card&&bottom?'Под низ и открыть следующую':card?themeCopy(game,'next','Сбросить и открыть следующую'):themeCopy(game,'draw','Открыть карту')
 return `<footer class="deck-table__actions">
  ${btn(action,label,'','primary','','data-focus="primaryCard" '+(disabled?'disabled':''))}
  <div class="deck-table__secondary">
   ${btn('discard',done,'','secondary','',(card?'':'disabled ')+(held||bottom?'':'title="Только сбросить"'))}
   ${btn('undo','Отмена','','secondary','',state.history.length?'title="Отменить действие"':'disabled title="Отменить действие"')}
  </div>
 </footer>`
}

const details={
 'field-report':'<i class="rime"></i><i class="snow-dust"></i>',
 wanted:'<i class="torn-copy"></i><i class="sand"></i><i class="tumbleweed"></i>',
 logbook:'<i class="swell"></i><i class="compass"></i>',
 'survival-map':'<i class="sand"></i><i class="folds"></i><i class="pack"></i>',
 'forest-journal':'<i class="fern"></i><i class="machine-wheel"></i>',
 broadsheet:'<i class="ember"></i><i class="quill"></i>',
 quarantine:'<i class="motes"></i><i class="anatomy"></i><svg class="pulse-trace" viewBox="0 0 360 44" fill="none" stroke="currentColor" stroke-width="2"><path pathLength="1" stroke-dasharray="1" d="M0 26h76l10-6 7 6h11l5 8 7-32 6 39 5-15h14l8-5 9 5h72l10-6 7 6h11l5 8 7-32 6 39 5-15h14l8-5 9 5h48"/></svg>'
}

function activeCards(state,d){
 if(d.returnTo!=='hold'||!d.exiled?.length)return ''
 const permanent=d.privatePick
 return `<section class="held-cards"><h3>На столе · ${d.exiled.length}</h3>${d.exiled.map(key=>{
  const c=cardFor(state,key)
  return `<div><strong>${e(c.name)}</strong>${permanent?'':btn('returnExile',d.id==='missions'?'Завершить':'Починить','','',d.id+':'+key+':discard')}</div>`
 }).join('')}</section>`
}

export function themedDeckTable(game,state,deck,card,draws,effect,recent='') {
 const layout = deckLayout(game)
 const artifactLayout=isArtifactDeckLayout(layout)
 const newspaper=layout==='broadsheet',engraving=newspaper||layout==='stone-quest'
 const year=newspaper?yearLabel(game,state):''
 const name=deck?deckName(game,deck):''
 const artifact = (newspaper&&name) || game.visual.sheetLabel || game.visual.artifact
 const title = card?.name || (!newspaper&&name) || themeCopy(game,'header',game.name)
 const scan = card ? photo(card.photo) : ''
 const type = card ? game.types[card.type] || card.type : ''
 const typed = layout==='terminal' || layout==='logbook'
 const stamp = year || game.visual.deckStamps?.[deck?.id] || game.visual.tableSeal || (typed && type) || deck?.name || ''
 const ornament=layout==='terminal'?'<span class="sweep"></span>':
  layout==='chronicle'?'<span class="crack"><i></i><i></i></span>':details[layout]||''
 const image = scan
  ? `<button type="button" class="deck-table__scan" data-do="zoom" data-k="${e(card.photo)}" aria-label="Увеличить фото карты"><img src="${e(scan)}" alt="Фото карты">${i('expand')}</button>`
  : layout==='field-report'?`<div class="winter-print${card?' winter-print--strip':''}" aria-hidden="true">${ornament}</div>`:
   layout==='stone-quest'||(newspaper&&card)?`<div class="deck-table__engraving" aria-hidden="true">${ornament}</div>`:
   `<div class="deck-print${card?' deck-print--strip':''}" aria-hidden="true">${ornament}</div>`
 const imageFirst=layout!=='stone-quest'||Boolean(scan)
 const status=deckHeaderStatus(game,state)
 return `<section class="deck-table${artifactLayout?' artifact-table':''}" data-layout="${layout}">
  ${status?`<div class="mobile-game-state deck-mobile-state">${status}</div>`:''}
  ${state?deckStatuses(game,state):''}
  <div class="deck-table__layout">
   <article class="deck-table__sheet face" aria-label="Игровая карта" ${engraving&&deck?`data-sheet-deck="${e(deck.id)}"`:''}>
    <div class="deck-table__inner">
     ${layout==='terminal'?'<div class="flight-lights" aria-hidden="true"><i></i><i></i><i></i></div>':''}
     <header class="deck-table__sheet-header">
      ${layout!=='wanted'?'<span class="deck-table__artifact">'+(!artifactLayout?mark(game,'deck-table__emblem'):'')+e(artifact)+'</span>':''}
      ${stamp?`<span class="deck-table__stamp"${year?' aria-hidden="true"':''}>${year?`<span>Год</span><b>${e(year.split(' ').at(-1))}</b>`:e(stamp)}</span>`:''}
     </header>
     <div class="deck-table__content" ${newspaper&&card?.effectText?.length>165?'data-columns':''} aria-live="polite" ${scan?'data-scan':''}>
      ${layout==='wanted'&&!card?mark(game,'deck-table__emblem'):''}
      ${imageFirst?image:''}
      <h1>${e(title)}</h1>
      ${!imageFirst?image:''}
      ${layout==='wanted'?'<div class="deck-table__flourish" aria-hidden="true"><span></span></div>':''}
      ${effect}
      ${!state?'<p class="deck-table__intro">Выберите игроков и колоды, чтобы начать партию.</p>':''}
      ${state?.playMode?`<p class="play-mode">${e(modes[state.playMode])}</p>
      ${deck.manual?'<div class="recipe-notes">'+state.guide.map(line=>'<p>'+e(line)+'</p>').join('')+'</div>':
        '<details class="recipe-notes"><summary>Подготовка и правила</summary>'+state.guide.map(line=>'<p>'+e(line)+'</p>').join('')+'</details>'}
      ${activeCards(state,deck)}`:''}
      ${artifactLayout&&state&&!card&&!deck.manual?'<p class="deck-table__intro">Откройте карту выбранной колоды.</p>':''}
      ${card?.sample?'<span class="deck-table__example">Карта-пример</span>':''}
     </div>
     ${deck&&!deck.manual?`<div class="deck-table__folio bg-card__footer"><span>${e(typed && deck.timing ? deck.name+' · '+deck.timing : deck.timing || deck.name)}</span>${card?`<span>${typed?'':e(type)+' · '}${e(themeCopy(game,'entry','Карта'))} ${String(draws).padStart(2,'0')}</span>`:''}</div>`:''}
     ${commands(game,state,card)}
     ${state&&!artifactLayout?deckFeatures(game,state):''}
     <div id="deck-feedback" data-live-slot></div>
    </div>
   </article>
   ${artifactLayout?artifactLedger(game,state,deck):ledger(game,state,deck)}
  </div>
  ${state&&!deck.manual?`<section class="deck-table__recent panel"><div class="panel-head"><h2>${e(artifactLayout?themeCopy(game,'log','Последние карты'):'Последние карты')}</h2>${btn('visits','Вся история','history')}</div>${recent||'<p class="muted">Здесь появятся сброшенные карты.</p>'}</section>`:''}
  ${artifactLayout&&state?`<div class="artifact-participants">${widgetPanels(game,state)}</div>`:''}
 </section>`
}

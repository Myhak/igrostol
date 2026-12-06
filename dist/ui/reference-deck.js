import {btn,e,i,ib,photo,players} from './common.js'
import {copy as themeCopy} from './design.js'

// Coordinates refer to the supplied reference images. Only the material and
// illustration regions are shown. Text and controls stay in the document.
const materials = {
 'field-report': {
  image:'wintergrad', bounds:[286,210,1274,1082], inset:[59,63,52,51],
  plate:[589,91,318,47]
 },
 wanted: {
  image:'wanted', bounds:[471,186,1067,1076], inset:[62,48,33,67],
  plate:[284,23,722,78], portrait:[639,391,260,302],
  flourish:[555,350,425,35], planks:[0,136,446,1011]
 },
 chronicle: {
  image:'citadel', bounds:[300,94,1474,1082], inset:[48,43,34,30],
  plate:[70,785,164,258], sketch:[1043,711,308,194]
 }
}

export function referenceLayout(game) {
 const key=game?.visual?.reference
 return Object.hasOwn(materials,key)?key:''
}

function fragment(material,cls,rect) {
 return `<svg class="${cls}" viewBox="${rect.join(' ')}" preserveAspectRatio="none" aria-hidden="true" focusable="false"><image href="./assets/references/${material.image}.webp" width="1536" height="1147"/></svg>`
}

function paperEdges(material) {
 const [left,top,right,bottom]=material.bounds
 const [t,r,b,l]=material.inset
 const xs=[left,left+l,right-r,right],ys=[top,top+t,bottom-b,bottom]
 let edges=''
 for(let row=0;row<3;row++){
  for(let col=0;col<3;col++){
   if(row===1&&col===1)continue
   const rect=[xs[col],ys[row],xs[col+1]-xs[col],ys[row+1]-ys[row]]
   edges+=fragment(material,`ref-edge edge-${row}-${col}`,rect)
  }
 }
 return `<div class="ref-edges" aria-hidden="true">${edges}</div>`
}

function number(value) {
 return String(value).padStart(2,'0')
}

function counter(label,value) {
 return `<span class="ref-counter"><span>${label}</span><b>${e(value)}</b></span>`
}

function deckButton(deck,selected) {
 return `<button type="button" class="ref-deck-link" data-do="switch" data-k="${e(deck.id)}" aria-pressed="${deck.id===selected}">
  ${i(deck.symbol,24)}<span>${e(deck.name)}<small>Колода ${deck.pile.length} · Сброс ${deck.discard.length}</small></span>
 </button>`
}

export function referenceDecks(session) {
 return session.decks.map(deck=>deckButton(deck,session.selected)).join('')
}

export function referenceTable(game,state,deck,card,draws,effect) {
 const layout=referenceLayout(game),material=materials[layout]
 const playing=Boolean(state)
 const label=themeCopy(game,card?'next':'draw','Открыть карту')
 const title=game.visual.sheetTitle || themeCopy(game,'header',game.name)
 const scan=card?photo(card.photo):''
 const folio=deck?`<span class="ref-folio">${e(deck.name)}</span>`:''
 const stamp=themeCopy(game,'stamp','')
 const flourish=layout==='wanted'?fragment(material,'ref-flourish',material.flourish):''
 const portrait=layout==='wanted'&&!scan?fragment(material,'ref-portrait',material.portrait):''
 const sketch=layout==='chronicle'&&!scan?fragment(material,'ref-sketch',material.sketch):''
 const deckControls=playing
  ? ib('visits','history',themeCopy(game,'log','История партии'))+ib('referenceDecks','layers',themeCopy(game,'decks','Колоды'))
  : ib('go','cards','Редактор карт','admin/'+game.id)
 const settings=ib(playing?'deckMenu':'setup','settings','Настройки партии')
 const heading=`<h1>${e(title)}</h1>${stamp&&layout==='field-report'?`<span class="ref-stamp">${e(stamp)}</span>`:''}`
 const info=card
  ? `<section class="ref-card-copy" data-card-type="${e(card.type)}"><h2>${e(card.name)}</h2>${effect}${card.sample?'<span class="ref-example">Карта-пример</span>':''}</section>`
  : `<p class="ref-intro">${e(playing?deck.name:game.visual.sheetIntro||game.name)}</p>`
 const primary=btn(card?'next':playing?'draw':'setup',label,'','primary ref-action','',
  card?'title="Сбросить и открыть следующую"':playing?'':'title="Настроить новую партию"')
 const plate=fragment(material,'ref-plate',material.plate)
 const toolbar=`<header class="ref-toolbar" aria-label="Управление партией">${plate}
  ${ib('go',layout==='wanted'?'close':'grid','Мои игры')}
  <div class="ref-toolbar-name"><b>${e(game.name)}</b><small>${e(playing?deck.name:'Настройка партии')}</small></div>
  <div class="ref-counts">${playing?counter('В колоде',deck.pile.length)+counter('Сброс',deck.discard.length)+btn('count',players(state.players),'users','ref-player-count'):''}</div>
  <div class="ref-toolset">${deckControls}${settings}</div>
 </header>`
 const rail=layout==='chronicle'? `<aside class="ref-chapters" aria-label="Колоды Вестероса">${plate}<h2>Свитки</h2><div class="ref-chapter-list">${playing?referenceDecks(state):game.decks.filter(d=>!d.requiresOption).map(d=>`<span class="ref-deck-label">${i(d.symbol,24)}${e(d.name)}</span>`).join('')}</div></aside>`:''
 const wood=layout==='wanted'? `<div class="ref-planks" aria-hidden="true">${Array.from({length:4},()=>fragment(material,'ref-plank',material.planks)).join('')}</div>`:''
 const below=playing?`<footer class="ref-secondary">
  ${btn('discard','Только сбросить','discard','secondary','',card?'':'disabled')}
  ${btn('undo','Отменить','undo','secondary','',state.history.length?'':'disabled')}
 </footer>`:''
 return `<section class="ref-table" data-layout="${layout}">${wood}${toolbar}
  <div class="ref-workspace">${rail}
   <div class="ref-page-area">
    <article class="ref-sheet face${scan?' ref-has-scan':''}" aria-live="polite">
     ${paperEdges(material)}
     <div class="ref-sheet-body">${folio}${heading}${flourish}
      ${scan?`<button type="button" class="ref-scan" data-do="zoom" data-k="${e(card.photo)}" aria-label="Увеличить фото карты"><img src="${e(scan)}" alt="Фото карты">${i('expand')}</button>`:portrait}
      ${portrait&&stamp?`<p class="ref-wanted-subtitle">${e(stamp)}</p>`:''}
      ${info}
      ${card||playing?`<footer class="ref-card-footer bg-card__footer">${playing?e(deck.timing || deck.name):''}${card?` · ${e(themeCopy(game,'entry','Карта'))} ${number(draws)}`:''}</footer>`:''}
      ${layout==='wanted'?flourish:''}${sketch}
      <div class="ref-call">${primary}</div>
     </div>
    </article>
    ${below}
   </div>
  </div>
 </section>`
}

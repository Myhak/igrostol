import {modules} from '../engine/config.js'
import {scenarioName} from '../engine/dungeon-campaign.js'
import {hasTableWidgets} from '../engine/widget-config.js'
import {gameName,mark,themedTokens,themeId,visualStyle} from './design.js'
import {btn,ctx,e,i,modeLabel,moduleIcon,on,src,table} from './common.js'
import {deckSession} from './deck-actions.js'
import {dungeonActiveQuests} from './dungeon-campaign.js'

let filter='all',query=''
const words=text=>text.normalize('NFKC').toLocaleLowerCase('ru').replaceAll('ё','е').match(/[\p{L}\p{N}]+/gu)||[]

function resumeEntries(g){
 if(g.resultMode==='dungeon-campaign')return dungeonActiveQuests(g).map(({id,dungeonQuest})=>({
  action:'resumeDungeonQuest',key:id,icon:'book',
  detail:(()=>{const book=g.expansions.find(book=>book.id===dungeonQuest.book);return book.originalName?book.name+' · '+book.originalName+' · '+scenarioName(dungeonQuest.number,dungeonQuest.title):book.name+' · '+scenarioName(dungeonQuest.number,dungeonQuest.title)})()
 }))
 const rows=[],game='game/'+g.id
 const book=ctx.db.drafts[g.id+'-legend']
 if(g.resultMode==='legend-journal'&&book&&(book.started||book.stage!=='setup'))
  rows.push({action:'go',key:game,icon:'book',detail:book.stage==='end'?'Эпилог':'Летопись героя'})
 if(g.modules.includes('decks')&&deckSession(g))
  rows.push({action:'go',key:g.modules.length===1?game:'decks/'+g.id,icon:'layers',detail:'Колоды'})
 if(ctx.db.trackers[g.id]&&(g.modules.includes('score-tracker')||!g.modules.includes('decks')&&hasTableWidgets(g)))
  rows.push({action:'go',key:g.modules.length===1||!g.modules.includes('decks')?game:'score-tracker/'+g.id,
   icon:'trophy',detail:'Игровой стол'})
 return rows
}

// visualStyle only returns known local illustration names.
const plate=style=>`<img class="edition-art" src="./assets/plates/${style}.svg" alt="" decoding="async">`

function resumeButton(g,{action,key,icon,detail}){
 const style=visualStyle(g)
 return `<li><button type="button" class="catalog-resume-link" data-do="${action}" data-k="${e(key)}"
  aria-label="${e('Продолжить: '+gameName(g)+', '+detail)}">${style?plate(style):i(icon,18)}
  <span><strong>${e(gameName(g))}</strong><small>${e(detail)}</small></span>${i('back',16)}</button></li>`
}

function cover(g,active){
 const max=Math.max(g.players.max,...g.expansions.map(x=>x.max||0))
 const style=visualStyle(g)
 const tokens=style?Object.entries(themedTokens(g)).map(([key,value])=>'--'+key+':'+value).join(';'):''
 const modes=g.modules.map(mode=>`<span>${i(moduleIcon[mode],16)}${e(modeLabel[mode])}</span>`).join('')
 return `<button class="cover ${style?'book-cover':''}" data-theme="${themeId(g)}" type="button" style="${e(tokens)}" data-do="go" data-k="game/${g.id}">
 ${style?`<span class="cover-art">${plate(style)}<span class="cover-seal">${mark(g,'cover-mark')}</span></span>`:`<img src="${src(g.cover)}" alt="">`}
 ${active?'<span class="ongoing">В игре</span>':''}
 <span class="caption">${style?`<span class="artifact-label">${e(g.visual.artifact)}</span>`:''}
 <strong>${e(gameName(g))}</strong><span class="meta"><span>${i('users',16)}${g.players.min===max?max:g.players.min+'–'+max}</span>${modes}</span>
 </span></button>`
}

export function catalog(){
 const terms=words(query)
 const games=ctx.games.map(game=>({game,entries:resumeEntries(game)}))
 const active=games.flatMap(({game,entries})=>entries.map(entry=>resumeButton(game,entry)))
 const shown=games.filter(({game})=>{
  if(filter!=='all'&&!game.modules.includes(filter))return false
  const title=words(gameName(game)+' '+game.name).join(' ')
  return terms.every(term=>title.includes(term))
 })
 const empty=query.trim()?'Проверьте название или выберите «Все».':'В этой категории пока нет игр.'
 return `<div class="catalog">
  <h1 id="catalog-title">Мои игры <span class="game-count" role="status"><span>Найдено игр: </span>${shown.length}</span></h1>
  <section class="catalog-resume" aria-labelledby="catalog-resume-title" ${active.length?'':'hidden'}>
   <h2 id="catalog-resume-title">Продолжить партию</h2><ul>${active.join('')}</ul>
  </section>
  <div class="catalog-controls">
   <div class="catalog-search" role="search" aria-label="Поиск по каталогу">${i('search',18)}
    <input id="catalog-search" type="search" aria-label="Поиск по названию игры" placeholder="Найти игру"
     autocomplete="off" value="${e(query)}" aria-controls="catalog-results">
    ${btn('clearCatalogSearch','','close','catalog-clear','',`aria-label="Очистить поиск" ${query?'':'hidden'}`)}
   </div>
   <div class="filters" role="group" aria-label="Инструменты игры">${Object.entries({all:'Все',...modules})
    .map(([k,v])=>btn('filter',v,moduleIcon[k]||'grid','',k,`aria-pressed="${filter===k}"`)).join('')}</div>
  </div>
  <section id="catalog-results" class="covers" aria-labelledby="catalog-title">${shown.length?
   shown.map(({game,entries})=>cover(game,entries.length)).join(''):
   `<p class="catalog-empty">${query.trim()?'<strong>Игры не найдены.</strong> ':''}${empty}</p>`}</section>
 </div>`
}

function updateSearch(event){
 if(event.target.id!=='catalog-search'||event.isComposing||query===event.target.value)return
 query=event.target.value
 ctx.render()
}
table.addEventListener('input',updateSearch)
table.addEventListener('compositionend',updateSearch)
on({
 filter:key=>{filter=key;ctx.render()},
 clearCatalogSearch:()=>{
  const input=table.querySelector('#catalog-search')
  input.value=query=''
  input.focus({preventScroll:true})
  ctx.render()
 }
})

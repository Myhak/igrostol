import {themedTokens,visualStyle,themeId,mark,matchLayout,trackerLayout,gameName} from './ui/design.js'
import {migrateCounters,upgradeCatalog} from './data/upgrades.js'
import {storage} from './storage/index.js'
import {modules,parse} from './engine/config.js'
import {ctx,$,table,close,refresh,on,btn,ib,e,i,src,moduleIcon,modeLabel,heading,banner,notify,guard,clearStaleNotice,confirmLeave,hasEdits,filterOptions,syncClocks,connectRevisionSync,gameBar,gameLinks,gameTools,modal,siteMenuButton} from './ui/common.js'
import {deckLayout,isArtifactDeckLayout,deckHeaderActions,deckHeaderStatus} from './ui/deck-table.js'
import {deckScreen} from './ui/deck.js'
import {deckSession} from './ui/deck-actions.js'
import {journal,matchForm,matchHeaderDate,updateMatch} from './ui/journal.js'
import {tracker} from './ui/tracker.js'
import {admin,dataPage} from './ui/admin.js'
import {hasTableWidgets,usesRoleJournal} from './engine/widget-config.js'
import {widgetTable,widgetHeaderActions,widgetHeaderStatus} from './ui/table-widgets.js'
import {dungeonCampaign,dungeonExploration} from './ui/dungeon-campaign.js'
import {animateEntrance} from './ui/motion.js'

let filter='all'
const titles={home:'Игры',journal:'Журнал',stats:'Статистика',admin:'Управление',data:'Данные'}
const icons={home:'grid',journal:'book',stats:'chart'}
const gameRoutes=['game',...Object.keys(modules),'journal','stats']
const onDeckTable=g=>g.resultMode!=='dungeon-campaign'&&g.modules.includes('decks')&&(ctx.page==='decks'||ctx.page==='game'&&g.modules.length===1)
function headerControls(g){
 if(onDeckTable(g)){
  const state=deckSession(g)
  return deckLayout(g)?{status:deckHeaderStatus(g,state),actions:deckHeaderActions(g,state)}:{}
 }
 if(!hasTableWidgets(g)||g.modules.includes('decks'))return {date:matchHeaderDate(g)}
 const state=ctx.db.trackers[g.id],report=ctx.page==='journal'||ctx.page==='stats'
 return {status:widgetHeaderStatus(g,state,report),actions:widgetHeaderActions(g,state,report)}
}
function bar(){
 const section=['journal','stats','admin','data'].includes(ctx.page)?ctx.page:'home'
 const target=$('.bar'),g=gameRoutes.includes(ctx.page)?ctx.game:null
 const deck=deckLayout(g),artifact=isArtifactDeckLayout(deck)
 const record=matchLayout(g)||trackerLayout(g)
 const recordBar=record==='marble-auction'?'marble':record
 target.className='wrap bar'+(g?' game-navigation':'')+
  (deck?' deck-table__bar '+(artifact?'artifact-bar':'classic-bar'):record?' game-bar '+recordBar+'-bar':'')
 if(target.parentElement){
  target.parentElement.className=artifact?'artifact-table':''
  if(deck)target.parentElement.setAttribute('data-layout',deck)
  else target.parentElement.removeAttribute('data-layout')
 }
 patchMarkup(target,g?gameBar(g,headerControls(g)):`<button class="brand" data-do="go"><svg width="32" height="32" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="3" y="3" width="26" height="26" rx="5"/><path d="M10 10h1m10 0h1m-6 6h1m-7 6h1m10 0h1" stroke-width="3" stroke-linecap="round"/></svg>Игростол</button>
 <nav aria-label="Разделы">${Object.keys(icons).map(k=>btn('go',titles[k],icons[k],'',k==='home'?'':k,section===k?'aria-current="page"':'')).join('')}</nav>
 <div class="tools">${document.fullscreenEnabled?ib('full',document.fullscreenElement?'shrink':'expand','Полный экран'):''}
 <button class="manage" data-do="go" data-k="admin" aria-label="Управление" ${section==='admin'||section==='data'?'aria-current="page"':''}>${i('settings',21)}<span>Управление</span></button></div>`)
 $('#warning').textContent=ctx.memory?'Хранилище недоступно. Изменения сохраняются только до закрытия страницы.':ctx.errors.length?'Ошибок в конфигурациях · '+ctx.errors.length+'. Подробности в разделе «Управление».':''
}
on({gameSettings:()=>{
 const g=ctx.game,playingDecks=onDeckTable(g)
 if(playingDecks&&ctx.db.sessions[g.id])return ctx.actions.deckMenu()
 const battle=g.id!=='munchkin'&&g.modules.includes('score-tracker')&&!g.roleDeal&&ctx.db.trackers[g.id]?.battles&&ctx.actions.pickFighter
 const actions=headerControls(g).actions||''
 const settings=playingDecks&&deckLayout(g)?'':btn('go','Настроить игру','settings','','admin/'+g.id)
 modal('Параметры игры',gameLinks(g)+(playingDecks?btn('setup','Настроить партию','layers'):'')+actions+
  (battle?btn('pickFighter','Бой','star'):'')+settings+
  siteMenuButton()+gameTools(true)+(document.fullscreenEnabled?btn('full','Полный экран','expand'):''),null,{returnTo:true})
}})
function home(){
 const shown=ctx.games.filter(g=>filter==='all'||g.modules.includes(filter))
 return `<div class="heading library-title"><h1>Мои игры <span class="game-count">${shown.length}</span></h1><div class="filters" aria-label="Режим игры">${Object.entries({all:'Все',...modules}).map(([k,v])=>btn('filter',v,moduleIcon[k]||'grid','',k,'aria-pressed="'+(filter===k)+'"')).join('')}</div></div>
 <section class="covers" aria-label="Мои игры">${shown.map(g=>{
 const active=g.resultMode==='dungeon-campaign'?ctx.db.matches.some(m=>m.game===g.id&&m.dungeonQuest?.status==='active'):
  ctx.db.sessions[g.id]||ctx.db.trackers[g.id]
 const max=Math.max(g.players.max,...g.expansions.map(x=>x.max||0))
 const style=visualStyle(g)
 const tokens=style?Object.entries(themedTokens(g)).map(([key,value])=>'--'+key+':'+value).join(';'):''
 return `<button class="cover ${style?'book-cover':''}" data-theme="${themeId(g)}" style="${e(tokens)}" data-do="go" data-k="game/${g.id}">
 ${style?`<span class="cover-emblem">${mark(g,'cover-mark')}</span>`:`<img src="${src(g.cover)}" alt="">`}
 ${active?'<span class="ongoing">В игре</span>':''}
 <span class="caption">${style?`<span class="artifact-label">${e(g.visual.artifact)}</span>`:''}<strong>${e(gameName(g))}</strong><span class="meta">${i('users',17)}${g.players.min===max?max:g.players.min+'–'+max}<em></em>${g.modules.map(m=>i(moduleIcon[m],17)+' '+modeLabel[m]).join(' · ')}</span></span></button>`
 }).join('')||'<p>В этой категории пока нет игр.</p>'}</section>`
}
function choose(g){
 if(g.resultMode==='dungeon-campaign')return dungeonCampaign(g)
 if(!g.modules.includes('decks')&&hasTableWidgets(g))return widgetTable(g)
 if(g.modules.length===1)return modulePage(g.modules[0],g)
 return heading(g,g.edition)+`<section class="panel stack narrow">${banner(g)}${g.modules.map(m=>btn('go',modeLabel[m],moduleIcon[m],'',m+'/'+g.id)).join('')}</section>`
}
function modulePage(m,g){
 if(!g.modules.includes(m))return choose(g)
 if(g.resultMode==='dungeon-campaign')return m==='decks'?dungeonExploration(g):dungeonCampaign(g)
 if(m==='decks')return deckScreen(g)
 if(hasTableWidgets(g))return widgetTable(g)
 if(m==='match-log')return matchForm(g)
 if(m==='score-tracker')return tracker(g)
 return '<p>Добавьте модуль в конфигурацию игры.</p>'
}
function sameElement(a,b){
 return a.nodeType===b.nodeType&&a.nodeName===b.nodeName&&
  (a.nodeType!==1||['id','data-do','data-k','name'].every(key=>a.getAttribute(key)===b.getAttribute(key)))
}
function patchChildren(parent,template){
 const previous=[...parent.childNodes],next=[...template.childNodes]
 for(const [index,desired] of next.entries()){
  const existing=previous[index]
  if(!existing){parent.append(desired.cloneNode(true));continue}
  if(existing.isEqualNode(desired))continue
  if(!sameElement(existing,desired)){existing.replaceWith(desired.cloneNode(true));continue}
  if(desired.nodeType!==1){existing.nodeValue=desired.nodeValue;continue}
  for(const {name} of [...existing.attributes]){
   if(!desired.hasAttribute(name)&&!(name==='open'&&existing.tagName==='DETAILS'))existing.removeAttribute(name)
  }
  for(const {name,value} of desired.attributes){
   if(existing.getAttribute(name)!==value&&!(name==='open'&&existing.tagName==='DETAILS'))existing.setAttribute(name,value)
  }
  if(!existing.hasAttribute('data-live-slot'))patchChildren(existing,desired)
  if(desired.tagName==='SELECT'||((desired.matches('input[data-widget-field],input[data-widget-score],.game-navigation-date')||
   existing.matches('#dungeon-campaign :is(input,textarea)'))&&existing!==document.activeElement)){
   existing.value=desired.value
  }
  if(desired.matches('input[data-widget-mark]'))existing.checked=desired.checked
 }
 for(const excess of previous.slice(next.length))excess.remove()
}
function patchMarkup(target,markup){
 const template=document.createElement?.('template')
 if(!template?.content){target.innerHTML=markup;return}
 template.innerHTML=markup
 patchChildren(target,template.content)
}
let renderedRoute
function render(){
 const [page,id]=location.hash.slice(1).split('/')
 ctx.page=page||'home';ctx.id=id||''
 const g=ctx.game, gameScreen=g&&['game',...Object.keys(modules)].includes(page)
 const mode=page==='score-tracker'&&(usesRoleJournal(g)||g?.resultMode==='heroes-journal')?'match-log':
  page==='game'&&(g?.modules.length===1||hasTableWidgets(g))?g.modules[0]:page
 const recordTable=mode==='score-tracker'?trackerLayout(g):mode==='match-log'?matchLayout(g):
  ['journal','stats'].includes(mode)?matchLayout(g)||trackerLayout(g):''
 const themed=g&&gameRoutes.includes(page)
 const style=themed?visualStyle(g):''
 const deckTable=gameScreen&&(page==='decks'||page==='game'&&g.modules.length===1&&g.modules[0]==='decks')?deckLayout(g):''
 const root=document.documentElement
 root.removeAttribute('style')
 const tokens=themed?themedTokens(g):{}
 for(const [key,value] of Object.entries(tokens))root.style.setProperty('--'+key,value)
 document.body.className=style?'bg-app themed diegetic':themed?'bg-app themed':'bg-app neutral'
 if(themed)document.body.setAttribute('data-game-navigation','')
 else document.body.removeAttribute('data-game-navigation')
 if(deckTable)document.body.setAttribute('data-deck-table',deckTable)
 else document.body.removeAttribute('data-deck-table')
 if(recordTable)document.body.setAttribute('data-record-table',recordTable)
 else document.body.removeAttribute('data-record-table')
 if(style)document.body.setAttribute('data-theme',themeId(g))
 else document.body.removeAttribute('data-theme')
 if(tokens['action-fill'])document.body.setAttribute('data-accessible-accent','true')
 else document.body.removeAttribute('data-accessible-accent')
 document.title=(gameScreen?gameName(g):titles[ctx.page]||'Игры')+' · Игростол'
 bar()
 const body=page==='admin'?admin():page==='data'?dataPage():page==='journal'||page==='stats'?journal(page):
  gameScreen?page==='game'?choose(g):modulePage(page,g):home()
 if(renderedRoute===location.hash)patchMarkup(table,body)
 else {
  table.innerHTML=body
  if(renderedRoute!==undefined)animateEntrance(table.querySelector?.('h1'),'heading')
 }
 renderedRoute=location.hash
 updateMatch()
 table.querySelectorAll?.('.find-extra').forEach(filterOptions)
 syncClocks()
}
ctx.render=render
on({filter:k=>{filter=k;render()}})
window.addEventListener('hashchange',guard(()=>{
 if(hasEdits()){
  const destination=location.hash
  window.history.replaceState(null,'',renderedRoute||location.pathname+location.search)
  return confirmLeave(()=>{location.hash=destination})
 }
 close();clearStaleNotice();render();window.scrollTo(0,0)
}))
document.addEventListener('fullscreenchange',bar)
async function boot(){
 const get=async url=>{const r=await fetch(url);if(!r.ok)throw Error('Не удалось загрузить '+url);return r.text()}
 const files=JSON.parse(await get('./data/index.json'))
 const defaults=[]
 for(const file of files)try{
  const r=parse(await get('./data/'+file+'.json'))
  if(r.errors.length)throw Error(r.errors.join(' '))
  defaults.push(r.value)
 }catch(err){ctx.loadErrors.push(file+' · '+err.message)}
 let record
 try{ctx.store=await storage();record=await ctx.store.load('table-v3')}catch{ctx.memory=true}
 ctx.db=record?.state||{version:3,games:[],sessions:{},trackers:{},matches:[],profiles:[],photos:{},drafts:{}}
 ctx.revision=record?.revision||0
 ctx.defaults=defaults.filter(g=>g?.id)
 let upgraded=upgradeCatalog(ctx.db,ctx.defaults)
 refresh()
 if(!record&&!ctx.memory){
  for(const g of ctx.games){
   const old=await ctx.store.load(g.id)
   if(old?.state?.version===1&&g.resultMode!=='dungeon-campaign')ctx.db.sessions[g.id]=old.state
  }
  if(migrateCounters(ctx.db))upgraded=true
 }
 if(upgraded&&!ctx.memory){
  try{ctx.revision=await ctx.store.save('table-v3',ctx.db,ctx.revision)}
  catch(err){notify('Не удалось сохранить обновление. '+err.message,true,err.code==='revision-conflict')}
 }
 connectRevisionSync()
 render()
 if('serviceWorker' in navigator){
  navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>notify('Офлайн-режим недоступен в этом браузере'))
 }
}
boot().catch(err=>{table.textContent='Не удалось открыть стол. '+err.message})

import {upgradeCatalog} from './data/upgrades.js'
import {storage} from './storage/index.js'
import {modules,parse} from './engine/config.js'
import {ctx,$,table,close,refresh,go,on,btn,ib,e,i,src,moduleIcon,modeLabel,heading,banner,notify,guard} from './ui/common.js'
import {deckScreen,setupDeck} from './ui/deck.js'
import {journal,matchForm,updateMatch} from './ui/journal.js'
import {tracker} from './ui/tracker.js'
import {admin} from './ui/admin.js'

let filter='all'
const titles={home:'Игры',journal:'История',stats:'Статистика',admin:'Управление'}
const icons={home:'grid',journal:'book',stats:'chart'}
function bar(){
 const section=['journal','stats','admin'].includes(ctx.page)?ctx.page:'home'
 $('.bar').innerHTML=`<button class="brand" data-do="go"><img src="./assets/dice.svg" width="38" height="38" alt="">Игростол</button>
 <nav aria-label="Разделы">${Object.keys(icons).map(k=>btn('go',titles[k],icons[k],'',k==='home'?'':k,section===k?'aria-current="page"':'')).join('')}</nav>
 <div class="tools">${document.fullscreenEnabled?ib('full',document.fullscreenElement?'shrink':'expand','Полный экран'):''}
 <button class="manage" data-do="go" data-k="admin" aria-label="Управление" ${section==='admin'?'aria-current="page"':''}>${i('settings',21)}<span>Управление</span></button></div>`
 $('#warning').textContent=ctx.memory?'Хранилище недоступно. Изменения сохраняются только до закрытия страницы.':ctx.errors.length?'Ошибок в конфигурациях · '+ctx.errors.length+'. Подробности в разделе «Управление».':''
}
function home(){
 const shown=ctx.games.filter(g=>filter==='all'||g.modules.includes(filter))
 return `<div class="heading library-title"><h1>Мои игры</h1><div class="filters" aria-label="Режим игры">${Object.entries({all:'Все',...modules}).map(([k,v])=>btn('filter',v,moduleIcon[k]||'grid','',k,'aria-pressed="'+(filter===k)+'"')).join('')}</div></div>
 <section class="covers" aria-label="Мои игры">${shown.map(g=>{
 const active=ctx.db.sessions[g.id]||ctx.db.trackers[g.id],max=Math.max(g.players.max,...g.expansions.map(x=>x.max||0))
 return `<button class="cover" data-do="go" data-k="game/${g.id}"><img src="${src(g.cover)}" alt="">${active?'<span class="ongoing">В игре</span>':''}
 <span class="caption"><strong>${e(g.name)}</strong><span class="meta">${i('users',17)}${g.players.min===max?max:g.players.min+'–'+max}<em></em>${g.modules.map(m=>i(moduleIcon[m],17)+' '+modeLabel[m]).join(' · ')}</span></span></button>`
 }).join('')||'<p>В этой категории пока нет игр.</p>'}</section>`
}
function choose(g){
 if(g.modules.length===1)return modulePage(g.modules[0],g)
 return heading(g,g.edition)+`<section class="panel stack narrow">${banner(g)}${g.modules.map(m=>btn('go',modeLabel[m],moduleIcon[m],'',m+'/'+g.id)).join('')}</section>`
}
function modulePage(m,g){
 if(!g.modules.includes(m))return choose(g)
 if(m==='decks')return ctx.db.sessions[g.id]?deckScreen(g):setupDeck(g)
 if(m==='match-log')return matchForm(g)
 if(m==='score-tracker')return tracker(g)
 return '<p>Добавьте модуль в конфигурацию игры.</p>'
}
function render(){
 const [page,id]=location.hash.slice(1).split('/')
 ctx.page=page||'home';ctx.id=id||''
 const g=ctx.game, themed=g&&['game',...Object.keys(modules)].includes(page)
 const root=document.documentElement
 root.removeAttribute('style')
 if(themed){
  for(const [key,value] of Object.entries(g.theme))root.style.setProperty('--'+key,value)
  if(g.theme.motif){
   const svg='<svg xmlns="http://www.w3.org/2000/svg" width="174" height="158" viewBox="0 0 174 158"><path transform="translate(17 24) scale(.6)" d="'+g.theme.motif+'" fill="none" stroke="'+(g.theme.accent||'#888')+'" stroke-width="2" opacity=".12"/></svg>'
   root.style.setProperty('--motif','url("data:image/svg+xml,'+encodeURIComponent(svg)+'")')
  }
 }
 document.body.className=themed?'themed':'neutral'
 document.title=(themed?g.name:titles[ctx.page]||'Игры')+' · Игростол'
 bar()
 if(page==='admin')table.innerHTML=admin()
 else if(page==='journal'||page==='stats')table.innerHTML=journal(page)
 else if(themed)table.innerHTML=page==='game'?choose(g):modulePage(page,g)
 else table.innerHTML=home()
 updateMatch()
}
ctx.render=render
on({filter:k=>{filter=k;render()}})
window.addEventListener('hashchange',guard(()=>{close();render();window.scrollTo(0,0)}))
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
 const upgraded=upgradeCatalog(ctx.db,ctx.defaults)
 refresh()
 if(!record&&!ctx.memory){
  for(const g of ctx.games){
   const old=await ctx.store.load(g.id)
   if(old?.state?.version===1)ctx.db.sessions[g.id]=old.state
  }
 }
 if(upgraded&&!ctx.memory){
  try{ctx.revision=await ctx.store.save('table-v3',ctx.db,ctx.revision)}
  catch(err){notify('Не удалось сохранить обновление. '+err.message)}
 }
 render()
 if('serviceWorker' in navigator){
  navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>notify('Офлайн-режим недоступен в этом браузере'))
 }
}
boot().catch(err=>{table.textContent='Не удалось открыть стол. '+err.message})

import {visualStyle,mark,copy as themeCopy} from './design.js'
import {icon} from '../icons.js'
import {inspect} from '../engine/config.js'
export {icon as i}
export const $=q=>document.querySelector(q), table=$('#table'),dialog=$('dialog')
export const e=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
export const uid=()=>crypto.randomUUID(), today=()=>{const d=new Date();return new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)}
export const fmt=d=>d.split('-').reverse().join('.')
export const players=n=>n+' '+(n%10===1&&n%100!==11?'игрок':n%10>=2&&n%10<=4&&(n%100<12||n%100>14)?'игрока':'игроков')
export const ctx={db:null,games:[],errors:[],loadErrors:[],revision:0,busy:false,actions:{},page:'',id:'',get game(){return this.games.find(g=>g.id===this.id)}}
export const on=actions=>Object.assign(ctx.actions,actions)
export const btn=(a,label,sym='',cls='',k='',extra='')=>`<button type="button" class="${cls}${cls==='primary'?' bg-btn-action':''}" data-do="${e(a)}" data-k="${e(k)}" ${extra}>${sym?icon(sym,20):''}${e(label)}</button>`
export const ib=(a,sym,title,k='',extra='')=>btn(a,'',sym,'icon',k,`title="${e(title)}" aria-label="${e(title)}" ${extra}`)
export const field=(label,name,value='',type='text',attrs='')=>`<label>${e(label)}<input type="${type}" name="${e(name)}" value="${e(value)}" ${attrs}></label>`
export const opt=(value,text,selected=false)=>`<option value="${e(value)}" ${selected?'selected':''}>${e(text)}</option>`
export const select=(label,name,options,attrs='')=>`<label>${e(label)}<select name="${name}" ${attrs}>${options}</select></label>`
export const check=(label,name,value,checked=false,attrs='')=>`<label class="check"><input type="checkbox" name="${e(name)}" value="${e(value)}" ${checked?'checked':''} ${attrs}>${e(label)}</label>`
export const submit=label=>`<button class="primary bg-btn-action" type="submit">${e(label)}</button>`
export const src=key=>typeof key==='string'&&/^[\w-]+$/.test(key)?'./assets/'+key+'.webp':'./assets/dice.svg'
export const photo=key=>ctx.db.photos[key]||''
export const art=(card,g=ctx.game)=>photo(card.photo)||src(card.art||g.cover)
export const boxNames=(g,ids)=>g.expansions.filter(x=>ids.includes(x.id)).map(x=>x.name)
export const sources=g=>(g.note?'<p class="muted">'+e(g.note)+'</p>':'')+(g.sources.length?`<details><summary>Источники данных</summary>${g.sources.map(s=>`<p><a target="_blank" rel="noopener" href="${e(s)}">${e(s.replace(/^https:\/\//,'').replace(/\/$/,''))}</a></p>`).join('')}</details>`:'')
export const moduleIcon={'decks':'layers','match-log':'book','score-tracker':'trophy'}
export const modeLabel={'decks':'Колоды','match-log':'Журнал матчей','score-tracker':'Трекер счёта'}
export const namesList=()=>`<datalist id="names">${ctx.db.profiles.map(n=>opt(n,n)).join('')}</datalist>`
export function remember(db,rows){for(const p of rows)if(!db.profiles.includes(p.name))db.profiles.push(p.name)}
export function requireNames(rows){
 const names=rows.map(p=>p.name.trim().toLowerCase())
 if(names.some(n=>!n)||new Set(names).size!==names.length)throw Error('Укажите разные имена всех игроков')
}
let timer,callback
export function notify(text){
 clearTimeout(timer)
 const t=$('#toast');(dialog.open?dialog:document.body).append(t);t.textContent=text
 timer=setTimeout(()=>t.textContent='',4200)
}
export function close(){
 if(dialog.contains($('#toast')))document.body.append($('#toast'))
 if(dialog.open)dialog.close()
}
export function modal(title,html,cb){
 if(dialog.contains($('#toast')))document.body.append($('#toast'))
 callback=cb
 dialog.innerHTML=`<div class="modal-head"><h2 id="dialog-title">${e(title)}</h2>${ib('close','close','Закрыть')}</div>`+(cb?`<form class="modal-body">${html}</form>`:`<div class="modal-body">${html}</div>`)
 if(!dialog.open)dialog.showModal()
 dialog.scrollTop=0
}
export function confirmAction(title,body,label,cb){modal(title,'<p>'+e(body)+'</p>'+submit(label)+btn('close','Отмена'),cb)}
export function go(hash=''){
 close()
 if(location.hash.slice(1)===hash)ctx.render()
 else location.hash=hash
}
export function refresh(){
 const r=inspect(ctx.db.games)
 ctx.games=r.games;ctx.errors=[...ctx.loadErrors,...r.errors]
}
let writes=Promise.resolve()
function write(value){
 if(ctx.memory)return Promise.resolve()
 const copy={...structuredClone({...value,photos:null}),photos:{...value.photos}}
 const task=writes.then(async()=>{ctx.revision=await ctx.store.save('table-v3',copy,ctx.revision)})
 writes=task.catch(()=>{})
 return task
}
export function draft(key,value){
 if(ctx.busy)return
 ctx.db.drafts[key]=value
 write(ctx.db).catch(err=>notify('Черновик не сохранён. '+err.message))
}
export async function change(fn,route=null,message=''){
 if(ctx.busy)return
 ctx.busy=true
 try{
  const next={...structuredClone({...ctx.db,photos:null}),photos:{...ctx.db.photos}}
  fn(next)
  await write(next)
  ctx.db=next;refresh();close()
  if(route!==null)go(route);else ctx.render()
  if(message)notify(message)
 }finally{ctx.busy=false}
}
export function guard(fn){return async (...args)=>{try{return await fn(...args)}catch(err){notify(err.message||'Не удалось выполнить действие')}}}
document.addEventListener('click',guard(ev=>{
 const b=ev.target.closest('[data-do]')
 if(b&&!b.disabled&&!ctx.busy){ev.preventDefault();return ctx.actions[b.dataset.do]?.(b.dataset.k,b)}
 if(ev.target===dialog){const r=dialog.getBoundingClientRect();if(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom)close()}
}))
dialog.addEventListener('submit',guard(ev=>{ev.preventDefault();return callback?.(new FormData(ev.target),ev.target,ev.submitter)}))
dialog.addEventListener('cancel',ev=>{ev.preventDefault();close()})
on({close,go,full:()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen(),zoom:key=>modal('Фотография карты',`<img class="scan" src="${e(photo(key))}" alt="Карта целиком">`)})
export function extras(g,selected=[]){
 if(g.showExpansions===false)return ''
 const ex=g.expansions.filter(x=>x.id!=='base')
 return ex.length?`<details class="extras" ${ex.length<=5?'open':''}><summary>Дополнения и коробки <span class="picked">${selected.length||''}</span></summary>${ex.length>7?'<input type="search" class="find-extra" placeholder="Найти по названию" aria-label="Поиск дополнения">':''}<div class="extra-list">${ex.map(x=>check(x.name,'extras',x.id,selected.includes(x.id))).join('')}</div></details>`:''
}
document.addEventListener('input',ev=>{
 if(ev.target.matches('.find-extra'))for(const el of ev.target.nextElementSibling.children)el.hidden=!el.textContent.toLowerCase().includes(ev.target.value.toLowerCase())
 if(ev.target.name==='extras'){const d=ev.target.closest('details');d.querySelector('.picked').textContent=d.querySelectorAll(':checked').length||''}
})
export function heading(g,sub,actions=''){
 const label=themeCopy(g,'header',g.visual?.caption || g.name)
 const meta=[label!==g.name?g.name:'',sub].filter(Boolean).join(' · ')
 return `<header class="heading bg-header"><div><button class="crumb" data-do="go">Мои игры</button><h1 class="bg-header__title">${e(label)}</h1>${meta?'<p class="subtitle bg-header__meta">'+e(meta)+'</p>':''}</div><div class="inline">${actions}</div></header>`
}
export function gameBar(g,tabs,tools=''){
 return `<header class="game-bar">${btn('go','Игростол','','game-brand','','aria-label="Игростол · Мои игры"')}
 <nav aria-label="${e(g.name)}">${tabs.join('')}</nav>${tools?'<div class="game-tools">'+tools+'</div>':''}</header>`
}
export function banner(g){
 if(!visualStyle(g))return `<img class="banner" alt="" src="${src(g.cover)}">`
 return `<div class="banner artifact" aria-hidden="true">${mark(g,'banner-mark')}${g.visual.style==='archive'?'<span class="archive-stamp">'+e(themeCopy(g,'stamp','Секретно'))+'</span>':g.visual.style==='logbook'?'<span class="watch-entry">Вахта 03:15 · 48°N 31°W</span>':''}</div>`
}
export function thumbnail(card,g=ctx.game){
 const image=photo(card.photo)
 return image||!visualStyle(g)?`<img alt="" loading="lazy" src="${e(image||art(card,g))}">`:`<span class="thumb">${mark(g)}</span>`
}

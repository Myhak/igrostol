import {visualStyle,mark,copy as themeCopy} from './design.js'
import {icon} from '../icons.js'
import {inspect,matchesExtraSearch} from '../engine/config.js'
import {rollDice,uniform} from '../engine/decks.js'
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
let timer,callback,noticeRoute
export function notify(text){
 clearTimeout(timer)
 noticeRoute=location.hash
 const t=$('#toast');(dialog.open?dialog:document.body).append(t);t.textContent=text
 timer=setTimeout(()=>t.textContent='',4200)
}
export function clearStaleNotice(){
 if(noticeRoute===location.hash)return
 clearTimeout(timer)
 $('#toast').textContent=''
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
export function focusAction(action,key,alternative){
 const buttons=[...(document.querySelectorAll?.('[data-do]:not(:disabled)')||[])]
  .filter(button=>button.getClientRects().length)
 const match=(name,value)=>buttons.find(b=>
  (b.dataset.focus||b.dataset.do)===name&&(value===undefined||(b.dataset.k||'')===value))
 const button=match(action,key)||(alternative&&match(...alternative))
 button?.focus()
}
export function renderKeepingFocus(alternative){
 const active=document.activeElement?.closest?.('[data-do]')
 ctx.render()
 if(active&&!active.isConnected)focusAction(active.dataset.focus||active.dataset.do,active.dataset.k||'',alternative)
}
export async function change(fn,route=null,message=''){
 if(ctx.busy)return
 ctx.busy=true
 try{
  const next={...structuredClone({...ctx.db,photos:null}),photos:{...ctx.db.photos}}
  fn(next)
  await write(next)
  ctx.db=next;refresh();close()
  if(route!==null)go(route);else renderKeepingFocus(['primaryCard'])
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

const screenWake=()=>globalThis.navigator?.wakeLock
let wakeEnabled=false,wakeLock,wakeRequest
function showWakeState(){
 document.querySelectorAll?.('[data-do="screenWake"]').forEach(button=>button.setAttribute('aria-pressed',String(wakeEnabled)))
}
async function keepScreenAwake(){
 if(!wakeEnabled||document.visibilityState!=='visible'||wakeRequest||wakeLock&&!wakeLock.released)return
 try{
  wakeRequest=screenWake().request('screen')
  const lock=await wakeRequest
  if(!wakeEnabled||document.visibilityState!=='visible'){await lock.release();return}
  wakeLock=lock
  lock.addEventListener('release',()=>{if(wakeLock===lock)wakeLock=null},{once:true})
 }catch{
  if(wakeEnabled&&document.visibilityState==='visible'){
   wakeEnabled=false
   notify('Браузер не смог оставить экран включённым')
  }
 }finally{wakeRequest=null;showWakeState()}
}
document.addEventListener('visibilitychange',keepScreenAwake)
export function gameTools(){
 return (screenWake()?.request?ib('screenWake','screen','Не гасить экран','','aria-pressed="'+wakeEnabled+'"'):'')+
  ib('gameUtilities','dice','Утилиты')
}
const diceTypes={'d6':[1,6],'2×d6':[2,6],'d10':[1,10],'d20':[1,20]}
const utilityHistory=new Map()
function utilityPlayers(){
 const active=ctx.db.trackers[ctx.id]||ctx.db.sessions[ctx.id]
 const draft=ctx.db.drafts[ctx.id+'-match']||ctx.db.drafts[ctx.id+'-start']
 const form=$('#match')||$('#start')
 if(form){
  const inputs=[...form.querySelectorAll('#match .participant input[name^="p"], #start .seat input[name^="n"]')]
  if(inputs.length)return inputs.map(input=>input.value.trim())
 }
 const players=active?.players??draft?.players??ctx.game.players.min
 return Array.isArray(players)?players.map(p=>p.name.trim()):Array.from({length:players},()=> '')
}
const diceHistory=()=> (utilityHistory.get(ctx.id)||[]).map(row=>'<li>'+e(row)+'</li>').join('')
on({
 screenWake:async()=>{
  wakeEnabled=!wakeEnabled
  showWakeState()
  if(wakeEnabled)return keepScreenAwake()
  const lock=wakeLock;wakeLock=null
  if(lock&&!lock.released)await lock.release()
 },
 gameUtilities:()=>{
  const names=utilityPlayers(),numbered=names.every(n=>!n)
  const count=numbered?field('Количество игроков','utilityPlayers',names.length,'number','min="1" max="100"'):''
  modal('Утилиты',`<section class="stack"><h3>Кто ходит первым?</h3>${count}
   ${btn('firstPlayer','Выбрать первого','users')}<output id="first-player" aria-live="polite"></output></section>
   <section class="stack"><h3>Кубики</h3><div class="inline">${Object.keys(diceTypes).map(type=>btn('utilityDice',type,'','',type)).join('')}</div>
   <ol id="dice-history" aria-label="Последние пять бросков" aria-live="polite">${diceHistory()}</ol></section>`)
 },
 firstPlayer:()=>{
  const names=utilityPlayers(),count=$('[name="utilityPlayers"]')
  const n=count?Number(count.value):names.length
  if(!Number.isInteger(n)||n<1||n>100)throw Error('Укажите от 1 до 100 игроков')
  const index=uniform(n)
  $('#first-player').textContent=names[index]||'Игрок '+(index+1)
 },
 utilityDice:type=>{
  if(!Object.hasOwn(diceTypes,type))return
  const rolls=rollDice(...diceTypes[type])
  const text=type+' · '+rolls.join(' + ')+(rolls.length>1?' = '+rolls.reduce((a,b)=>a+b,0):'')
  utilityHistory.set(ctx.id,[text,...(utilityHistory.get(ctx.id)||[])].slice(0,5))
  $('#dice-history').innerHTML=diceHistory()
 }
})
export function extras(g,selected=[]){
 if(g.showExpansions===false)return ''
 const ex=g.expansions.filter(x=>x.id!=='base')
 const marks=rows=>rows.map(x=>check(x.name,'extras',x.id,selected.includes(x.id))).join('')
 const groups=g.expansionGroups
 const list=groups?.length?[...new Set([...groups,'Прочие'])].map(name=>{
  const rows=ex.filter(x=>(groups.includes(x.group)?x.group:'Прочие')===name)
  return rows.length?`<section class="extra-group"><h3>${e(name)}</h3>${marks(rows)}</section>`:''
 }).join(''):marks(ex)
 const search=groups?.length?'Найти коробку или линейку':'Найти по названию'
 return ex.length?`<details class="extras" ${ex.length<=5?'open':''}><summary>Дополнения и коробки <span class="picked">${selected.length||''}</span></summary>${ex.length>7?'<input type="search" class="find-extra" placeholder="'+search+'" aria-label="'+search+'">':''}<div class="extra-list">${list}</div><p class="muted extra-empty" role="status" hidden>Ничего не найдено</p></details>`:''
}
document.addEventListener('input',ev=>{
 if(ev.target.matches('.find-extra')){
  const list=ev.target.nextElementSibling,query=ev.target.value
  for(const el of list.querySelectorAll('.check')){
   const group=el.closest('.extra-group')?.querySelector('h3')?.textContent
   el.hidden=!matchesExtraSearch(el.textContent,group,query)
  }
  for(const el of list.querySelectorAll('.extra-group'))el.hidden=!el.querySelector('.check:not([hidden])')
  list.nextElementSibling.hidden=Boolean(list.querySelector('.check:not([hidden])'))
 }
 if(ev.target.name==='extras'){const d=ev.target.closest('details');d.querySelector('.picked').textContent=d.querySelectorAll(':checked').length||''}
})
export function heading(g,sub,actions=''){
 const label=themeCopy(g,'header',g.visual?.caption || g.name)
 const meta=[label!==g.name?g.name:'',sub].filter(Boolean).join(' · ')
 const tools=['game','decks','match-log','score-tracker'].includes(ctx.page)?gameTools():''
 return `<header class="heading bg-header"><div><button class="crumb" data-do="go">Мои игры</button><h1 class="bg-header__title">${e(label)}</h1>${meta?'<p class="subtitle bg-header__meta">'+e(meta)+'</p>':''}</div><div class="inline">${actions}${tools}</div></header>`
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

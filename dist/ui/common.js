import {visualStyle,mark,copy as themeCopy} from './design.js'
import {icon} from '../icons.js'
import {inspect,matchesExtraSearch} from '../engine/config.js'
import {rollDice,uniform,rollCustomDice} from '../engine/decks.js'
import {playerKey,freshTimers,elapsedTime,changeTimer} from '../engine/records.js'
import {migrateCounters} from '../data/upgrades.js'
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
export const sources=g=>(g.note?'<p class="muted">'+e(g.note)+'</p>':'')+(g.sources.length?`<details><summary>Источники данных</summary>${g.sources.map(s=>`<p><a class="source-link" target="_blank" rel="noopener" href="${e(s)}">${e(s.replace(/^https:\/\//,'').replace(/\/$/,''))}</a></p>`).join('')}</details>`:'')
export const moduleIcon={'decks':'layers','match-log':'book','score-tracker':'trophy'}
export const modeLabel={'decks':'Колоды','match-log':'Журнал','score-tracker':'Трекер счёта'}
const siteSections=[['','Игры','grid'],['journal','Журнал','book'],['stats','Статистика','chart'],['admin','Управление','settings'],['data','Данные','download']]
export const siteMenuButton=()=>btn('siteMenu','Разделы','grid','site-menu')
export function namesList(){
 const seen=new Set()
 return `<datalist id="names">${ctx.db.profiles.filter(name=>{
  const key=playerKey(name)
  if(seen.has(key))return false
  seen.add(key)
  return true
 }).map(n=>opt(n,n)).join('')}</datalist>`
}
export function remember(db,rows){
 const names=new Set(db.profiles.map(playerKey))
 for(const p of rows)if(!names.has(playerKey(p.name))){db.profiles.push(p.name);names.add(playerKey(p.name))}
}
export function requireNames(rows){
 const names=rows.map(p=>playerKey(p.name))
 if(names.some(n=>!n)||new Set(names).size!==names.length)throw Error('Укажите разные имена всех игроков')
}
let timer,callback,noticeRoute,editGuard=false,dirty=false,opener
const modalStack=[]
const noticeNodes=new Map()
function notice(id){
 if(!noticeNodes.has(id)){const node=$('#'+id);if(node)noticeNodes.set(id,node)}
 return noticeNodes.get(id)
}
function resetNotice(){
 clearTimeout(timer)
 for(const id of ['toast','action-error']){const node=notice(id);if(node)node.textContent=''}
}
export function notify(text,error=false,reload=false){
 resetNotice()
 clearTimeout(timer)
 noticeRoute=location.hash
 const t=notice(error?'action-error':'toast')||notice('toast')
 const place=dialog.open?(error&&dialog.querySelector?.('.modal-submit')||dialog.querySelector?.('.modal-issues')||dialog):$('#deck-feedback')||$('#notifications')||document.body
 place.append(t);t.textContent=text
 if(reload)t.insertAdjacentHTML('beforeend','<div>'+btn('reloadData','Обновить данные','history')+'</div>')
 if(error&&!t.getClientRects?.().length)return
 if(error)t.scrollIntoView?.({block:'nearest'})
 else timer=setTimeout(()=>t.textContent='',4200)
}
export function clearStaleNotice(){
 if(noticeRoute===location.hash)return
 resetNotice()
}
export function close(){
 const container=$('#notifications')||document.body
 for(const id of ['toast','action-error']){const node=notice(id);if(node&&dialog.contains(node)){node.textContent='';container.append(node)}}
 if(dialog.open)dialog.close()
 modalStack.length=0;callback=null;editGuard=false;dirty=false
 if(opener?.isConnected)opener.focus({preventScroll:true})
 opener=null
}
export function modal(title,html,cb,{guardEdits=false,returnTo=false}={}){
 if(!dialog.open)opener=document.activeElement
 if(dialog.open&&returnTo&&dialog.replaceChildren){
  modalStack.push({nodes:[...dialog.childNodes],callback,editGuard,dirty,active:document.activeElement,scroll:dialog.scrollTop})
 }
 callback=cb;editGuard=guardEdits;dirty=false
 dialog.innerHTML=`<div class="modal-head"><h2 id="dialog-title" tabindex="-1">${e(title)}</h2>${ib('close','close','Закрыть')}</div><div class="modal-issues"></div>`+(cb?`<form class="modal-body">${html}</form>`:`<div class="modal-body">${html}</div>`)
 if(!dialog.open)dialog.showModal()
 dialog.scrollTop=0
 const fields=dialog.querySelectorAll?.('.modal-body :is(input:not([type=hidden]), select, textarea):not(:disabled)')||[]
 const first=dialog.querySelector?.('[data-dialog-focus]')||[...fields].find(node=>node.getClientRects().length)||dialog.querySelector?.('#dialog-title')
 first?.focus({preventScroll:true})
}
export function markDialogDirty(){if(dialog.open&&editGuard)dirty=true}
function returnDialog(){
 const previous=modalStack.pop()
 if(!previous)return close()
 dialog.replaceChildren(...previous.nodes)
 ;({callback,editGuard,dirty}=previous)
 if(previous.active?.isConnected)previous.active.focus({preventScroll:true})
 else dialog.querySelector('#dialog-title')?.focus({preventScroll:true})
 dialog.scrollTop=previous.scroll
}
function requestClose(){
 if(!editGuard||!dirty)return returnDialog()
 return confirmAction('Закрыть без сохранения?','Изменения в этой форме будут потеряны.','Выйти без сохранения',()=>{
  modalStack.pop()
  returnDialog()
 })
}
export function confirmAction(title,body,label,cb){modal(title,'<p>'+e(body)+'</p>'+submit(label)+btn('close','Отмена'),cb,{returnTo:true})}
export function hasEdits(){return dialog.open&&(editGuard&&dirty||modalStack.some(previous=>previous.editGuard&&previous.dirty))}
export function confirmLeave(leave){
 return confirmAction('Перейти без сохранения?','Изменения в открытой форме будут потеряны.','Перейти',()=>{close();leave()})
}
export function go(hash=''){
 if(hasEdits())return confirmLeave(()=>go(hash))
 close()
 if(location.hash.slice(1)===hash)ctx.render()
 else location.hash=hash
}
export function refresh(){
 const r=inspect(ctx.db.games)
 ctx.games=r.games;ctx.errors=[...ctx.loadErrors,...r.errors]
}
let writes=Promise.resolve(),pendingWrites=0,revisionChannel
const revisionConflict=err=>err?.code==='revision-conflict'
function reportError(err,prefix=''){
 notify(prefix+(err.message||'Не удалось выполнить действие'),true,revisionConflict(err))
}
function applyRevision(record){
 ctx.db=record.state
 migrateCounters(ctx.db)
 ctx.revision=record.revision
 refresh()
 renderKeepingFocus()
}
export function connectRevisionSync(){
 if(ctx.memory||!window.BroadcastChannel)return
 revisionChannel=new window.BroadcastChannel('igrostol-sync')
 revisionChannel.onmessage=async({data})=>{
  if(!Number.isSafeInteger(data)||data<=ctx.revision||pendingWrites||ctx.busy||dialog.open)return
  const revision=ctx.revision
  try{
   const record=await ctx.store.load('table-v3')
   if(record?.revision>ctx.revision&&ctx.revision===revision&&!pendingWrites&&!ctx.busy&&!dialog.open)applyRevision(record)
  }catch(err){reportError(err)}
 }
 revisionChannel.postMessage(ctx.revision)
}
async function reloadData(){
 if(hasEdits())return confirmAction('Обновить данные?','Несохранённые изменения в открытой форме будут потеряны.','Обновить данные',async()=>{close();await reloadData()})
 setBusy(true)
 try{
  await writes
  const record=await ctx.store.load('table-v3')
  if(record){close();applyRevision(record);notify('Данные обновлены.')}
  else throw Error('Сохранённые данные не найдены')
 }finally{setBusy(false)}
}
on({reloadData})
function write(value){
 if(ctx.memory)return Promise.resolve()
 const copy={...structuredClone({...value,photos:null}),photos:{...value.photos}}
 pendingWrites++
 const task=writes.then(async()=>{
  ctx.revision=await ctx.store.save('table-v3',copy,ctx.revision)
  revisionChannel?.postMessage(ctx.revision)
 }).finally(()=>pendingWrites--)
 writes=task.catch(()=>{})
 return task
}
export function draft(key,value){
 if(ctx.busy)return
 ctx.db.drafts[key]=value
 write(ctx.db).catch(err=>reportError(err,'Черновик не сохранён. '))
}
export function persistTableInput(bucket,id,next){
 const previous=ctx.db[bucket][id]
 if(ctx.busy||next===previous)return Promise.resolve()
 ctx.db[bucket][id]=next
 const pending=write(ctx.db)
 renderKeepingFocus()
 return pending.catch(err=>{
  if(ctx.db[bucket][id]===next){ctx.db[bucket][id]=previous;renderKeepingFocus()}
  throw err
 })
}
export function focusAction(action,key,alternative){
 const buttons=[...(document.querySelectorAll?.('[data-do]:not(:disabled)')||[])]
  .filter(button=>button.getClientRects().length)
 const match=(name,value)=>buttons.find(b=>
  (b.dataset.focus||b.dataset.do)===name&&(value===undefined||(b.dataset.k||'')===value))
 const button=match(action,key)||(alternative&&match(...alternative))
 button?.focus({preventScroll:true})
}
export function renderKeepingFocus(alternative){
 const active=document.activeElement?.closest?.('[data-do]')
 const {scrollX,scrollY}=window
 ctx.render()
 if(active&&!active.isConnected)focusAction(active.dataset.focus||active.dataset.do,active.dataset.k||'',alternative)
 if(window.scrollX!==scrollX||window.scrollY!==scrollY)window.scrollTo?.(scrollX,scrollY)
}
let busyTimer
function setBusy(busy){
 ctx.busy=busy
 document.body.toggleAttribute?.('data-saving',busy)
 for(const node of [table,dialog])node?.setAttribute?.('aria-busy',String(busy))
 const status=$('#work-status')
 clearTimeout(busyTimer)
 if(status){
  if(busy)busyTimer=setTimeout(()=>status.textContent='Сохраняем изменения…',120)
  else status.textContent=''
 }
}
export async function change(fn,route=null,message='',returnToForm=false,keepDialog=false){
 if(ctx.busy)return
 setBusy(true)
 try{
  const next={...structuredClone({...ctx.db,photos:null}),photos:{...ctx.db.photos}}
  fn(next)
  await write(next)
  ctx.db=next;refresh()
  if(returnToForm&&modalStack.length)returnDialog()
  else if(!keepDialog)close()
  if(route!==null)go(route);else renderKeepingFocus(['primaryCard'])
  if(message)notify(message)
 }finally{setBusy(false)}
}
export function guard(fn){return async (...args)=>{try{return await fn(...args)}catch(err){reportError(err)}}}
document.addEventListener('click',guard(ev=>{
 const b=ev.target.closest('[data-do]')
 if(b&&!b.disabled&&!ctx.busy){ev.preventDefault();return ctx.actions[b.dataset.do]?.(b.dataset.k,b)}
 if(ev.target===dialog&&!ctx.busy){const r=dialog.getBoundingClientRect();if(ev.clientX<r.left||ev.clientX>r.right||ev.clientY<r.top||ev.clientY>r.bottom)requestClose()}
}))
dialog.addEventListener('submit',guard(ev=>{ev.preventDefault();if(!ctx.busy)return callback?.(new FormData(ev.target),ev.target,ev.submitter)}))
dialog.addEventListener('cancel',ev=>{ev.preventDefault();if(!ctx.busy)requestClose()})
dialog.addEventListener('input',markDialogDirty)
dialog.addEventListener('change',markDialogDirty)
window.addEventListener('beforeunload',ev=>{if(hasEdits()){ev.preventDefault();ev.returnValue=''}})
on({close:requestClose,go,full:()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen(),zoom:key=>modal('Фотография карты',`<img class="scan" src="${e(photo(key))}" alt="Карта целиком">`)})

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
export function gameTools(labelled=false){
 const wake=screenWake()?.request?(labelled?btn('screenWake','Экран','screen','screen-shortcut','','aria-label="Не гасить экран" aria-pressed="'+wakeEnabled+'"'):ib('screenWake','screen','Не гасить экран','','aria-pressed="'+wakeEnabled+'"')):''
 return wake+(labelled?btn('gameUtilities','Утилиты','dice'):ib('gameUtilities','dice','Утилиты'))
}
const diceTypes={'d6':[1,6],'2×d6':[2,6],'d10':[1,10],'d20':[1,20]}
const utilityHistory=new Map()
const timerDraft=id=>id+'-timers'
const clockOwner=(db,id)=>db.sessions[id]||db.trackers[id]||db.drafts[timerDraft(id)]
export const partyTimers=(db,id)=>clockOwner(db,id)?.timers||freshTimers()
export const takeDraftTimers=(db,id)=>{
 const timers=db.drafts[timerDraft(id)]?.timers
 delete db.drafts[timerDraft(id)]
 return timers
}
export const durationText=ms=>{
 const seconds=Math.max(0,Math.floor(ms/1000)),hour=Math.floor(seconds/3600),min=Math.floor(seconds/60)%60
 return (hour?hour+':':'')+String(min).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0')
}
const finishedTurns=new Map()
let timerTick,audio
function pulse(){
 navigator.vibrate?.(100)
 if(!audio||audio.state!=='running')return
 const tone=audio.createOscillator(),volume=audio.createGain(),t=audio.currentTime
 tone.frequency.value=520;volume.gain.setValueAtTime(.08,t);volume.gain.exponentialRampToValueAtTime(.001,t+.35)
 tone.connect(volume);volume.connect(audio.destination);tone.start(t);tone.stop(t+.36)
}
function paintClocks(){
 const {game,turn}=partyTimers(ctx.db,ctx.id),now=Date.now(),left=Math.max(0,turn.duration-elapsedTime(turn,now))
 const gameNode=$('#game-clock'),turnNode=$('#turn-clock')
 const show=(node,value)=>{if(node&&node.textContent!==value)node.textContent=value}
 show(gameNode,durationText(elapsedTime(game,now)))
 show(turnNode,durationText(Math.ceil(left/1000)*1000))
 turnNode?.toggleAttribute('data-expired',!left)
 const expired=!left&&turn.startedAt!=null
 if(expired&&finishedTurns.get(ctx.id)!==turn.startedAt){
  finishedTurns.set(ctx.id,turn.startedAt)
  notify('Время хода вышло')
  if(turn.sound)pulse()
 }
 if(!gameNode&&(turn.startedAt==null||expired)){clearInterval(timerTick);timerTick=null}
}
export function syncClocks(){
 if(!ctx.game||ctx.game.timers===false)return
 const {turn}=partyTimers(ctx.db,ctx.id)
 if($('#game-clock')||turn.startedAt!=null){
  paintClocks()
  if(!timerTick&&($('#game-clock')||finishedTurns.get(ctx.id)!==turn.startedAt))timerTick=setInterval(paintClocks,250)
 }
}
function timerControls(){
 const {turn}=partyTimers(ctx.db,ctx.id)
 const control=(kind,action,label)=>btn('timerControl',label,'','',kind+':'+action)
 return `<section class="stack utility-clock"><h3>Секундомер партии</h3><output id="game-clock" aria-live="off"></output>
  <div class="inline">${control('game','start','Старт')}${control('game','pause','Пауза')}${control('game','reset','Сброс')}</div></section>
  <section class="stack utility-clock"><h3>Таймер хода</h3><output id="turn-clock" aria-live="off"></output>
  <div class="inline">${[1,2,3,5].map(min=>btn('timerControl',min+' мин','','','turn:duration:'+(min*60),'aria-pressed="'+(turn.duration===min*60000)+'"')).join('')}</div>
  <div class="fields">${field('Своё время, секунды','turn-custom',turn.duration/1000,'number','min="5" max="3600" step="1"')}${control('turn','custom','Установить время')}</div>
  <div class="inline">${control('turn','start','Старт')}${control('turn','pause','Пауза')}${control('turn','next','Следующий ход')}</div>
  ${check('Звук и вибрация','turn-sound','yes',turn.sound)}</section>`
}
async function updateTimer(kind,action,value){
 if(action==='sound'&&value){
  const Audio=globalThis.AudioContext
  if(Audio){audio??=new Audio();void audio.resume().catch(()=>{})}
 }
 const id=ctx.id,next=changeTimer(partyTimers(ctx.db,id),kind,action,Date.now(),value)
 await change(db=>{
  const owner=clockOwner(db,id)||(db.drafts[timerDraft(id)]={players:[],extras:[]})
  owner.timers=next
 },null,'',false,true)
 if(action==='duration'){
  $('[name="turn-custom"]').value=next.turn.duration/1000
  dialog.querySelectorAll('[data-k^="turn:duration:"]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.k==='turn:duration:'+next.turn.duration/1000)))
 }
 syncClocks()
}
function utilityPlayers(){
 const active=ctx.db.trackers[ctx.id]||ctx.db.sessions[ctx.id]
 const draft=ctx.db.drafts[ctx.id+'-match']||ctx.db.drafts[ctx.id+'-start']||ctx.db.drafts[ctx.id+'-table']
 const form=$('#match')||$('#start')||$('#widget-setup')
 if(form){
  const inputs=[...form.querySelectorAll('#match .participant input[name^="p"], #start .seat input[name^="n"], input[name^="widget-name-"]:not(:disabled)')]
  if(inputs.length)return inputs.map(input=>input.value.trim())
 }
 const seats=active?.widgets?.seats
 const players=seats?.length?seats:active?.players??draft?.players??ctx.game.players.min
 return Array.isArray(players)?players.map(p=>p.name.trim()):Array.from({length:players},()=> '')
}
const diceHistory=()=> (utilityHistory.get(ctx.id)||[]).map(row=>'<li>'+e(row)+'</li>').join('')
on({
 siteMenu:()=>modal('Разделы Игростола',siteSections.map(([path,label,symbol])=>btn('go',label,symbol,'',path)).join(''),null,{returnTo:true}),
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
  const custom=ctx.game.customDice||[]
  modal('Утилиты',`${ctx.game.turnReference?.length?btn('turnReference','Памятка','book'):''}<section class="stack"><h3>Кто ходит первым?</h3>${count}
   ${btn('firstPlayer','Выбрать первого','users')}<output id="first-player" aria-live="polite"></output></section>
   <section class="stack"><h3>Кубики</h3><div class="inline">${Object.keys(diceTypes).map(type=>btn('utilityDice',type,'','',type)).join('')}</div>
   ${custom.map(def=>`<div class="fields">${field(def.name,'dice-'+def.id,2,'number','min="1" max="'+def.max+'"')}${btn('customDice','Бросить','dice','',def.id)}</div>`).join('')}
   <ol id="dice-history" aria-label="Последние пять бросков" aria-live="polite">${diceHistory()}</ol></section>
   ${ctx.game.timers!==false?timerControls():''}
   ${screenWake()?.request?btn('screenWake','Не гасить экран','screen','','','aria-pressed="'+wakeEnabled+'"'):''}`)
  syncClocks()
 },
 turnReference:()=>modal('Памятка по ходу',ctx.game.turnReference.map(row=>`<section class="stack"><h3>${e(row.title)}</h3><ol>${row.steps.map(step=>'<li>'+e(step)+'</li>').join('')}</ol></section>`).join(''),null,{returnTo:true}),
 timerControl:key=>{
  const [kind,action,seconds]=key.split(':')
  return action==='custom'?updateTimer('turn','duration',Number($('[name="turn-custom"]').value)*1000):updateTimer(kind,action,Number(seconds)*1000)
 },
 firstPlayer:()=>{
  const names=utilityPlayers(),count=$('[name="utilityPlayers"]')
  const n=count?Number(count.value):names.length
  if(!Number.isInteger(n)||n<1||n>100)throw Error('Укажите от 1 до 100 игроков')
  const index=uniform(n)
  $('#first-player').textContent=names[index]||'Игрок '+(index+1)
 },
 customDice:id=>{
  const def=ctx.game.customDice.find(d=>d.id===id),count=Number($('[name="dice-'+id+'"]').value)
  const {faces,successes}=rollCustomDice(def,count)
  recordDice(faces.map(f=>f.symbol+' '+f.label).join(' · ')+' → '+successes+' успехов и критов')
 },
 utilityDice:type=>{
  if(!Object.hasOwn(diceTypes,type))return
  const rolls=rollDice(...diceTypes[type])
  const text=type+' · '+rolls.join(' + ')+(rolls.length>1?' = '+rolls.reduce((a,b)=>a+b,0):'')
  recordDice(text)
 }
})
function recordDice(text){
 utilityHistory.set(ctx.id,[text,...(utilityHistory.get(ctx.id)||[])].slice(0,5))
 $('#dice-history').innerHTML=diceHistory()
}
document.addEventListener('change',guard(ev=>{if(ev.target.name==='turn-sound')return updateTimer('turn','sound',ev.target.checked)}))
export function extras(g,selected=[],{name='extras',label='Дополнения и коробки',before=''}={}){
 if(g.showExpansions===false)return ''
 const ex=g.expansions.filter(x=>x.id!=='base')
 const marks=rows=>rows.map(x=>check(x.name,name,x.id,selected.includes(x.id))).join('')
 const groups=g.expansionGroups
 const list=groups?.length?[...new Set([...groups,'Прочие'])].map(name=>{
  const rows=ex.filter(x=>(groups.includes(x.group)?x.group:'Прочие')===name)
  return rows.length?`<section class="extra-group"><h3>${e(name)}</h3>${marks(rows)}</section>`:''
 }).join(''):marks(ex)
 const search=groups?.length?'Найти коробку или линейку':'Найти по названию'
 return ex.length?`<details class="extras" data-extra-name="${e(name)}" ${ex.length<=5?'open':''}><summary>${e(label)} <span class="picked">${selected.length||''}</span></summary>${before}${ex.length>7?'<input type="search" class="find-extra" placeholder="'+search+'" aria-label="'+search+'">':''}<div class="extra-list">${list}</div><p class="muted extra-empty" role="status" hidden>Ничего не найдено</p></details>`:''
}
export function optionSearch(label,name,options,prompt,attrs=''){
 return `<div class="option-picker">${field(prompt,'search-'+name,'','search','data-options-for="'+e(name)+'"')}${select(label,name,options,attrs)}<p class="option-empty muted" role="status" hidden>Ничего не найдено</p></div>`
}
export function filterOptions(input){
 if(input.dataset.optionsFor){
  const picker=input.closest('.option-picker'),select=picker.querySelector('select')
  let found=0
  for(const option of select.options){
   const match=matchesExtraSearch(option.textContent,'',input.value)
   option.hidden=Boolean(option.value&&!option.selected&&!match)
   if(match&&option.value)found++
  }
  picker.querySelector('.option-empty').hidden=found>0||!input.value.trim()
 }
 if(input.matches('.find-extra')){
  const list=input.nextElementSibling,query=input.value
  for(const el of list.querySelectorAll('.check')){
   const group=el.closest('.extra-group')?.querySelector('h3')?.textContent
   el.hidden=!matchesExtraSearch(el.textContent,group,query)
  }
  for(const el of list.querySelectorAll('.extra-group'))el.hidden=!el.querySelector('.check:not([hidden])')
  list.nextElementSibling.hidden=Boolean(list.querySelector('.check:not([hidden])'))
 }
}
document.addEventListener('input',ev=>{
 if(ev.target.matches('.find-extra, [data-options-for]'))filterOptions(ev.target)
 const list=ev.target.closest('.extras[data-extra-name]')
 if(list&&ev.target.name===list.dataset.extraName)list.querySelector('.picked').textContent=list.querySelectorAll('.extra-list :checked').length||''
})
export function heading(g,sub,actions=''){
 const label=themeCopy(g,'header',g.visual?.caption || g.name)
 const meta=[label!==g.name?g.name:'',sub].filter(Boolean).join(' · ')
 const tools=['game','decks','match-log','score-tracker'].includes(ctx.page)?gameTools():''
 return `<header class="heading bg-header"><div><button class="crumb" data-do="go">Мои игры</button><h1 class="bg-header__title">${e(label)}</h1>${meta?'<p class="subtitle bg-header__meta">'+e(meta)+'</p>':''}</div><div class="inline">${actions}${tools}</div></header>`
}
export function gameBar(g,tabs,tools=''){
 return `<header class="game-bar"><div class="game-brand-links">${btn('go','Игростол','','game-brand','','aria-label="Игростол · Мои игры"')}${siteMenuButton()}</div>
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

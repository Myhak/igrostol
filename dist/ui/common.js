import {visualStyle,mark,copy as themeCopy,gameName,matchLayout} from './design.js'
import {icon} from '../icons.js'
import {inspect,matchesExtraSearch} from '../engine/config.js'
import {rollDice,uniform,rollCustomDice} from '../engine/decks.js'
import {playerKey,freshTimers,elapsedTime,changeTimer} from '../engine/records.js'
import {migrateCounters,removeUntrackedHealth} from '../data/upgrades.js'
import {animateEntrance,isPointerActivation} from './motion.js'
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
export const plainField=(label,name,value='',type='text',attrs='')=>`<label>${e(label)}<input type="${type}" name="${e(name)}" value="${e(value)}" ${attrs}></label>`
let numberFieldId=0
export function field(label,name,value='',type='text',attrs=''){
 if(type!=='number')return plainField(label,name,value,type,attrs)
 const id='number-field-'+ ++numberFieldId
 return `<div class="number-field"><label for="${id}">${e(label)}</label>${numberStepper(label,name,value,attrs,id)}</div>`
}
export function numberStepper(label,name,value,attrs='',id){
 return `<div class="number-stepper">
  ${ib('numberStep','minus','Уменьшить: '+label,name+':-1')}
  <input ${id?`id="${id}"`:`aria-label="${e(label)}"`} type="number" name="${e(name)}" value="${e(value)}" ${attrs}>
  ${ib('numberStep','plus','Увеличить: '+label,name+':1')}
 </div>`
}

function syncNumberStepper(input){
 const [minus,plus]=input.parentElement.querySelectorAll('button')
 const locked=input.disabled||input.readOnly,value=input.valueAsNumber
 minus.disabled=locked||input.min!==''&&value<=Number(input.min)
 plus.disabled=locked||input.max!==''&&value>=Number(input.max)
}
on({numberStep:(key,button)=>{
 const input=button.parentElement.querySelector('input')
 if(input.matches(':disabled,[readonly]'))return
 const previous=input.value,up=key.endsWith(':1')
 if(input.step==='any'){
  const value=(Number.isFinite(input.valueAsNumber)?input.valueAsNumber:0)+(up?1:-1)
  input.valueAsNumber=Math.max(input.min===''?-Infinity:Number(input.min),Math.min(input.max===''?Infinity:Number(input.max),value))
 }else if(up)input.stepUp()
 else input.stepDown()
 if(input.value===previous)return
 const focused=button===document.activeElement
 syncNumberStepper(input)
 if(button.disabled&&focused)input.focus({preventScroll:true})
 input.dispatchEvent(new Event('input',{bubbles:true}))
 if(input.isConnected)input.dispatchEvent(new Event('change',{bubbles:true}))
}})
document.addEventListener('input',ev=>{
 if(ev.target.matches?.('.number-stepper input'))syncNumberStepper(ev.target)
})
if(globalThis.MutationObserver){
 const observer=new MutationObserver(records=>{
  for(const record of records){
   if(record.type==='attributes'&&record.target.matches?.('.number-stepper input'))syncNumberStepper(record.target)
   for(const node of record.addedNodes)for(const input of node.querySelectorAll?.('.number-stepper input')||[])syncNumberStepper(input)
  }
 })
 for(const root of [table,dialog])observer.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled','readonly','min','max','value']})
}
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
export function notify(text,error=false,reload=false,fromPointer){
 resetNotice()
 clearTimeout(timer)
 noticeRoute=location.hash
 const t=notice(error?'action-error':'toast')||notice('toast')
 const place=dialog.open?(error&&dialog.querySelector?.('.modal-submit')||dialog.querySelector?.('.modal-issues')||dialog):$('#deck-feedback')||$('#notifications')||document.body
 place.append(t);t.textContent=text
 if(reload)t.insertAdjacentHTML('beforeend','<div>'+btn('reloadData','Обновить данные','history')+'</div>')
 if(error&&!t.getClientRects?.().length)return
 if(error)t.scrollIntoView?.({block:'nearest'})
 else {
  animateEntrance(t,'feedback',fromPointer)
  timer=setTimeout(()=>t.textContent='',4200)
 }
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
 if(!dialog.open){
  dialog.showModal()
  animateEntrance(dialog,'dialog')
 }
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
 removeUntrackedHealth(ctx.db)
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
 const fromPointer=isPointerActivation()
 setBusy(true)
 try{
  const next={...structuredClone({...ctx.db,photos:null}),photos:{...ctx.db.photos}}
  fn(next)
  await write(next)
  ctx.db=next;refresh()
  if(returnToForm&&modalStack.length)returnDialog()
  else if(!keepDialog)close()
  if(route!==null)go(route);else renderKeepingFocus(['primaryCard'])
  if(message)notify(message,false,false,fromPointer)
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
  const result=$('#first-player')
  result.textContent=names[index]||'Игрок '+(index+1)
  animateEntrance(result,'feedback')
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
 const history=$('#dice-history')
 history.innerHTML=diceHistory()
 animateEntrance(history.firstElementChild,'feedback')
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
 const id='option-'+e(name)
 return `<div class="option-picker"><span id="${id}-label" class="option-picker-label">${e(label)}</span>
  <details><summary aria-labelledby="${id}-label ${id}-value"><span id="${id}-value" data-option-current></span>${icon('down',18)}</summary>
   <div class="option-picker-panel">
    <input type="search" data-option-query aria-label="${e(prompt)}" placeholder="${e(prompt)}">
    <div class="option-picker-list" data-live-slot></div>
    ${btn('chooseOption','Очистить выбор','','option-picker-clear','','hidden')}
   </div>
  </details>
  <select name="${e(name)}" aria-labelledby="${id}-label" hidden ${attrs}>${options}</select>
 </div>`
}
function renderOptionPicker(picker){
 const control=picker.querySelector('select'),current=picker.querySelector('[data-option-current]')
 const search=picker.querySelector('[data-option-query]'),empty=control.querySelector('option[value=""]')
 const label=control.selectedOptions[0]?.textContent.trim()||''
 if(current.textContent!==label)current.textContent=label
 current.toggleAttribute('data-option-placeholder',!control.value)
 const placeholder=empty?.textContent.trim()||search.getAttribute('aria-label')
 if(search.placeholder!==placeholder)search.placeholder=placeholder
 picker.querySelector('.option-picker-clear').hidden=control.required||!control.value||!empty
 if(!picker.querySelector('details').open)return
 const options=[...control.options].filter(option=>option.value&&!option.hidden&&!option.disabled&&matchesExtraSearch(option.textContent,'',search.value))
 const list=picker.querySelector('.option-picker-list')
 list.innerHTML=options.map(option=>btn('chooseOption',option.textContent.trim(),'','',option.value,
  option.selected?'aria-current="true"':'')).join('')||'<p class="muted" role="status">Ничего не найдено</p>'
}
export function updateOptionPickers(root){
 for(const picker of root.querySelectorAll('.option-picker'))renderOptionPicker(picker)
}
on({chooseOption:(value,button)=>{
 const picker=button.closest('.option-picker'),control=picker.querySelector('select'),changed=control.value!==value
 control.value=value
 picker.querySelector('details').open=false
 picker.querySelector('[data-option-query]').value=''
 picker.querySelector('summary').focus({preventScroll:true})
 renderOptionPicker(picker)
 if(changed){
  control.dispatchEvent(new Event('input',{bubbles:true}))
  if(control.isConnected)control.dispatchEvent(new Event('change',{bubbles:true}))
 }
}})
document.addEventListener('toggle',ev=>{
 const details=ev.target,picker=details.closest?.('.option-picker')
 if(!picker||!details.open)return
 for(const other of document.querySelectorAll('.option-picker details[open]'))if(other!==details)other.open=false
 renderOptionPicker(picker)
 picker.querySelector('[data-option-query]').focus({preventScroll:true})
},true)
document.addEventListener('pointerdown',ev=>{
 for(const details of document.querySelectorAll('.option-picker details[open]'))if(!details.contains(ev.target))details.open=false
})
document.addEventListener('keydown',ev=>{
 const details=ev.target.closest?.('.option-picker details[open]')
 if(!details)return
 if(ev.key==='Escape'){ev.preventDefault();details.open=false;details.querySelector('summary').focus();return}
 const options=[...details.querySelectorAll('.option-picker-list button')],index=options.indexOf(ev.target)
 if(ev.target.matches('[data-option-query]')&&ev.key==='Enter'){ev.preventDefault();options[0]?.click();return}
 if(!['ArrowDown','ArrowUp'].includes(ev.key)||index<0&&!ev.target.matches('[data-option-query]'))return
 ev.preventDefault()
 options[Math.max(0,Math.min(options.length-1,index+(ev.key==='ArrowDown'?1:-1)))]?.focus()
})
document.addEventListener('invalid',ev=>{
 const picker=ev.target.closest?.('.option-picker')
 if(!picker||ev.target!==picker.querySelector('select'))return
 ev.preventDefault()
 if(ev.target.form.querySelector(':invalid:not(fieldset)')!==ev.target)return
 picker.querySelector('details').open=true
 picker.querySelector('[data-option-query]').focus()
},true)
export function filterOptions(input){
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
 if(ev.target.matches('[data-option-query]'))renderOptionPicker(ev.target.closest('.option-picker'))
 if(ev.target.matches('.find-extra'))filterOptions(ev.target)
 const list=ev.target.closest('.extras[data-extra-name]')
 if(list&&ev.target.name===list.dataset.extraName)list.querySelector('.picked').textContent=list.querySelectorAll('.extra-list :checked').length||''
})
export function heading(g,sub,actions=''){
 const label=themeCopy(g,'header',g.visual?.caption || g.name)
 const meta=[label!==g.name?g.name:'',sub].filter(Boolean).join(' · ')
 const back=['game','decks','match-log','score-tracker'].includes(ctx.page)?'':'<button class="crumb" data-do="go">Мои игры</button>'
 return `<header class="heading bg-header"><div>${back}<h1 class="bg-header__title">${e(label)}</h1>${meta?'<p class="subtitle bg-header__meta">'+e(meta)+'</p>':''}</div><div class="inline">${actions}</div></header>`
}
export function gameLinks(g){
 const campaign=g.resultMode==='dungeon-campaign'
 const section=['journal','stats'].includes(ctx.page)||campaign&&ctx.page==='decks'?ctx.page:'game'
 const layout=matchLayout(g)
 const title=g.resultMode==='cyclades-journal'?'Запись партии':layout==='marble-auction'?'Аукцион':g.modules.includes('decks')||layout==='storybook'?'Стол':
  g.modules.includes('score-tracker')?'Трекер':'Матч'
 const views=campaign?[['game','Кампания','book'],['decks','Исследование','chest']]:[['game',title,'layers']]
 return [...views,['journal','Журнал','book'],['stats','Статистика','chart']].map(([page,label,icon])=>
  btn('go',label,icon,'',page+'/'+g.id,page===section?'aria-current="page"':'')).join('')
}
export function gameBar(g,{status='',actions='',date=''}={}){
 return `${btn('go','','back','icon game-navigation-home','','aria-label="Мои игры" title="Мои игры" data-home')}<strong class="game-navigation-title">${e(gameName(g))}</strong>
 ${status?`<div class="game-navigation-status">${status}</div>`:''}
 ${date}
 ${actions?`<div class="game-navigation-actions">${actions}</div>`:''}
 <div class="game-navigation-tools" aria-label="Утилиты игры">${gameTools(true)}</div>
 ${btn('gameSettings','','more','icon game-navigation-settings','','aria-label="Параметры игры" title="Параметры игры" aria-haspopup="dialog"')}`
}
export function banner(g){
 if(!visualStyle(g))return `<img class="banner" alt="" src="${src(g.cover)}">`
 return `<div class="banner artifact" aria-hidden="true">${mark(g,'banner-mark')}${g.visual.style==='archive'?'<span class="archive-stamp">'+e(themeCopy(g,'stamp','Секретно'))+'</span>':g.visual.style==='logbook'?'<span class="watch-entry">Вахта 03:15 · 48°N 31°W</span>':''}</div>`
}
export function thumbnail(card,g=ctx.game){
 const image=photo(card.photo)
 return image||!visualStyle(g)?`<img alt="" loading="lazy" src="${e(image||art(card,g))}">`:`<span class="thumb">${mark(g)}</span>`
}

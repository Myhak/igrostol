import {deckLinks,deckLayout,themedDeckTable,roundButton,roundNavigation} from './deck-table.js'
import {mark,visualStyle,copy as themeCopy} from './design.js'
import {act,undo,visits,current,cardFor,scale,select,setPlayers,createSession,adjustCounter,dangerLevels,setDanger,roundOptions,nextRound,turnRoundPage,chooseRoundCard,outerSeats} from '../engine/decks.js'
import {limit,setupRules,isPhysical} from '../engine/config.js'
import {collectionFor} from '../storage/index.js'
import {withSpawnLevels} from '../data/upgrades.js'
import {ctx,$,table,dialog,change,modal,confirmAction,guard,notify,on,btn,ib,e,i,players,photo,art,thumbnail,heading,banner,extras,field,check,submit,siteMenuButton,gameTools,select as dropdown,opt,namesList,takeDraftTimers} from './common.js'
import {deckSession as session,saveDeck as save,deckFeatures,exileHistory} from './deck-actions.js'
import {hasTableWidgets} from '../engine/widget-config.js'
import {widgetExpansions,readWidgetBoxes,deckWidgetSetup,syncWidgetSetup,newDeckWidgets,widgetPanels} from './table-widgets.js'
import {progressionBoxes} from '../engine/table-widgets.js'
import './deck-results.js'
const desc=d=>d.timing||({'turn-end':'Конец хода','round-end':'Конец раунда'}[d.scenario?.when]||d.scenario?.when)
const kind=c=>ctx.game.types[c.type]||c.type
const readyText=cards=>'Карт в выбранных колодах · '+cards.reduce((a,c)=>a+c.count,0)+'. Пустые колоды будут пропущены.'
function optionFields(rules){
 return rules.options.map(o=>{
  const hint=!o.available?'Доступно от '+o.minPlayers+' игроков.':o.required?'При таком составе дом участвует обязательно.':o.description
  return '<div class="rule">'+check(o.name,'options',o.id,o.enabled,!o.available||o.required?'disabled':'')+'<p class="muted">'+e(hint)+'</p></div>'
 }).join('')
}
function deckFields(rules,active){
 return rules.decks.map(d=>check(d.name+' · '+desc(d)+' · '+d.scenario.count,'active',d.id,active.includes(d.id))).join('')
}
function availableCards(g,expansions,active,samples,physical){
 return g.cards.filter(c=>active.includes(c.deck)&&['base',...expansions].includes(c.expansion)&&(!c.sample||samples)&&(!isPhysical(c)||physical))
}
function physicalHint(g,expansions,active,samples){
 const rows=availableCards(g,expansions,active,samples,true).filter(isPhysical)
 if(!rows.length)return ''
 return '<p class="muted">Карт без текста и фото · '+rows.length+'. Разложите физические карты по номерам в постоянном порядке или заполните эти номера в разделе «Управление → Карты».</p>'
}
export function setupDeck(g){
 const s=session()
 return heading(g,g.edition||'Настройка партии',btn('go','Карты','cards','','admin/'+g.id))+`
 <div class="split"><div class="stack">${banner(g)}<section class="panel stack"><h2>Состав партии</h2>
 <p>Карты с пометкой «Пример» содержат авторские эффекты. Свои карты и фотографии можно добавить в разделе «Управление».</p>
 ${s?btn('resume','Вернуться в партию','history'):''}</section></div>${setupDeckForm(g)}</div>`
}

function setupDeckForm(g,inDialog=false){
 const s=session(),catalog=new Map((ctx.defaults?.find(x=>x.id===g.id)?.cards||[]).map(c=>[c.id,c]))
 const mine=g.cards.some(c=>!c.sample&&!isPhysical(c)&&(!catalog.has(c.id)||c.photo||c.effectText!==catalog.get(c.id).effectText))
 const chosen=collectionFor(ctx.db,g)??s?.expansions?.filter(x=>x!=='base')??[]
 const levels=g.progression?.expansions||[]
 const level=levels.findLast(id=>s?.expansions?.includes(id))||levels.findLast(id=>chosen.includes(id))
 const ex=[...new Set([...chosen.filter(id=>!levels.includes(id)),...progressionBoxes(g,level)])]
 const n=Math.min(limit(g,ex),s?.players||Math.max(g.players.min,Math.min(4,g.players.max)))
 const rules=setupRules(g,n,ex,s?.setupOptions)
 const priorDecks=s?.availableDecks??s?.decks.map(d=>d.id)??[]
 const active=rules.decks.filter(d=>!priorDecks.includes(d.id)||s.decks.some(x=>x.id===d.id)).map(d=>d.id)
 const hint=physicalHint(g,ex,active,!mine)
 return ` <form id="deck-setup" class="panel stack"><h2>Новая партия</h2>
 ${field('Количество игроков','players',n,'number','required min="'+g.players.min+'" max="'+limit(g,ex)+'"')}
 ${g.progression?widgetExpansions(g,ex,level):extras(g,ex)}
 ${deckWidgetSetup(g,n,ex,s?.widgets)}
 ${(g.tableCounters||[]).filter(c=>c.setup).map(c=>field(c.name,'counter-'+c.id,c.start,'number',`required min="${c.min}" max="${c.max}"`)).join('')}
 ${g.tableCounters?.some(c=>c.id==='spawn-zones')?check('Повышать счётчик после «Новый раунд»','autoRound','yes',s?.autoRound!==false):''}
 ${g.resultMode==='outer-rim'?namesList()+dropdown('Цель славы','fameGoal',[8,10,12].map(goal=>opt(goal,goal,goal===(s?.fameGoal||10))).join(''))+
  '<div id="outer-seats">'+setupSeats(s,n)+'</div>':''}
 <div id="conditions" class="stack" aria-live="polite">${optionFields(rules)}</div>
 <h3>Активные колоды</h3><div id="active-decks" aria-live="polite">${deckFields(rules,active)}</div>
 ${g.cards.some(c=>c.sample)?check('Включить карты-примеры','samples','yes',!mine):''}
 <div id="physical" class="rule" ${hint?'':'hidden'}>${check('Использовать номера физических карт','physical','yes',true)}<div id="physical-hint">${hint}</div></div>
 <p class="muted">Для каждого хода или раунда открывайте карты по очереди. Счётчик под колодой показывает позицию в серии.</p><p id="available" class="muted" role="status">${readyText(availableCards(g,ex,active,!mine,true))}</p>
 ${s?'<p>Начало новой партии очистит текущую историю этой игры.</p>':''}
 ${inDialog?`<div class="modal-submit">${submit('Начать партию')}</div>`:submit('Начать партию')}</form>`
}
function setupSeats(s,count){
 const prior=s?outerSeats(s):[],seats=outerSeats({players:ctx.game.players.max,seats:prior})
 return seats.map((p,i)=>`<div class="seat" ${i<count?'':'hidden'}>${field('Цвет','color'+i,p.color,'color')}${field('Имя игрока '+(i+1),'seat'+i,p.name,'text','list="names" maxlength="80"')}</div>`).join('')
}
const setupSelections=new WeakMap()
function readSetup(form){
 const fd=new FormData(form),g=ctx.game,expansions=readWidgetBoxes(g,fd),players=Number(fd.get('players'))
 const preferences=setupSelections.get(form)||{options:new Map(),active:new Map()}
 for(const input of form.querySelectorAll('[name=options]:not(:disabled),[name=active]'))
  preferences[input.name].set(input.value,input.checked)
 setupSelections.set(form,preferences)
 const selected=[...preferences.options].filter(([,enabled])=>enabled).map(([id])=>id)
 const rules=setupRules(g,players,expansions,selected)
 const active=rules.decks.filter(d=>preferences.active.get(d.id)??true).map(d=>d.id)
 const cards=availableCards(g,expansions,active,fd.has('samples'),fd.has('physical'))
 const counterValues=Object.fromEntries((g.tableCounters||[]).filter(c=>c.setup).map(c=>[c.id,Number(fd.get('counter-'+c.id))]))
 const seats=Array.from({length:Math.max(0,Math.min(g.players.max,players||0))},(_,i)=>({name:fd.get('seat'+i),color:fd.get('color'+i)}))
 return {rules,expansions,players,active,cards,counterValues,samples:fd.has('samples'),fameGoal:Number(fd.get('fameGoal')),seats,autoRound:fd.has('autoRound')}
}
document.addEventListener('input',ev=>{
 const form=ev.target.closest('#deck-setup');if(!form)return
 const {rules,expansions,active,cards,samples}=readSetup(form),g=ctx.game
 form.elements.players.max=limit(g,expansions)
 if(ev.target.name==='players')form.querySelectorAll('#outer-seats .seat').forEach((row,i)=>row.hidden=i>=Number(form.elements.players.value))
 if(['extras','players','widget-level'].includes(ev.target.name))$('#conditions').innerHTML=optionFields(rules)
 if(['extras','players','options','widget-level'].includes(ev.target.name))$('#active-decks').innerHTML=deckFields(rules,active)
 if(hasTableWidgets(g))syncWidgetSetup(g,form,Number(form.elements.players.value),expansions)
 const hint=physicalHint(g,expansions,active,samples)
 $('#physical').hidden=!hint
 $('#physical-hint').innerHTML=hint
 $('#available').textContent=readyText(cards)
})
document.addEventListener('submit',guard(ev=>{
 if(ev.target.id!=='deck-setup')return
 ev.preventDefault()
 const {rules,expansions,players,active,cards,counterValues,fameGoal,seats,autoRound}=readSetup(ev.target),g=ctx.game
 const s=createSession({...g,cards},{players,expansions,active,setupOptions:rules.enabled,counterValues,fameGoal,seats})
 const widgets=newDeckWidgets(g,ev.target,players,expansions)
 s.decks=s.decks.filter(d=>d.pile.length)
 if(!s.decks.length)throw Error('В выбранных колодах нет карт. Включите примеры или добавьте свои карты.')
 s.selected=s.decks[0].id
 const start=()=>change(db=>{
  const timers=takeDraftTimers(db,g.id)
  db.sessions[g.id]={...s,boxLabels:g.expansions.filter(box=>expansions.includes(box.id)).map(box=>box.name),...(g.dangerTrack?{autoRound}:{}),...(timers?{timers}:{}),...(widgets?{widgets}:{})}
 },null,'Колоды перемешаны')
 return session()?confirmAction('Начать заново?','Текущая партия и история отмены будут удалены.','Начать',start):start()
}))
function details(c,choice,n,live=false,showChoices=false){
 const game=ctx.game
 if(game.dangerTrack)c=withSpawnLevels(c,ctx.defaults?.find(g=>g.id===game.id)?.cards||game.cards)
 if(isPhysical(c))return '<p class="effect">Разыграйте физическую карту № '+c.physicalNumber+'.</p>'
 const value=scale(c,n)
 const danger=session()?.danger||'blue'
 const levels=c.levels&&`<dl class="deck-table__levels" aria-label="Зомби по уровням опасности">${Object.entries(dangerLevels).map(([key,label])=>
  `<div ${key===danger?'aria-current="true"':''}><dt>${label}</dt><dd>${c.levels[key]}</dd></div>`).join('')}</dl>`
 return `${c.effectText?'<p class="effect">'+e(c.effectText)+'</p>':''}${value?'<div class="scale">'+players(n)+' → '+e(value)+'</div>':''}
 ${c.icon?`<div class="deck-table__symbols">${i(c.icon)}<b>+${e(c.modifier)}</b></div>`:''}
 ${c.tags?.length?`<p class="deck-table__tags">${c.tags.map(e).join(' · ')}</p>`:''}
 ${levels||((game.dangerTrack&&c.deck==='spawn')?'<p class="deck-table__tags">Для этой карты количество зомби по уровням не задано.</p>':'')}
 ${c.choices?`<div class="choices">${c.choices.map((v,k)=>live?`<button data-do="choose" data-k="${k}" aria-pressed="${choice===k}"><strong>${choice===k?'✓ ':''}${e(v.title)}</strong><span>${e(v.text)}</span></button>`:choice===k||showChoices?'<p><b>'+e(v.title)+'</b><br>'+e(v.text)+'</p>':'').join('')}${!live&&!showChoices&&choice==null?'Вариант не выбран':''}</div>`:''}`
}
function face(d,c,draws,effect){
 if(!c)return `<article class="face bg-card empty"><div class="ornament"></div>${mark(ctx.game,'empty-mark')||i(d.symbol,68)}<h2 class="bg-card__title">${e(d.name)}</h2></article>`
 const scan=photo(c.photo)
 return `<article class="face bg-card ${scan?'has-scan':''}" data-card-type="${e(c.type)}">${scan?`<button class="photo-button" data-do="zoom" data-k="${e(c.photo)}" aria-label="Увеличить фото"><img src="${e(scan)}" alt="Фото карты">${i('expand')}</button>`:visualStyle(ctx.game)?mark(ctx.game,'face-mark'):`<img class="art" src="${art(c)}" alt="">`}<div class="ornament"></div>
 <div class="badge bg-card__stamp">${i(d.symbol,18)}${e(themeCopy(ctx.game,'stamp',kind(c)))}${c.sample?' · Пример':''}</div>
 <div class="copy bg-card__body"><h2 class="bg-card__title">${e(c.name)}</h2><div class="divider"><b></b></div>${effect}</div>
 <footer class="bg-card__footer"><span>${e(d.name)}</span><span>${e(themeCopy(ctx.game,'entry','Карта'))} ${String(draws).padStart(2,'0')}</span></footer></article>`

}
function row(v,k){
 const c=cardFor(session(),v.key)
 return `<button class="row" data-do="visit" data-k="${k}">${thumbnail(c)}<span><strong>${e(c.name)}</strong><small>${e(v.choice!=null?'Выбор · '+c.choices[v.choice].title:kind(c))}${v.discarded?'':' · '+e(v.destination?actionNames[v.destination]:'На столе')}</small></span>${i('right',18)}</button>`
}
export function deckScreen(g){
 const s=session(),layout=deckLayout(g)
 if(!s)return layout?themedDeckTable(g,null,null,null,0,''):setupDeck(g)
 const d=current(s),sheet=s.roundSheet
 const c=cardFor(s,sheet?sheet.cards[sheet.index].key:d.open)
 const live=!sheet||!sheet.cards.slice(sheet.index+1).some(page=>page.deck===d.id)
 const log=visits(s),draws=log.filter(v=>v.deck===d.id).length
 const recent=log.map((v,k)=>({v,k})).filter(x=>x.v.discarded).slice(0,5)
 const effect=c?details(c,sheet?.cards[sheet.index].choice??(live?d.choice:null),s.players,true,Boolean(sheet)):''
 if(layout)return themedDeckTable(g,s,d,c,draws,effect,recent.map(({v,k})=>row(v,k)).join(''))
 const drawLabel=themeCopy(g,'draw',g.visual?.draw||'Открыть карту')
 const nextLabel=themeCopy(g,'next','Сбросить и открыть следующую')
 const logLabel=themeCopy(g,'log','Последние карты')
 const blankLog=themeCopy(g,'emptyLog','Здесь появятся сброшенные карты.')
 const n=d.scenario?.count||1
 return heading(g,s.widgets?players(s.players):'',(s.widgets?'':btn('count',players(s.players),'users'))+ib('deckMenu','more','Параметры партии'))+`
 <div class="layout"><section class="play"><div aria-live="polite">${face(d,c,draws,effect)}</div>
 ${sheet?roundNavigation(s):`<div class="actions">${btn(c?'next':'draw',c?nextLabel:drawLabel,'draw','primary','','data-focus="primaryCard" '+(c?'title="Сбросить карту и открыть следующую"':''))}${btn('discard','Только сбросить','discard','secondary','',c?'':'disabled')}${btn('undo','Отменить','undo','secondary','',s.history.length?'':'disabled')}</div>`}</section>
 <section class="panel decks bg-tracker${s.widgets?' deck-table__ledger':''}"><div class="panel-head"><h2>${i('layers')}${e(themeCopy(g,'decks','Колоды'))}</h2>${ib('mix','shuffle','Перемешать')}</div>
 ${roundButton(g,s)}${deckFeatures(g,s)}
 <div class="deck-list">${s.decks.map(x=>`<button class="deck" data-do="switch" data-k="${e(x.id)}" aria-pressed="${x.id===d.id}"><span class="back ${e(x.tone)}"><span>${i(x.symbol,30)}</span></span><span class="deck-info"><strong>${e(x.name)}</strong><span class="counts"><span>Колода <b class="bg-tracker__value">${x.pile.length}</b></span><em></em><span>Сброс <b class="bg-tracker__value">${x.discard.length}</b></span></span></span><span class="radio"></span></button>`).join('')}</div>
 <div class="timing">${i('info',17)}${e(desc(d))} · ${n===1?'1 карта':'Карта '+(draws?(draws-1)%n+1:0)+' из '+e(n)}</div>${widgetPanels(g,s,'ledger')}</section>
 <section class="panel recent bg-log"><div class="panel-head"><h2 class="bg-log__title">${i('history')}${e(logLabel)}</h2>${btn('visits','Все','','link')}</div>${recent.map(({v,k})=>row(v,k)).join('')||'<p class="muted">'+e(blankLog)+'</p>'}</section></div>
 <div class="stack">${widgetPanels(g,s)}</div>`
}
function move(type,index){
 const s=session()
 if(type==='choose'&&s.roundSheet){const next=chooseRoundCard(s,index);if(next!==s)return save(next);return}
 if(type==='choose'&&current(s).choice===index)return
 const next=act(s,{type,index})
 return save(next,next.history.at(-1).events.some(x=>x.kind==='shuffle')?'Колода перемешана':'')
}
const actionNames={draw:'Открыта карта',discard:'Сброс',choose:'Выбор','choose-round':'Выбор в листе раунда',shuffle:'Колода перемешана',round:'Новый раунд',counter:'Счётчик',danger:'Опасность',
 peek:'Подсмотрены карты','put-top':'Возврат наверх','put-bottom':'Возврат под низ',exile:'Изъята из партии',restore:'Возврат изъятой карты',pick:'Вытяжка на выбор'}
const locations={top:'наверх',bottom:'под низ',discard:'в сброс'}
function undoMessage(s){
 const last=s.history.at(-1),event=last.events.at(-1),card=cardFor(s,event?.key)
 const detail=last.label||event?.label||actionNames[last.command]||'Переход к следующей карте'
 return 'Отмена · '+detail+(card&&last.command!=='round'?' · '+card.name:'')
}
function history(log=false,exiles=false){
 const s=session()
 const deckName=id=>s.decks.find(d=>d.id===id).name
 const rows=exiles?exileHistory(s):log?s.history.slice().reverse().map(x=>'<div class="log"><b>'+e(x.label||(x.command==='round'?'Новый раунд':deckName(x.deck)))+'</b>'+x.events.map(v=>{
  if(v.kind==='counter'||v.kind==='danger')return '<div>'+e((v.label||'Опасность')+' · '+v.value)+'</div>'
  const c=cardFor(s,v.key)
  const extra=v.kind==='peek'?v.cards.map(row=>cardFor(s,row.key).name+' → '+locations[row.destination]).join(' · '):
   v.kind==='pick'?v.keys.filter(k=>k!==v.key).map(k=>cardFor(s,k).name+' → '+locations[v.destination]).join(' · '):v.destination?locations[v.destination]:''
  return '<div>'+(v.deck?e(deckName(v.deck))+' · ':'')+e(actionNames[v.kind]||v.kind)+(c?' · '+e(c.name):'')+(extra?' · '+e(extra):'')+(v.choice!=null&&c?.choices?.[v.choice]?' · '+e(c.choices[v.choice].title):'')+'</div>'
 }).join('')+'</div>').join(''):visits(s).map(row).join('')
 modal(themeCopy(ctx.game,'log','История партии'),'<div class="tabs">'+btn('visits','Карты','','','',!log&&!exiles?'aria-pressed="true"':'')+btn('events','Действия','','','',log?'aria-pressed="true"':'')+btn('exiles','Изъятые','','','',exiles?'aria-pressed="true"':'')+'</div>'+(rows||'Пока нет действий'))
}
on({
 resume:()=>ctx.render(),switch:k=>{
  const s=session(),switchTo=()=>save(select(s,k))
  if(s.roundSheet)return confirmAction('Выйти из листа раунда?','Открытые карты и их история сохранятся.','Перейти к колоде',switchTo)
  return switchTo()
 },draw:()=>move('draw'),next:()=>move('next'),discard:()=>move('discard'),choose:k=>move('choose',+k),
 undo:()=>{const s=session();if(s?.history.length)return save(undo(s),undoMessage(s))},
 mix:()=>confirmAction('Перемешать колоду?',current(session()).name+'. Открытая карта останется на столе.','Перемешать',()=>move('shuffle')),
 count:()=>{const s=session();modal('Количество игроков',field('Участники','count',s.players,'number','required min="'+s.limits.min+'" max="'+s.limits.max+'"')+submit('Применить'),fd=>save(setPlayers(s,+fd.get('count'))))},
 deckMenu:()=>modal('Параметры партии',siteMenuButton()+btn('visits','История партии','history')+btn('pickDeck','Колоды','layers')+btn('mix','Перемешать колоду','shuffle')+
  roundButton(ctx.game,session())+gameTools(true)+(document.fullscreenEnabled?btn('full','Полный экран','expand'):'')+
  btn('setup','Новая партия','plus')+btn('go','Редактор карт','edit','','admin/'+ctx.id)+btn('endDeck','Завершить партию')+
  '<p class="muted">Отмена доступна жестом вправо по карте или сочетанием Ctrl + Z (⌘ + Z). Изменения карт применяются в следующей партии.</p>'),
 setup:()=>{
  if(deckLayout(ctx.game))return modal('Настройка партии',setupDeckForm(ctx.game,true),null,{guardEdits:true,returnTo:dialog.open})
  dialog.close()
  table.innerHTML=setupDeck(ctx.game)
 },
 pickDeck:()=>modal(themeCopy(ctx.game,'decks','Колоды'),deckLinks(session(),ctx.game),null,{returnTo:dialog.open}),
 newRound:()=>{
  const phases=roundOptions(session())
  if(phases.length===1)return ctx.actions.startRound(phases[0].phase)
  if(phases.length)return modal('Новый раунд',phases.map(({phase,label,decks})=>
   `<div class="log">${btn('startRound',label,'draw','',phase)}<small>${e(decks.join(' · '))}</small></div>`).join(''))
 },
 startRound:phase=>{
  const round=phase==='westeros'?ctx.game.tableCounters?.find(c=>c.id==='round'):undefined
  return save(nextRound(session(),phase,round))
 },
 roundPage:async direction=>{
  await save(turnRoundPage(session(),Number(direction)))
  ;($('[data-do="roundPage"][data-k="'+direction+'"]:not(:disabled)')||$('[data-do="endRoundSheet"]'))?.focus?.({preventScroll:true})
 },
 endRoundSheet:()=>save(select(session(),session().selected)),
 tableCounter:async key=>{
  const [id,direction]=key.split(':'),def=ctx.game.tableCounters.find(c=>c.id===id)
  if(!def)return
  const s=session(),next=adjustCounter(s,def,Number(direction))
  if(next===s)return
  await save(next)
  const previous=$('[data-do="tableCounter"][data-k="'+id+':'+direction+'"]:not(:disabled)')
  ;(previous||$('[data-do="tableCounter"][data-k="'+id+':'+(-direction)+'"]:not(:disabled)'))?.focus?.({preventScroll:true})
 },
 deckDanger:level=>{
  const s=session(),next=setDanger(s,level)
  if(next!==s)return save(next).then(()=>$('[name="deck-danger"]')?.focus?.({preventScroll:true}))
 },
 visits:()=>history(),events:()=>history(true),exiles:()=>history(false,true),visit:k=>{const v=visits(session())[k],c=cardFor(session(),v.key);const image=photo(c.photo)||(!visualStyle(ctx.game)?art(c):'');modal(c.name,(image?'<img class="scan" src="'+e(image)+'" alt="">':'')+details(c,v.choice,v.discarded?v.players:session().players)+btn('visits','Вся история'))}
})
document.addEventListener('change',guard(ev=>{
 if(ev.target.name==='deck-danger')return ctx.actions.deckDanger(ev.target.value)
}))
let start
table.addEventListener('touchstart',ev=>{start=ev.touches.length===1&&ev.target.closest('.face')&&!ev.target.closest('button')?ev.touches[0]:null},{passive:true})
table.addEventListener('touchend',guard(ev=>{const t=ev.changedTouches[0],a=start;start=null;if(a&&t.clientX-a.clientX>95&&Math.abs(t.clientY-a.clientY)<48)return ctx.actions.undo()}),{passive:true})
document.addEventListener('keydown',guard(ev=>{if($('.face')&&!dialog.open&&(ev.ctrlKey||ev.metaKey)&&!ev.shiftKey&&ev.code==='KeyZ'){ev.preventDefault();return ctx.actions.undo()}}))

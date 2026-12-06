import {referenceDecks,referenceLayout,referenceTable} from './reference-deck.js'
import {mark,visualStyle,copy as themeCopy} from './design.js'
import {act,undo,visits,current,cardFor,scale,select,setPlayers,createSession} from '../engine/decks.js'
import {limit,setupRules,isPhysical} from '../engine/config.js'
import {ctx,$,table,dialog,change,modal,confirmAction,guard,notify,on,btn,ib,e,i,players,photo,art,thumbnail,heading,banner,extras,field,check,submit} from './common.js'
const session=()=>ctx.db.sessions[ctx.id]
const save=(s,msg)=>change(db=>db.sessions[ctx.id]=s,null,msg)
const desc=d=>d.timing||({'turn-end':'Конец хода','round-end':'Конец раунда'}[d.scenario?.when]||d.scenario?.when)
const kind=c=>ctx.game.types[c.type]||c.type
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

function setupDeckForm(g){
 const s=session(),mine=g.cards.some(c=>!c.sample&&!c.physicalNumber)
 const n=s?.players||Math.max(g.players.min,Math.min(4,g.players.max)),ex=s?.expansions?.filter(x=>x!=='base')||[]
 const rules=setupRules(g,n,ex,s?.setupOptions)
 const active=rules.decks.filter(d=>!s||s.decks.some(x=>x.id===d.id)||d.requiresOption&&!s.setupOptions?.includes(d.requiresOption)).map(d=>d.id)
 const hint=physicalHint(g,ex,active,!mine)
 return ` <form id="deck-setup" class="panel stack"><h2>Новая партия</h2>
 ${field('Количество игроков','players',n,'number','required min="'+g.players.min+'" max="'+limit(g,ex)+'"')}
 ${extras(g,ex)}
 <div id="conditions" class="stack" aria-live="polite">${optionFields(rules)}</div>
 <h3>Активные колоды</h3><div id="active-decks" aria-live="polite">${deckFields(rules,active)}</div>
 ${g.cards.some(c=>c.sample)?check('Включить карты-примеры','samples','yes',!mine):''}
 <div id="physical" class="rule" ${hint?'':'hidden'}>${check('Использовать номера физических карт','physical','yes',true)}<div id="physical-hint">${hint}</div></div>
 <p class="muted">Для каждого хода или раунда открывайте карты по очереди. Счётчик под колодой показывает позицию в серии.</p><p id="available" class="muted">Пустые колоды будут пропущены. Остальные перемешаются.</p>
 ${s?'<p>Начало новой партии очистит текущую историю этой игры.</p>':''}
 ${submit('Начать партию')}</form>`
}
function readSetup(form){
 const fd=new FormData(form),g=ctx.game,expansions=fd.getAll('extras'),players=Number(fd.get('players'))
 const selected=[...form.querySelectorAll('[name=options]:checked')].map(input=>input.value)
 const rules=setupRules(g,players,expansions,selected)
 const previous=new Map([...form.querySelectorAll('[name=active]')].map(input=>[input.value,input.checked]))
 const active=rules.decks.filter(d=>previous.get(d.id)??true).map(d=>d.id)
 const cards=availableCards(g,expansions,active,fd.has('samples'),fd.has('physical'))
 return {rules,expansions,players,active,cards,samples:fd.has('samples')}
}
document.addEventListener('input',ev=>{
 const form=ev.target.closest('#deck-setup');if(!form)return
 const {rules,expansions,active,cards,samples}=readSetup(form),g=ctx.game
 form.elements.players.max=limit(g,expansions)
 if(['extras','players'].includes(ev.target.name))$('#conditions').innerHTML=optionFields(rules)
 if(['extras','players','options'].includes(ev.target.name))$('#active-decks').innerHTML=deckFields(rules,active)
 const hint=physicalHint(g,expansions,active,samples)
 $('#physical').hidden=!hint
 $('#physical-hint').innerHTML=hint
 $('#available').textContent='Карт в выбранных колодах · '+cards.reduce((a,c)=>a+c.count,0)+'. Пустые колоды будут пропущены.'
})
document.addEventListener('submit',guard(ev=>{
 if(ev.target.id!=='deck-setup')return
 ev.preventDefault()
 const {rules,expansions,players,active,cards}=readSetup(ev.target)
 const s=createSession({...ctx.game,cards},{players,expansions,active,setupOptions:rules.enabled})
 s.decks=s.decks.filter(d=>d.pile.length)
 if(!s.decks.length)throw Error('В выбранных колодах нет карт. Включите примеры или добавьте свои карты.')
 s.selected=s.decks[0].id
 const start=()=>save(s,'Колоды перемешаны')
 return session()?confirmAction('Начать заново?','Текущая партия и история отмены будут удалены.','Начать',start):start()
}))
function details(c,choice,n,live=false){
 if(isPhysical(c))return '<p class="effect">Разыграйте физическую карту № '+c.physicalNumber+'.</p>'
 const value=scale(c,n)
 return `${c.effectText?'<p class="effect">'+e(c.effectText)+'</p>':''}${value?'<div class="scale">'+players(n)+' → '+e(value)+'</div>':''}
 ${c.choices?`<div class="choices">${c.choices.map((v,k)=>live?`<button data-do="choose" data-k="${k}" aria-pressed="${choice===k}"><strong>${choice===k?'✓ ':''}${e(v.title)}</strong><span>${e(v.text)}</span></button>`:choice===k?'<p><b>'+e(v.title)+'</b><br>'+e(v.text)+'</p>':'').join('')}${!live&&choice==null?'Вариант не выбран':''}</div>`:''}`
}
function face(d,c,draws){
 if(!c)return `<article class="face bg-card empty"><div class="ornament"></div>${mark(ctx.game,'empty-mark')||i(d.symbol,68)}<h2 class="bg-card__title">${e(d.name)}</h2></article>`
 const scan=photo(c.photo)
 return `<article class="face bg-card ${scan?'has-scan':''}" data-card-type="${e(c.type)}">${scan?`<button class="photo-button" data-do="zoom" data-k="${e(c.photo)}" aria-label="Увеличить фото"><img src="${e(scan)}" alt="Фото карты">${i('expand')}</button>`:visualStyle(ctx.game)?mark(ctx.game,'face-mark'):`<img class="art" src="${art(c)}" alt="">`}<div class="ornament"></div>
 <div class="badge bg-card__stamp">${i(d.symbol,18)}${e(themeCopy(ctx.game,'stamp',kind(c)))}${c.sample?' · Пример':''}</div>
 <div class="copy bg-card__body"><h2 class="bg-card__title">${e(c.name)}</h2><div class="divider"><b></b></div>${details(c,d.choice,session().players,true)}</div>
 <footer class="bg-card__footer"><span>${e(d.name)}</span><span>${e(themeCopy(ctx.game,'entry','Карта'))} ${String(draws).padStart(2,'0')}</span></footer></article>`

}
function row(v,k){
 const c=cardFor(session(),v.key)
 return `<button class="row" data-do="visit" data-k="${k}">${thumbnail(c)}<span><strong>${e(c.name)}</strong><small>${e(v.choice!=null?'Выбор · '+c.choices[v.choice].title:kind(c))}${v.discarded?'':' · На столе'}</small></span>${i('right',18)}</button>`
}
export function deckScreen(g){
 const ref=referenceLayout(g)
 if(ref){
  const s=session()
  if(!s)return referenceTable(g,null,null,null,0,'')
  const d=current(s),c=cardFor(s,d.open)
  const draws=s.history.filter(x=>x.deck===d.id&&x.events.some(v=>v.kind==='draw')).length
  return referenceTable(g,s,d,c,draws,c?details(c,d.choice,s.players,true):'')
 }
 if(!session())return setupDeck(g)
 const s=session(),d=current(s),c=cardFor(s,d.open),recent=visits(s).map((v,k)=>({v,k})).filter(x=>x.v.discarded).slice(0,5)
 const drawLabel=themeCopy(g,'draw',g.visual?.draw||'Открыть карту')
 const nextLabel=themeCopy(g,'next','Сбросить и открыть следующую')
 const logLabel=themeCopy(g,'log','Последние карты')
 const blankLog=themeCopy(g,'emptyLog','Здесь появятся сброшенные карты.')
 const n=d.scenario?.count||1,draws=s.history.filter(x=>x.deck===d.id&&x.events.some(v=>v.kind==='draw')).length
 return heading(g,'',btn('count',players(s.players),'users')+ib('deckMenu','more','Параметры партии'))+`
 <div class="layout"><section class="play"><div aria-live="polite">${face(d,c,draws)}</div>
 <div class="actions">${btn(c?'next':'draw',c?nextLabel:drawLabel,'draw','primary','',c?'title="Сбросить карту и открыть следующую"':'')}${btn('discard','Только сбросить','discard','secondary','',c?'':'disabled')}${btn('undo','Отменить','undo','secondary','',s.history.length?'':'disabled')}</div></section>
 <section class="panel decks bg-tracker"><div class="panel-head"><h2>${i('layers')}${e(themeCopy(g,'decks','Колоды'))}</h2>${ib('mix','shuffle','Перемешать')}</div>
 <div class="deck-list">${s.decks.map(x=>`<button class="deck" data-do="switch" data-k="${e(x.id)}" aria-pressed="${x.id===d.id}"><span class="back ${e(x.tone)}"><span>${i(x.symbol,30)}</span></span><span class="deck-info"><strong>${e(x.name)}</strong><span class="counts"><span>Колода <b class="bg-tracker__value">${x.pile.length}</b></span><em></em><span>Сброс <b class="bg-tracker__value">${x.discard.length}</b></span></span></span><span class="radio"></span></button>`).join('')}</div>
 <div class="timing">${i('info',17)}${e(desc(d))} · ${n===1?'1 карта':'Карта '+(draws?(draws-1)%n+1:0)+' из '+e(n)}</div></section>
 <section class="panel recent bg-log"><div class="panel-head"><h2 class="bg-log__title">${i('history')}${e(logLabel)}</h2>${btn('visits','Все','','link')}</div>${recent.map(({v,k})=>row(v,k)).join('')||'<p class="muted">'+e(blankLog)+'</p>'}</section></div>`
}
function move(type,index){
 const s=session()
 if(type==='choose'&&current(s).choice===index)return
 const next=act(s,{type,index})
 return save(next,next.history.at(-1).events.some(x=>x.kind==='shuffle')?'Колода перемешана':'')
}
function history(log=false){
 const s=session(),names={draw:'Открыта карта',discard:'Сброс',choose:'Выбор',shuffle:'Колода перемешана'}
 const rows=log?s.history.slice().reverse().map(x=>'<div class="log"><b>'+e(s.decks.find(d=>d.id===x.deck).name)+'</b>'+x.events.map(v=>{
  const c=cardFor(s,v.key)
  return '<div>'+names[v.kind]+(c?' · '+e(c.name):'')+(v.kind==='choose'?' · '+e(c.choices[v.choice].title):'')+'</div>'
 }).join('')+'</div>').join(''):visits(s).map(row).join('')
 modal(themeCopy(ctx.game,'log','История партии'),'<div class="tabs">'+btn('visits','Карты','','','',!log?'aria-pressed="true"':'')+btn('events','Действия','','','',log?'aria-pressed="true"':'')+'</div>'+(rows||'Пока нет действий'))
}
on({
 resume:()=>ctx.render(),switch:k=>save(select(session(),k)),draw:()=>move('draw'),next:()=>move('next'),discard:()=>move('discard'),choose:k=>move('choose',+k),
 undo:()=>session()?.history.length&&save(undo(session()),'Действие отменено'),
 mix:()=>confirmAction('Перемешать колоду?',current(session()).name+'. Открытая карта останется на столе.','Перемешать',()=>move('shuffle')),
 count:()=>{const s=session();modal('Количество игроков',field('Участники','count',s.players,'number','required min="'+s.limits.min+'" max="'+s.limits.max+'"')+submit('Применить'),fd=>save(setPlayers(s,+fd.get('count'))))},
 deckMenu:()=>modal('Параметры партии',btn('visits','История партии','history')+btn('mix','Перемешать колоду','shuffle')+(document.fullscreenEnabled?btn('full','Полный экран','expand'):'')+btn('setup','Новая партия','plus')+btn('go','Редактор карт','edit','','admin/'+ctx.id)+btn('endDeck','Завершить партию')+'<p class="muted">Отмена доступна жестом вправо по карте или сочетанием Ctrl + Z (⌘ + Z). Изменения карт применяются в следующей партии.</p>'),
 setup:()=>{
  if(referenceLayout(ctx.game))return modal('Настройка партии',setupDeckForm(ctx.game))
  dialog.close()
  table.innerHTML=setupDeck(ctx.game)
 },
 referenceDecks:()=>modal(themeCopy(ctx.game,'decks','Колоды'),referenceDecks(session())),
 endDeck:()=>confirmAction('Завершить партию?','Стопки и история отмены этой партии будут удалены. Карты в редакторе сохранятся.','Завершить',()=>change(db=>delete db.sessions[ctx.id],'')),
 visits:()=>history(),events:()=>history(true),visit:k=>{const v=visits(session())[k],c=cardFor(session(),v.key);const image=photo(c.photo)||(!visualStyle(ctx.game)?art(c):'');modal(c.name,(image?'<img class="scan" src="'+e(image)+'" alt="">':'')+details(c,v.choice,v.discarded?v.players:session().players)+btn('visits','Вся история'))}
})
let start
table.addEventListener('touchstart',ev=>{start=ev.touches.length===1&&ev.target.closest('.face')&&!ev.target.closest('button')?ev.touches[0]:null},{passive:true})
table.addEventListener('touchend',guard(ev=>{const t=ev.changedTouches[0],a=start;start=null;if(a&&t.clientX-a.clientX>95&&Math.abs(t.clientY-a.clientY)<48)return ctx.actions.undo()}),{passive:true})
document.addEventListener('keydown',guard(ev=>{if($('.face')&&!dialog.open&&(ev.ctrlKey||ev.metaKey)&&!ev.shiftKey&&ev.code==='KeyZ'){ev.preventDefault();return ctx.actions.undo()}}))

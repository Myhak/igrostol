import {act,undo,visits,current,cardFor,scale,select,setPlayers,createSession} from '../engine/decks.js'
import {limit} from '../engine/config.js'
import {ctx,$,table,dialog,change,modal,confirmAction,guard,notify,on,btn,ib,e,i,players,photo,art,heading,banner,extras,field,check,submit} from './common.js'
const session=()=>ctx.db.sessions[ctx.id]
const save=(s,msg)=>change(db=>db.sessions[ctx.id]=s,null,msg)
const desc=d=>d.timing||({'turn-end':'Конец хода','round-end':'Конец раунда'}[d.scenario?.when]||d.scenario?.when)
const kind=c=>ctx.game.types[c.type]||c.type
export function setupDeck(g){
 const s=session(),mine=g.cards.some(c=>!c.sample)
 return heading(g,g.edition||'Настройка партии',btn('go','Карты','cards','','admin/'+g.id))+`
 <div class="split"><div class="stack">${banner(g)}<section class="panel stack"><h2>Состав партии</h2>
 <p>Карты с пометкой «Пример» содержат авторские эффекты. Свои карты и фотографии можно добавить в разделе «Управление».</p>
 ${s?btn('resume','Вернуться в партию','history'):''}</section></div>
 <form id="deck-setup" class="panel stack"><h2>Новая партия</h2>
 ${field('Количество игроков','players',s?.players||Math.max(g.players.min,Math.min(4,g.players.max)),'number','required min="'+g.players.min+'" max="'+limit(g,s?.expansions)+'"')}
 ${extras(g,s?.expansions?.filter(x=>x!=='base'))}
 <h3>Активные колоды</h3>${g.decks.map(d=>check(d.name+' · '+desc(d)+' · '+d.scenario.count,'active',d.id,s?s.decks.some(x=>x.id===d.id):true)).join('')}
 ${g.cards.some(c=>c.sample)?check('Включить карты-примеры','samples','yes',!mine):''}
 <p class="muted">Для каждого хода или раунда открывайте карты по очереди. Счётчик под колодой показывает позицию в серии.</p><p id="available" class="muted">Пустые колоды будут пропущены. Остальные перемешаются.</p>
 ${s?'<p>Начало новой партии очистит текущую историю этой игры.</p>':''}
 ${submit('Начать партию')}</form></div>`
}
document.addEventListener('input',ev=>{
 const form=ev.target.closest('#deck-setup');if(!form)return
 const fd=new FormData(form),g=ctx.game
 form.elements.players.max=limit(g,fd.getAll('extras'))
 const cards=g.cards.filter(c=>fd.getAll('active').includes(c.deck)&&['base',...fd.getAll('extras')].includes(c.expansion)&&(!c.sample||fd.has('samples')))
 $('#available').textContent='Карт в выбранных колодах · '+cards.reduce((a,c)=>a+c.count,0)+'. Пустые колоды будут пропущены.'
})
document.addEventListener('submit',guard(ev=>{
 if(ev.target.id!=='deck-setup')return
 ev.preventDefault()
 const fd=new FormData(ev.target),g=ctx.game,expansions=fd.getAll('extras'),active=fd.getAll('active')
 const s=createSession({...g,players:{...g.players,max:limit(g,expansions)},cards:g.cards.filter(c=>!c.sample||fd.has('samples'))},{players:Number(fd.get('players')),expansions,active})
 s.decks=s.decks.filter(d=>d.pile.length)
 if(!s.decks.length)throw Error('В выбранных колодах нет карт. Включите примеры или добавьте свои карты.')
 s.selected=s.decks[0].id
 const start=()=>save(s,'Колоды перемешаны')
 return session()?confirmAction('Начать заново?','Текущая партия и история отмены будут удалены.','Начать',start):start()
}))
function details(c,choice,n,live=false){
 const value=scale(c,n)
 return `${c.effectText?'<p class="effect">'+e(c.effectText)+'</p>':''}${value?'<div class="scale">'+players(n)+' → '+e(value)+'</div>':''}
 ${c.choices?`<div class="choices">${c.choices.map((v,k)=>live?`<button data-do="choose" data-k="${k}" aria-pressed="${choice===k}"><strong>${choice===k?'✓ ':''}${e(v.title)}</strong><span>${e(v.text)}</span></button>`:choice===k?'<p><b>'+e(v.title)+'</b><br>'+e(v.text)+'</p>':'').join('')}${!live&&choice==null?'Вариант не выбран':''}</div>`:''}`
}
function face(d,c){
 if(!c)return `<article class="face empty"><div class="ornament"></div>${i(d.symbol,68)}<h2>${e(d.name)}</h2><p>Откройте следующую карту</p></article>`
 const scan=photo(c.photo)
 return `<article class="face ${scan?'has-scan':''}">${scan?`<button class="photo-button" data-do="zoom" data-k="${e(c.photo)}" aria-label="Увеличить фото"><img src="${e(scan)}" alt="Фото карты">${i('expand')}</button>`:`<img class="art" src="${art(c)}" alt="">`}<div class="ornament"></div>
 <div class="badge">${i(d.symbol,18)}${e(kind(c))}${c.sample?' · Пример':''}</div>
 <div class="copy"><h2>${e(c.name)}</h2><div class="divider"><b></b></div>${details(c,d.choice,session().players,true)}</div></article>`
}
function row(v,k){
 const c=cardFor(session(),v.key)
 return `<button class="row" data-do="visit" data-k="${k}"><img src="${e(art(c))}" alt=""><span><strong>${e(c.name)}</strong><small>${e(v.choice!=null?'Выбор · '+c.choices[v.choice].title:kind(c))}${v.discarded?'':' · На столе'}</small></span>${i('right',18)}</button>`
}
export function deckScreen(g){
 const s=session(),d=current(s),c=cardFor(s,d.open),recent=visits(s).map((v,k)=>({v,k})).filter(x=>x.v.discarded).slice(0,5)
 const n=d.scenario?.count||1,draws=s.history.filter(x=>x.deck===d.id&&x.events.some(v=>v.kind==='draw')).length
 return heading(g,'',btn('count',players(s.players),'users')+ib('deckMenu','more','Параметры партии'))+`
 <div class="layout"><section class="play"><div aria-live="polite">${face(d,c)}</div>
 <div class="actions">${btn(c?'next':'draw',c?'Сбросить и тянуть следующую':'Тянуть карту','draw','primary')}${btn('discard','Только сбросить','discard','secondary','',c?'':'disabled')}${btn('undo','Отменить','undo','secondary','',s.history.length?'':'disabled')}</div></section>
 <section class="panel decks"><div class="panel-head"><h2>${i('layers')}Колоды</h2>${ib('mix','shuffle','Перемешать')}</div>
 <div class="deck-list">${s.decks.map(x=>`<button class="deck" data-do="switch" data-k="${e(x.id)}" aria-pressed="${x.id===d.id}"><span class="back ${e(x.tone)}"><span>${i(x.symbol,30)}</span></span><span class="deck-info"><strong>${e(x.name)}</strong><span class="counts"><span>Колода <b>${x.pile.length}</b></span><em></em><span>Сброс <b>${x.discard.length}</b></span></span></span><span class="radio"></span></button>`).join('')}</div>
 <div class="timing">${i('info',17)}${e(desc(d))} · ${n===1?'1 карта':'Карта '+(draws?(draws-1)%n+1:0)+' из '+e(n)}</div></section>
 <section class="panel recent"><div class="panel-head"><h2>${i('history')}Последние карты</h2>${btn('visits','Все','','link')}</div>${recent.map(({v,k})=>row(v,k)).join('')||'<p class="muted">Здесь появятся сброшенные карты.</p>'}</section></div>`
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
 modal('История партии','<div class="tabs">'+btn('visits','Карты','','','',!log?'aria-pressed="true"':'')+btn('events','Действия','','','',log?'aria-pressed="true"':'')+'</div>'+(rows||'Пока нет действий'))
}
on({
 resume:()=>ctx.render(),switch:k=>save(select(session(),k)),draw:()=>move('draw'),next:()=>move('next'),discard:()=>move('discard'),choose:k=>move('choose',+k),
 undo:()=>session()?.history.length&&save(undo(session()),'Действие отменено'),
 mix:()=>confirmAction('Перемешать колоду?',current(session()).name+'. Открытая карта останется на столе.','Перемешать',()=>move('shuffle')),
 count:()=>{const s=session();modal('Количество игроков',field('Участники','count',s.players,'number','required min="'+s.limits.min+'" max="'+s.limits.max+'"')+submit('Применить'),fd=>save(setPlayers(s,+fd.get('count'))))},
 deckMenu:()=>modal('Параметры партии',btn('visits','История партии','history')+btn('mix','Перемешать колоду','shuffle')+btn('setup','Новая партия','plus')+btn('go','Редактор карт','edit','','admin/'+ctx.id)+btn('endDeck','Завершить партию')+'<p class="muted">Отмена доступна жестом вправо по карте или сочетанием Ctrl + Z (⌘ + Z). Изменения карт применяются в следующей партии.</p>'),
 setup:()=>{dialog.close();table.innerHTML=setupDeck(ctx.game)},
 endDeck:()=>confirmAction('Завершить партию?','Стопки и история отмены этой партии будут удалены. Карты в редакторе сохранятся.','Завершить',()=>change(db=>delete db.sessions[ctx.id],'')),
 visits:()=>history(),events:()=>history(true),visit:k=>{const v=visits(session())[k],c=cardFor(session(),v.key);modal(c.name,'<img class="scan" src="'+e(art(c))+'" alt="">'+details(c,v.choice,v.discarded?v.players:session().players)+btn('visits','Вся история'))}
})
let start
table.addEventListener('touchstart',ev=>{start=ev.touches.length===1&&ev.target.closest('.face')&&!ev.target.closest('button')?ev.touches[0]:null},{passive:true})
table.addEventListener('touchend',guard(ev=>{const t=ev.changedTouches[0],a=start;start=null;if(a&&t.clientX-a.clientX>95&&Math.abs(t.clientY-a.clientY)<48)return ctx.actions.undo()}),{passive:true})
document.addEventListener('keydown',guard(ev=>{if($('.face')&&!dialog.open&&(ev.ctrlKey||ev.metaKey)&&!ev.shiftKey&&ev.code==='KeyZ'){ev.preventDefault();return ctx.actions.undo()}}))

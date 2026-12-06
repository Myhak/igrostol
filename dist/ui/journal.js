import {copy as themeCopy,matchLayout,trackerLayout} from './design.js'
import {ctx,$,on,btn,e,i,uid,today,fmt,modal,change,confirmAction,guard,heading,gameBar,banner,extras,field,check,select,opt,submit,namesList,requireNames,remember,boxNames,sources,draft,src} from './common.js'
import {total,scored,filterMatches,stats} from '../engine/records.js'
import {limit} from '../engine/config.js'
const empty=()=>({name:'',actor:'',points:[],win:false})
const key=()=>ctx.id+'-match'
const initial=g=>({date:today(),extras:[],players:Array.from({length:g.players.min},empty)})
const scores=g=>!!g.scores.length
const journalScope=()=>['journal','stats'].includes(ctx.page) && (matchLayout(ctx.game)||trackerLayout(ctx.game)) ? ctx.game : null
function read(form){
 const f=new FormData(form),g=ctx.game
 return {date:f.get('date'),extras:g.showExpansions===false?[]:f.getAll('extras'),players:[...form.querySelectorAll('.participant')].map((_,j)=>({
  name:f.get('p'+j),actor:f.get('a'+j)||'',win:f.has('w'+j),points:g.scores.map((_,k)=>f.get('s'+j+'-'+k)||'')
 }))}
}
function pointFields(g,p,j,layout){
 const fields=g.scores.map((n,k)=>field(n,'s'+j+'-'+k,p.points[k]??'','number','step="1" placeholder="0"')).join('')
 const result=layout==='ledger'
  ? `<div class="score-total"><strong>Итого</strong><output class="total" aria-label="Итого" data-score-total>${total(p.points)}</output></div>`
  : '<strong class="total"></strong>'
 return '<div class="fields">'+fields+'</div>'+result
}
function participants(g,d,layout){
 const showSource=g.showCharacterSource!==false
 const roster=g.roster.slice().sort((a,b)=>a.name.localeCompare(b.name,'ru'))
 return d.players.map((p,j)=>{
  const index=layout==='comic'?'<span class="panel-index" aria-hidden="true">#'+String(j+1).padStart(2,'0')+'</span>':''
  const name=field('Имя или профиль','p'+j,p.name,'text','list="names" required maxlength="80"')
  const role=g.characters?select(showSource?'Персонаж':'Роль','a'+j,opt('',showSource?'Выберите персонажа':'Выберите роль')+
   roster.map(r=>opt(r.id,showSource?r.name+' · '+r.source:r.name,p.actor===r.id)).join(''),'required'):''
  const result=scores(g)?pointFields(g,p,j,layout):check('Победитель','w'+j,'1',p.win)
  const remove=d.players.length>g.players.min?btn('removeSeat','Убрать игрока','minus','subtle',j):''
  const fields=name+role+result+remove
  const body=layout==='dossier'
   ? `<div class="dossier-record"><div class="dossier-photo" aria-hidden="true"><img src="${src(g.cover)}" alt=""></div><div class="stack">${fields}</div></div>`
   : fields
  return `<fieldset class="participant bg-card"><legend>${index}Игрок ${j+1}</legend>${body}</fieldset>`
 }).join('')
}
export function recordBar(g,section){
 const tracker=section==='score-tracker'||!matchLayout(g)&&trackerLayout(g)
 const tab=(page,label)=>btn('go',label,'','',page+'/'+g.id,page===section?'aria-current="page"':'')
 const tabs=tracker
  ? [tab('score-tracker','Трекер'),btn('pickFighter','Бой','','','',ctx.db.trackers[g.id]?'':'disabled'),tab('journal','История')]
  : [tab('match-log','Матч'),tab('journal','История'),tab('stats','Статистика')]
 const tools=tracker?btn('go','Настройки','settings','subtle','admin/'+g.id):''
 return gameBar(g,tabs,tools)
}
function themedMatch(g,layout,info,rows,controls,save){
 const stamp=layout==='dossier'?'<span class="dossier-stamp">'+e(themeCopy(g,'stamp','Секретно'))+'</span>':''
 const folder=layout==='dossier'?'<span class="dossier-tab">'+e(g.visual.artifact)+'</span>':''
 return recordBar(g,'match-log')+`
 <form id="match" class="record-match ${layout}-match stack">${folder}
 <div class="record-title-row"><h1 class="record-title">${e(themeCopy(g,'header',g.name))}</h1>${stamp}</div>
 <div class="record-meta">${info}${btn('go','Настроить','settings','subtle','admin/'+g.id)}</div>
 ${namesList()}<div class="record-panels">${rows}</div>
 <div class="record-actions">${save}${controls}</div>
 <div class="record-sources">${sources(g)}</div></form>`
}
export function matchForm(g){
 const d=ctx.db.drafts[key()]||initial(g)
 const info=field('Дата партии','date',d.date,'date','required')+extras(g,d.extras)+
  (g.allowFanCharacters===true?btn('fan','Фановый персонаж','plus'):'')
 const layout=matchLayout(g)
 const rows=participants(g,d,layout)
 const canAdd=g.players.max>g.players.min||g.showExpansions!==false&&g.expansions.some(x=>x.max>g.players.min)
 const add=canAdd?`<button type="button" data-do="addSeat" ${d.players.length>=limit(g,d.extras)?'disabled':''}>Добавить игрока</button>`:''
 const controls=`${add}
 <p class="muted">${scores(g)?'Пустое поле считается нулём. При равном лучшем счёте победят все лидеры.':'Отметьте одного или нескольких победителей.'}</p>`
 const save=submit(themeCopy(g,'save','Сохранить матч'))
 if(layout)return themedMatch(g,layout,info,rows,controls,save)
 return heading(g,'Запись матча',btn('go','История','book','','journal')+btn('go','Настроить','settings','','admin/'+g.id))+`
 <form id="match" class="split"><div class="stack">${banner(g)}<section class="panel stack">
 ${info}${sources(g)}</section></div><section class="panel stack"><h2>Игроки и результат</h2>${namesList()}
 ${rows}${controls}${save}</section></form>`
}
export function updateMatch(){
 const form=$('#match');if(!form)return
 const d=read(form),g=ctx.game
 const add=form.querySelector('[data-do=addSeat]')
 if(add)add.disabled=d.players.length>=limit(g,d.extras)
 const rows=scored(d.players)
 form.querySelectorAll('.total').forEach((el,j)=>{
  const row=rows[j]
  const value=el.hasAttribute('data-score-total')?String(row.total):'Итого · '+row.total+(row.win?' · Лидер':'')
  if(el.textContent!==value)el.textContent=value
 })
}
document.addEventListener('input',ev=>{if(ev.target.closest('#match')){draft(key(),read($('#match')));updateMatch()}})
document.addEventListener('submit',guard(ev=>{
 if(ev.target.id!=='match')return
 ev.preventDefault()
 const g=ctx.game,d=read(ev.target)
 if(d.players.length>limit(g,d.extras))throw Error('Слишком много игроков для выбранных дополнений')
 let rows=d.players.map(p=>{
  const r=g.roster.find(r=>r.id===p.actor)
  if(g.characters&&!r)throw Error('Выберите персонажа для каждого игрока')
  return {...p,name:p.name.trim(),actor:r?.name||'',source:g.showCharacterSource===false?'':r?.source||'',points:p.points.map(Number)}
 })
 requireNames(rows)
 if(scores(g))rows=scored(rows)
 if(!rows.some(p=>p.win))throw Error('Отметьте победителя')
 const m={id:uid(),game:g.id,title:g.name,date:d.date,boxes:[...new Set([...boxNames(g,d.extras),...rows.map(p=>p.source).filter(Boolean)])],players:rows,labels:g.scores}
 return change(db=>{remember(db,rows);db.matches.unshift(m);delete db.drafts[key()]},matchLayout(g)?'journal/'+g.id:'journal','Матч сохранён')
}))
function seats(k){
 const d=read($('#match'))
 if(k==null)d.players.push(empty());else d.players.splice(+k,1)
 draft(key(),d);ctx.render()
}
const filtersByScope=new Map()
function currentFilters(scope){
 const id=scope?.id||''
 if(!filtersByScope.has(id))filtersByScope.set(id,{game:id,box:'',from:'',to:'',a:'',b:''})
 return filtersByScope.get(id)
}
function filters(f,scope){
 const games=ctx.games.filter(g=>g.modules.some(m=>m!=='decks'))
 const selected=scope||games.find(g=>g.id===f.game)
 const boxes=[...new Set(ctx.db.matches.filter(m=>!f.game||f.game===m.game).flatMap(m=>m.boxes))].sort()
 return `<div class="panel filterbar" id="filters">${scope?'':select('Игра','game',opt('','Все игры')+games.map(g=>opt(g.id,g.name,g.id===f.game)).join(''))}
 ${selected?.showExpansions===false&&selected.showCharacterSource===false?'':select(selected?.showExpansions===false?'Источник персонажа':'Коробка или дополнение','box',opt('','Все наборы')+boxes.map(x=>opt(x,x,x===f.box)).join(''))}
 ${field('С даты','from',f.from,'date')}${field('По дату','to',f.to,'date')}${btn('clearFilters','Сбросить','','subtle')}</div>`
}
document.addEventListener('change',ev=>{
 if(!ev.target.closest('#filters,.opponents'))return
 const f=currentFilters(journalScope())
 const {name,value}=ev.target;f[name]=value
 if(name==='game')f.box=''
 if(!['a','b'].includes(name))f.a=f.b=''
 ctx.render()
})
const winner=m=>m.players.filter(p=>p.win).map(p=>p.name).join(', ')
const card=m=>`<button class="matchrow" data-do="matchDetail" data-k="${e(m.id)}"><span><small>${fmt(m.date)}</small><strong>${e(m.title)}</strong><small>${e(m.players.map(p=>p.name).join(' · '))}</small></span><span class="winner">${i('trophy',19)} ${e(winner(m))}</span>${i('right',18)}</button>`
function grid(headers,rows){
 return '<div class="scroll"><table><thead><tr>'+headers.map(h=>'<th>'+e(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(v=>'<td>'+e(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
}
function report(rows,f){
 const s=stats(rows)
 const names=[...new Set(rows.flatMap(m=>m.players.map(p=>p.name)))]
 const choices=(sel)=>opt('','Все игроки')+names.map(n=>opt(n,n,n===sel)).join('')
 const pairs=s.pairs.filter(p=>(!f.a||[p.nameA,p.nameB].includes(f.a))&&(!f.b||[p.nameA,p.nameB].includes(f.b))&&(!f.a||f.a!==f.b))
 return `<section class="panel stack"><h2>${e(rows[0].title)}</h2><p>Партий · ${s.count}${s.average==null?'':'　Средний уровень победителя · '+s.average.toFixed(1)}</p>
 <h3>Рейтинг игроков</h3>${grid(['Игрок','Победы','Поражения','Победы, %'],s.people.map(p=>[p.name,p.wins,p.losses,p.rate+'%']))}
 ${s.actors.length?'<h3>Персонажи</h3><p class="muted">Частота показывает долю всех выборов персонажа. Победы рассчитаны по его участиям.</p>'+grid(['Персонаж','Выборы','Частота','Победы'],s.actors.map(r=>[r.name,r.games,r.frequency+'%',r.rate+'%'])):''}
 <h3>Личные встречи</h3><p class="muted">Счёт показывает победы каждого участника над соперником. Общие победы и поражения вынесены отдельно.</p><div class="fields opponents">${select('Первый игрок','a',choices(f.a))}${select('Второй игрок','b',choices(f.b))}</div>
 ${pairs.length?grid(['Игрок А','А : Б','Игрок Б','Оба выиграли','Оба проиграли'],pairs.map(p=>[p.a,p.left+' : '+p.right,p.b,p.shared,p.neither])):'Нет встреч для этой пары.'}</section>`
}
export function journal(page){
 const scope=journalScope(),f=currentFilters(scope)
 const history=page==='journal',rows=filterMatches(ctx.db.matches,f).sort((a,b)=>b.date.localeCompare(a.date))
 const title=history?'История матчей':'Статистика'
 let actions=btn('newMatch','Записать матч','plus','primary')
 if(scope){
  actions=matchLayout(scope)?btn('go','Записать матч','plus','primary','match-log/'+scope.id):
   btn('go','К трекеру','trophy','primary','score-tracker/'+scope.id)+btn('go',history?'Статистика':'История','chart','', (history?'stats/':'journal/')+scope.id)
 }
 const content=`<div class="heading"><h1>${scope?e(scope.name)+' · ':''}${title}</h1><div class="inline">${actions}</div></div><div class="stack">${filters(f,scope)}
 ${!rows.length?'<section class="panel blank">'+i(history?'book':'chart',42)+'<h2>Нет подходящих партий</h2><p>Запишите матч или измените фильтры.</p></section>':history?'<section class="panel">'+rows.map(card).join('')+'</section>':[...new Set(rows.map(m=>m.game))].map(id=>report(rows.filter(m=>m.game===id),f)).join('')}</div>`
 return scope?recordBar(scope,page)+'<section class="record-report">'+content+'</section>':content
}
export const battleLine=b=>`<div class="log"><b>${e(b.name)} · ${e(b.result)}</b><div>Игрок ${e(b.hero)} · Монстр ${e(b.enemy)}</div><small>Подмога ${e(b.helper)} ${e(b.ally)} · Разовые эффекты ${e(b.extra)} · Модификатор монстра ${e(b.modifier)}</small></div>`
on({
 addSeat:()=>seats(),removeSeat:k=>seats(k),
 clearFilters:()=>{filtersByScope.delete(journalScope()?.id||'');ctx.render()},
 newMatch:()=>modal('Выберите игру',ctx.games.flatMap(g=>g.modules.filter(m=>m!=='decks').map(m=>btn('go',g.name,m==='match-log'?'book':'trophy','',m+'/'+g.id))).join('')),
 matchDetail:id=>{
  const m=ctx.db.matches.find(m=>m.id===id)
  modal(m.title,`<p>${fmt(m.date)}${m.boxes.length?' · '+e(m.boxes.join(', ')):''}</p>
   ${m.players.map(p=>`<div class="log"><b>${p.win?'★ ':''}${e(p.name)} ${p.total!=null?' · '+e(p.total)+' очк.':''}</b>
   ${p.actor?'<div>'+e(p.actor)+(p.source?' · '+e(p.source):'')+'</div>':''}
   ${p.level!=null?'<div>Уровень '+e(p.level)+' · Сила '+e(p.power)+'</div>':''}
   ${(m.labels||[]).map((n,k)=>'<div>'+e(n)+' · '+e(p.points[k])+'</div>').join('')}</div>`).join('')}
   ${m.battles?.length?'<h3>Бои</h3>'+m.battles.map(battleLine).join(''):''}${btn('deleteMatch','Удалить запись','trash','danger',id)}`)
 },deleteMatch:id=>confirmAction('Удалить матч?','Рейтинг пересчитается. Отменить удаление нельзя.','Удалить',()=>change(db=>db.matches=db.matches.filter(m=>m.id!==id)))
})

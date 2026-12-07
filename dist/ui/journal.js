import {copy as themeCopy,matchLayout,trackerLayout} from './design.js'
import {ctx,$,on,btn,ib,e,i,uid,today,fmt,modal,change,confirmAction,guard,heading,gameBar,gameTools,banner,extras,field,check,select,opt,submit,namesList,requireNames,remember,boxNames,sources,draft,src,renderKeepingFocus,optionSearch} from './common.js'
import {total,scored,filterMatches,stats,scoreLabels,draftMatch,groupWins,availableMaps,caseIssue,caseWinner,playerKey,strength} from '../engine/records.js'
import {limit} from '../engine/config.js'
import {collectionBoxes,collectionFor} from '../storage/index.js'
const empty=()=>({name:'',actor:'',points:[],win:false})
const key=()=>ctx.id+'-match'
const initial=g=>{
 const boxes=collectionFor(ctx.db,g)
 return {date:today(),extras:g.showExpansions===false?[]:boxes||[],draftSources:g.maps?.length?boxes:undefined,players:Array.from({length:g.players.min},empty)}
}
const scores=g=>!!scoreLabels(g,g.expansions.map(x=>x.id)).length
const extraScores=g=>scoreLabels(g,g.expansions.map(x=>x.id)).filter(label=>!g.scores.includes(label))
const playerPoints=(g,extras,p)=>scoreLabels(g,extras).map(label=>g.scores.includes(label)?(p.points[g.scores.indexOf(label)]??''):(p.extraPoints?.[label]??''))
const hasScores=(g,d)=>d.players.some(p=>playerPoints(g,d.extras,p).some(value=>String(value).trim()!==''))
const scorePrompt='<p class="empty-score" role="status"></p>'
const choices=(rows,value,emptyLabel)=>opt('',emptyLabel,!value)+rows.map(n=>opt(n,n,value===n)).join('')
const journalScope=()=>['journal','stats'].includes(ctx.page) && (matchLayout(ctx.game)||trackerLayout(ctx.game)) ? ctx.game : null
function read(form){
 const f=new FormData(form),g=ctx.game
 const data={date:f.get('date'),extras:g.showExpansions===false?[]:f.getAll('extras'),players:[...form.querySelectorAll('.participant')].map((_,j)=>({
  name:f.get('p'+j),actor:f.get('a'+j)||'',win:form.elements.namedItem('w'+j)?.checked||false,points:g.scores.map((_,k)=>f.get('s'+j+'-'+k)||''),
  extraPoints:Object.fromEntries(extraScores(g).map((label,k)=>[label,form.elements.namedItem('x'+j+'-'+k)?.value||'']))
 }))}
 if(g.maps?.length){
  data.map=f.get('map')||''
  data.arenaNotice=!data.map&&form.querySelector('.arena-notice')?.hidden===false
  data.noRepeats=f.has('noRepeats')
  data.draftSources=f.has('limitDraftSources')?f.getAll('matchSource'):null
 }
 if(g.caseOptions){
  data.customMotive=f.get('motive')==='custom'
  data.caseFile={motive:f.get('motive')==='custom'?f.get('customMotive')?.trim()||'':f.get('motive')||'',
   scenario:f.get('scenario')||'',outcome:f.get('outcome')||'',round:ctx.db.drafts[key()]?.caseFile?.round||1}
 }
 return data
}
function pointFields(g,p,j,layout,expansions){
 const fields=g.scores.map((n,k)=>field(n,'s'+j+'-'+k,p.points[k]??'','number','step="1" placeholder="0"')).join('')
 const visible=scoreLabels(g,expansions)
 const optional=extraScores(g).map((label,k)=>{
  const show=visible.includes(label)
  const input=field(label,'x'+j+'-'+k,p.extraPoints?.[label]??'','number','step="1" placeholder="0" '+(show?'':'disabled'))
  return `<div data-extra-score="${e(label)}" ${show?'':'hidden'}>${input}</div>`
 }).join('')
 const result=layout==='ledger'
  ? `<div class="score-total"><strong>Итого</strong><output class="total" aria-label="Итого" data-score-total>${total(playerPoints(g,expansions,p))}</output></div>`
  : '<strong class="total"></strong>'
 return '<div class="fields">'+fields+optional+'</div>'+result
}
function participants(g,d,layout){
 const showSource=g.showCharacterSource!==false
 const roster=g.roster.slice().sort((a,b)=>a.name.localeCompare(b.name,'ru'))
 return d.players.map((p,j)=>{
  const index=layout==='comic'?'<span class="panel-index" aria-hidden="true">#'+String(j+1).padStart(2,'0')+'</span>':''
  const name=field('Имя или профиль','p'+j,p.name,'text','list="names" required maxlength="80"')
  const actorOptions=opt('',showSource?'Выберите персонажа':'Выберите роль')+
   roster.map(r=>opt(r.id,showSource?r.name+' · '+r.source:r.name,p.actor===r.id)).join('')
  const role=!g.characters?'':g.maps?.length?optionSearch('Персонаж','a'+j,actorOptions,'Найти бойца','required'):
   select(showSource?'Персонаж':'Роль','a'+j,actorOptions,'required')
  const result=scores(g)?pointFields(g,p,j,layout,d.extras):check('Победитель','w'+j,'1',p.win)
  const remove=d.players.length>g.players.min?btn('removeSeat','Убрать игрока','minus','subtle',j):''
  const fields=name+role+result+remove
  const body=layout==='dossier'
   ? `<div class="dossier-record"><div class="dossier-photo" aria-hidden="true"><img src="${src(g.cover)}" alt=""></div><div class="stack">${fields}</div></div>`
   : fields
  return `<fieldset class="participant bg-card"><legend>${index}Игрок ${j+1}</legend>${body}</fieldset>`
 }).join('')
}
export function recordBar(g,section,additional=''){
 const tracker=section==='score-tracker'||!matchLayout(g)&&trackerLayout(g)
 const tab=(page,label)=>btn('go',label,'','',page+'/'+g.id,page===section?'aria-current="page"':'')
 const tabs=tracker
  ? [tab('score-tracker','Трекер'),btn('pickFighter','Бой','','','',ctx.db.trackers[g.id]?'':'disabled'),tab('journal','Журнал'),tab('stats','Статистика')]
  : [tab('match-log','Матч'),tab('journal','Журнал'),tab('stats','Статистика')]
 const tools=tracker?ib('go','settings','Настройки','admin/'+g.id):''
 return gameBar(g,tabs,tools+additional+(['match-log','score-tracker'].includes(section)?gameTools():''))
}
function themedMatch(g,layout,info,rows,controls,save,d){
 const stamp=layout==='dossier'?'<span class="dossier-stamp">'+e(themeCopy(g,'stamp','Секретно'))+'</span>':''
 const folder=layout==='dossier'?'<span class="dossier-tab">'+e(g.visual.artifact)+'</span>':''
 const round=d.caseFile?.round||1,max=g.caseOptions?.maxRound
 const roundControl=max?`<div class="match-round" aria-label="Раунд">
 ${ib('cityRound','minus','Предыдущий раунд','-1',round<=1?'disabled':'')}
 <output aria-label="Раунд">Раунд ${round}/${max}</output>
 ${ib('cityRound','plus','Следующий раунд','1',round>=max?'disabled':'')}</div>`:''
 return recordBar(g,'match-log')+`
 <form id="match" class="record-match ${layout}-match stack">${folder}
 <div class="record-title-row"><h1 class="record-title">${e(themeCopy(g,'header',g.name))}</h1>${stamp}</div>
 <div class="record-meta">${info}${roundControl}${layout==='ledger'?'':btn('go','Настроить','settings','subtle','admin/'+g.id)}</div>
 ${matchDetails(g,d)}${namesList()}<div class="record-panels">${rows}</div>
 ${g.caseOptions?.roles?'<p class="case-status" role="status"></p>':''}
 ${scores(g)?scorePrompt:''}
 <div class="record-actions">${save}${controls}</div>
 <div class="record-sources">${sources(g)}</div></form>`
}
function matchDetails(g,d){
 if(g.maps?.length){
  const arena=availableMaps(g,d.players.length)
  const invalid=d.map&&!arena.some(m=>m.id===d.map)
  return `<section class="match-details fields"><div class="stack">
  ${optionSearch('Арена','map',opt('','Не указана')+arena.map(m=>opt(m.id,m.name+' · '+m.source,m.id===d.map)).join(''),'Найти арену','aria-describedby="arena-notice"')}
  <p id="arena-notice" class="arena-notice" role="status" ${invalid||d.arenaNotice?'':'hidden'}>Прежняя арена не подходит для этого числа игроков. Выберите другую.</p></div>
  <div class="stack">${check('Запретить повторы из предыдущего драфта','noRepeats','yes',d.noRepeats)}
  <div class="inline">${btn('randomDraft','Случайный драфт','shuffle')}${btn('draftPick','Перебросить одного бойца')}</div>
  ${extras({expansions:collectionBoxes(g)},d.draftSources||[],{name:'matchSource',label:'Наборы для драфта',
   before:check('Ограничить драфт отмеченными наборами','limitDraftSources','yes',Array.isArray(d.draftSources))})}
  </div></section>`
 }
 if(!g.caseOptions)return ''
 const {motives,scenarios,outcomes}=g.caseOptions,details=d.caseFile||{}
 const custom=d.customMotive||(details.motive&&!motives.includes(details.motive))
 return `<section class="match-details fields">
 ${select('Мотив убийцы','motive',choices(motives,custom?'custom':details.motive,'Не указан')+opt('custom','Ввести свой',custom))}
 <div id="custom-motive" ${custom?'':'hidden'}>${field('Свой мотив','customMotive',custom?details.motive:'','text','maxlength="100"')}</div>
 ${select('Сценарий / сложность','scenario',choices(scenarios,details.scenario,'Не указан'))}
 <div class="match-outcome">${select('Исход партии','outcome',choices(outcomes,details.outcome,'Не указан'))}
 <p class="outcome-value" aria-hidden="true" ${details.outcome?'':'hidden'}>${e(details.outcome)}</p></div></section>`
}
export function matchForm(g){
 const d=ctx.db.drafts[key()]||initial(g)
 const layout=matchLayout(g)
 const info=field('Дата партии','date',d.date,'date','required')+
  (layout==='ledger'?btn('go','Настроить','settings','subtle','admin/'+g.id):'')+extras(g,d.extras)+
  (g.allowFanCharacters===true?btn('fan','Фановый персонаж','plus'):'')
 const rows=participants(g,d,layout)
 const canAdd=g.players.max>g.players.min||g.showExpansions!==false&&g.expansions.some(x=>x.max>g.players.min)
 const add=canAdd?`<button type="button" data-do="addSeat" ${d.players.length>=limit(g,d.extras)?'disabled':''}>Добавить игрока</button>`:''
 const controls=`${add}
 ${g.caseOptions?.roles?'':'<p class="muted">'+(scores(g)?'Пустое поле считается нулём. При равном лучшем счёте победят все лидеры.':'Отметьте одного или нескольких победителей.')+'</p>'}`
 const save=submit(themeCopy(g,'save','Сохранить матч'))
 if(layout)return themedMatch(g,layout,info,rows,controls,save,d)
 return heading(g,'Запись матча',btn('go','Журнал','book','','journal')+btn('go','Настроить','settings','','admin/'+g.id))+`
 <form id="match" class="split"><div class="stack">${banner(g)}<section class="panel stack">
 ${info}${sources(g)}</section></div><section class="panel stack"><h2>Игроки и результат</h2>${namesList()}
 ${rows}${g.caseOptions?.roles?'<p class="case-status" role="status"></p>':''}${scores(g)?scorePrompt:''}${controls}${save}</section></form>`
}
function updateCaseForm(form,rules,d){
 const required=caseWinner(rules,d.caseFile.outcome)
 for(const [j,p] of d.players.entries()){
  const actor=form.elements.namedItem('a'+j),win=form.elements.namedItem('w'+j)
  for(const option of actor.options){
   option.disabled=Boolean(option.value&&option.value!==actor.value&&d.players.some((other,k)=>k!==j&&other.actor===option.value))
  }
  win.disabled=Boolean(required)
  if(required)p.win=win.checked=p.actor===required
 }
 const issue=caseIssue(rules,d.players.map(p=>({...p,role:p.actor})),d.caseFile.outcome)
 const status=form.querySelector('.case-status')
 const message=issue||(required?'Победитель выбран по исходу партии.':'')
 if(status.textContent!==message)status.textContent=message
 form.querySelector('[type=submit]').disabled=Boolean(issue)
}
export function updateMatch(){
 const form=$('#match');if(!form)return
 const d=read(form),g=ctx.game
 const add=form.querySelector('[data-do=addSeat]')
 if(add)add.disabled=d.players.length>=limit(g,d.extras)
 const labels=scoreLabels(g,d.extras)
 form.querySelectorAll('[data-extra-score]').forEach(el=>{
  el.hidden=!labels.includes(el.dataset.extraScore)
  el.querySelector('input').disabled=el.hidden
 })
 const motive=form.querySelector('#custom-motive')
 if(motive)motive.hidden=form.elements.motive.value!=='custom'
 const outcome=form.querySelector('.outcome-value')
 if(outcome){
  const value=d.caseFile.outcome
  if(outcome.textContent!==value)outcome.textContent=value
  outcome.hidden=!value
 }
 const arena=form.querySelector('.arena-notice')
 if(arena&&d.map)arena.hidden=true
 if(g.caseOptions?.roles)updateCaseForm(form,g.caseOptions,d)
 const scoreStatus=form.querySelector('.empty-score')
 if(scoreStatus){
  const empty=!hasScores(g,d)
  form.querySelector('[type=submit]').disabled=empty
  const message=empty?'Введите очки хотя бы в одно поле. Для результата 0 впишите ноль.':''
  if(scoreStatus.textContent!==message)scoreStatus.textContent=message
 }
 const rows=scored(d.players.map(p=>({...p,points:playerPoints(g,d.extras,p)})))
 form.querySelectorAll('.total').forEach((el,j)=>{
  const row=rows[j]
  const value=el.hasAttribute('data-score-total')?String(row.total):'Итого · '+row.total+(row.win?' · Лидер':'')
  if(el.textContent!==value)el.textContent=value
 })
}
document.addEventListener('input',ev=>{
 const form=ev.target.closest('#match');if(!form)return
 if(ev.target.matches('[type=search]'))return
 if(ctx.game.caseOptions?.roles&&/^w\d+$/.test(ev.target.name)&&ev.target.checked)
  for(const other of form.querySelectorAll('[name^=w]'))if(other!==ev.target)other.checked=false
 updateMatch()
 draft(key(),read(form))
})
document.addEventListener('submit',guard(ev=>{
 if(ev.target.id!=='match')return
 ev.preventDefault()
 const g=ctx.game,d=read(ev.target)
 if(d.players.length>limit(g,d.extras))throw Error('Слишком много игроков для выбранных дополнений')
 if(scores(g)&&!hasScores(g,d))throw Error('Введите очки хотя бы в одно поле.')
 const issue=caseIssue(g.caseOptions,d.players.map(p=>({...p,role:p.actor})),d.caseFile?.outcome)
 if(issue)throw Error(issue)
 let rows=d.players.map(p=>{
  const r=g.roster.find(r=>r.id===p.actor)
  if(g.characters&&!r)throw Error('Выберите персонажа для каждого игрока')
  const {extraPoints,...record}=p
  return {...record,name:p.name.trim(),actor:r?.name||'',...(g.caseOptions?.roles?{role:r?.id}:{}),
   source:g.showCharacterSource===false?'':r?.source||'',points:playerPoints(g,d.extras,p).map(Number)}
 })
 requireNames(rows)
 if(scores(g))rows=scored(rows)
 if(!rows.some(p=>p.win))throw Error('Отметьте победителя')
 const map=availableMaps(g,rows.length).find(m=>m.id===d.map)
 if(d.map&&!map)throw Error('Выберите арену для этого числа игроков')
 const m={id:uid(),game:g.id,title:g.name,date:d.date,boxes:[...new Set([...boxNames(g,d.extras),...rows.map(p=>p.source).filter(Boolean),...(map?[map.source]:[])])],players:rows,labels:scoreLabels(g,d.extras)}
 if(map)m.arena={id:map.id,name:map.name,source:map.source}
 if(d.caseFile)m.caseFile=d.caseFile
 return change(db=>{remember(db,rows);db.matches.unshift(m);delete db.drafts[key()]},matchLayout(g)?'journal/'+g.id:'journal','Матч сохранён')
}))
function seats(k){
 const d=read($('#match'))
 if(k==null)d.players.push(empty());else d.players.splice(+k,1)
 if(d.map&&!availableMaps(ctx.game,d.players.length).some(m=>m.id===d.map)){
  d.map=''
  d.arenaNotice=true
 }
 draft(key(),d);renderKeepingFocus(['addSeat'])
}
function randomDraft(slot=null,d=read($('#match'))){
 const g=ctx.game,actors=d.players.map(p=>p.actor)
 const result=draftMatch(g,actors.length,{sources:d.draftSources??undefined,actors,slot,
  previous:d.noRepeats&&slot==null?actors:[]})
 result.actors.forEach((actor,k)=>d.players[k].actor=actor)
 if(result.map){d.map=result.map;d.arenaNotice=false}
 draft(key(),d);renderKeepingFocus()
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
 ${field('С даты','from',f.from,'date',invalidDates(f)?'aria-invalid="true" aria-describedby="filter-date-error"':'')}${field('По дату','to',f.to,'date',invalidDates(f)?'aria-invalid="true" aria-describedby="filter-date-error"':'')}${btn('clearFilters','Сбросить','','subtle')}</div>`
}
const invalidDates=f=>Boolean(f.from&&f.to&&f.from>f.to)
document.addEventListener('change',ev=>{
 if(!ev.target.closest('#filters,.opponents'))return
 const f=currentFilters(journalScope())
 const {name,value}=ev.target;f[name]=value
 if(name==='game')f.box=''
 if(!['a','b'].includes(name))f.a=f.b=''
 renderKeepingFocus()
})
const winner=m=>m.players.filter(p=>p.win).map(p=>p.name).join(', ')
const card=m=>`<button class="matchrow" data-do="matchDetail" data-k="${e(m.id)}"><span><small>${fmt(m.date)}</small><strong>${e(m.title)}</strong><small>${e(m.players.map(p=>p.name).join(' · '))}</small></span><span class="winner">${i('trophy',19)} ${e(winner(m))}</span>${i('right',18)}</button>`
function grid(headers,rows){
 return '<div class="scroll" tabindex="0" role="region" aria-label="'+e(headers.join(', '))+'"><table><thead><tr>'+headers.map(h=>'<th scope="col">'+e(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(v=>'<td>'+e(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
}
function caseRole(game,player){
 const roles=game?.caseOptions?.roles
 if(!roles)return null
 return player.role||Object.keys(roles).find(id=>roles[id]===player.actor||game.roster.find(r=>r.id===id)?.name===player.actor)
}
function storedCaseIssue(game,match){
 if(!game?.caseOptions?.roles)return ''
 const players=match.players.map(p=>({...p,role:caseRole(game,p)}))
 return players.every(p=>p.role)?caseIssue(game.caseOptions,players,match.caseFile?.outcome):''
}
function supplementalStats(rows,game){
 const arenas=groupWins(rows,m=>m.arena?.name)
 const cases=game?.caseOptions?.roles?rows.map(m=>({...m,players:m.players.map(p=>({...p,actor:game.caseOptions.roles[caseRole(game,p)]||p.actor}))})):rows
 const city=(name,field)=>{
  const groups=groupWins(cases,m=>m.caseFile?.[field])
  return groups.length?'<h3>'+name+'</h3>'+grid([field==='motive'?'Мотив':'Исход','Партий','Победы детектива','Победы убийцы'],
   groups.map(({name,games,wins})=>[name,games,wins.get('Детектив')||0,wins.get('Убийца')||0])):''
 }
 return (arenas.length?'<h3>Арены</h3>'+grid(['Арена','Партий','Победы бойцов'],arenas.map(({name,games,wins})=>[
  name,games,[...wins].sort((a,b)=>b[1]-a[1]).map(([actor,count])=>actor+' · '+count).join(', ')||'—'
 ])):'')+city('Победы по мотивам','motive')+city('Победы по исходам','outcome')
}
function report(rows,f){
 const title=rows[0].title,game=ctx.games.find(g=>g.id===rows[0].game)
 const valid=rows.filter(m=>!storedCaseIssue(game,m))
 const skipped=rows.length-valid.length
 const warning=skipped?`<p class="case-status">Записей с противоречивыми ролями или исходом · ${skipped}. Эти записи доступны в журнале.</p>`:''
 if(!valid.length)return `<section class="panel stack"><h2>${e(title)}</h2>${warning}<p>Нет согласованных результатов для статистики.</p></section>`
 rows=valid
 const s=stats(rows)
 const names=s.people.map(p=>p.name)
 const choices=(sel)=>opt('','Все игроки')+names.map(n=>opt(playerKey(n),n,playerKey(n)===sel)).join('')
 const pairs=s.pairs.filter(p=>[f.a,f.b].every(value=>!value||[p.nameA,p.nameB].map(playerKey).includes(value))&&(!f.a||f.a!==f.b))
 return `<section class="panel stack"><h2>${e(title)}</h2>${warning}<p>Партий · ${s.count}${s.average==null?'':' · Средний уровень победителя · '+s.average.toFixed(1)}</p>
 <h3>Рейтинг игроков</h3>${grid(['Игрок','Победы','Поражения','Победы, %'],s.people.map(p=>[p.name,p.wins,p.losses,p.rate+'%']))}
 ${s.actors.length?'<h3>Персонажи</h3><p class="muted">Частота показывает долю всех выборов персонажа. Победы рассчитаны по его участиям.</p>'+grid(['Персонаж','Выборы','Частота','Победы'],s.actors.map(r=>[r.name,r.games,r.frequency+'%',r.rate+'%'])):''}
 ${supplementalStats(rows,game)}<h3>Личные встречи</h3><p class="muted">Счёт показывает победы каждого участника над соперником. Общие победы и поражения вынесены отдельно.</p><div class="fields opponents">${select('Первый игрок','a',choices(f.a))}${select('Второй игрок','b',choices(f.b))}</div>
 ${pairs.length?grid(['Игрок А','А : Б','Игрок Б','Оба выиграли','Оба проиграли'],pairs.map(p=>[p.a,p.left+' : '+p.right,p.b,p.shared,p.neither])):'Нет встреч для этой пары.'}</section>`
}
export function journal(page){
 const scope=journalScope(),f=currentFilters(scope)
 const history=page==='journal',rows=filterMatches(ctx.db.matches,f).sort((a,b)=>b.date.localeCompare(a.date))
 const title=history?'Журнал':'Статистика'
 let actions=btn('newMatch','Записать матч','plus','primary')
 if(scope){
  actions=matchLayout(scope)?btn('go','Записать матч','plus','primary','match-log/'+scope.id):
   btn('go','К трекеру','trophy','primary','score-tracker/'+scope.id)
 }
 const content=`<div class="heading"><h1>${scope?e(scope.name)+' · ':''}${title}</h1><div class="inline">${actions}</div></div><div class="stack">${filters(f,scope)}
 ${invalidDates(f)?'<p id="filter-date-error" class="errors panel" role="alert">Начальная дата позже конечной. Укажите правильный диапазон.</p>':
  !rows.length?'<section class="panel blank">'+i(history?'book':'chart',42)+'<h2>Нет подходящих партий</h2><p>Запишите матч или измените фильтры.</p></section>':history?'<section class="panel">'+rows.map(card).join('')+'</section>':[...new Set(rows.map(m=>m.game))].map(id=>report(rows.filter(m=>m.game===id),f)).join('')}</div>`
 return scope?recordBar(scope,page)+'<section class="record-report">'+content+'</section>':content
}
export const battleLine=b=>`<div class="log"><b>${e(b.name)} · ${e(b.result)}</b><div>Игрок ${e(b.hero)} · Монстр ${e(b.enemy)}</div><small>Подмога ${e(b.helper)} ${e(b.ally)} · Разовые эффекты ${e(b.extra)} · Модификатор монстра ${e(b.modifier)}</small></div>`
function editMatch(id){
 const m=ctx.db.matches.find(x=>x.id===id),g=m&&ctx.games.find(x=>x.id===m.game)
 if(!m)return
 const labels=m.labels||[],caseOptions=g?.caseOptions,caseFile=m.caseFile||{}
 const arenas=availableMaps(g||{},m.players.length)
 const fields=m.players.map((p,j)=>{
  const actor=g?.characters?g.roster.find(r=>r.id===p.role||r.name===p.actor&&(!p.source||p.source===r.source)):null
  const actorOptions=g?.characters?opt('', 'Не указан')+
   (!actor&&p.actor?opt('previous',p.actor,true):'')+g.roster.map(r=>opt(r.id,r.name,r===actor)).join(''):''
  return `<fieldset class="stack"><legend>Игрок ${j+1}</legend>
   ${field('Имя','name'+j,p.name,'text','required maxlength="80"')}
   ${actorOptions?select('Персонаж или роль','actor'+j,actorOptions):''}
   ${labels.map((label,k)=>field(label,'points'+j+'-'+k,p.points[k],'number','step="1" required')).join('')}
   ${p.level!=null?field('Уровень','level'+j,p.level,'number','min="1" max="99999" required')+field('Бонусы','bonus'+j,p.bonus,'number','min="-99999" max="99999" required'):''}
   ${labels.length?'':check('Победитель','win'+j,'yes',p.win)}</fieldset>`
 }).join('')
 const recorded=(rows,value)=>choices([...new Set([...rows,...(value?[value]:[])])],value,'Не указан')
 const dossier=caseOptions?field('Мотив убийцы','motive',caseFile.motive)+
  select('Сценарий','scenario',recorded(caseOptions.scenarios,caseFile.scenario))+
  select('Исход партии','outcome',recorded(caseOptions.outcomes,caseFile.outcome))+
  field('Раунд','round',caseFile.round||1,'number',`required min="1" max="${caseOptions.maxRound}"`)+
  '<p class="muted">Если исход определяет победителя, отметки победы обновятся при сохранении.</p>':''
 const arena=arenas.length||m.arena?select('Арена','arena',opt('','Не указана')+
  (m.arena&&!arenas.some(x=>x.id===m.arena.id)?opt('previous',m.arena.name,true):'')+
  arenas.map(x=>opt(x.id,x.name,x.id===m.arena?.id)).join('')):''
 modal('Редактировать матч',field('Дата партии','date',m.date,'date','required')+arena+dossier+
  '<label>Коробки и наборы<textarea name="boxes" rows="3">'+e(m.boxes.join('\n'))+'</textarea></label>'+fields+submit('Сохранить изменения'),fd=>{
   const next={...m,date:fd.get('date'),boxes:[...new Set(fd.get('boxes').split(/\r?\n/).map(x=>x.trim()).filter(Boolean))]}
   const selectedArena=arenas.find(x=>x.id===fd.get('arena'))
   if(selectedArena)next.arena={id:selectedArena.id,name:selectedArena.name,source:selectedArena.source}
   else if(fd.has('arena')&&fd.get('arena')!=='previous')delete next.arena
   if(caseOptions)next.caseFile={motive:fd.get('motive').trim(),scenario:fd.get('scenario'),outcome:fd.get('outcome'),round:+fd.get('round')}
   const required=caseWinner(caseOptions,next.caseFile?.outcome)
   next.players=m.players.map((p,j)=>{
    const selected=fd.get('actor'+j),roster=g?.roster.find(r=>r.id===selected)
    const result={...p,name:fd.get('name'+j).trim(),win:fd.has('win'+j)}
    if(selected!==null&&selected!=='previous'){
     result.actor=roster?.name||'';result.source=g.showCharacterSource===false?'':roster?.source||''
     if(caseOptions)result.role=roster?.id||''
    }
    if(caseOptions){
     result.role=caseRole(g,result)
     if(required)result.win=result.role===required
    }
    if(labels.length)result.points=labels.map((_,k)=>Number(fd.get('points'+j+'-'+k)))
    if(fd.has('level'+j)){result.level=+fd.get('level'+j);result.bonus=+fd.get('bonus'+j);result.power=strength(result)}
    return result
   })
   requireNames(next.players)
   if(labels.length)next.players=scored(next.players)
   const issue=caseIssue(caseOptions,next.players,next.caseFile?.outcome)
   if(issue||!next.players.some(p=>p.win))throw Error(issue||'Отметьте победителя.')
   return change(db=>{db.matches[db.matches.findIndex(x=>x.id===id)]=next;remember(db,next.players)},null,'Матч обновлён')
  },{returnTo:true,guardEdits:true})
}
on({
 addSeat:()=>seats(),removeSeat:k=>seats(k),
 randomDraft:()=>randomDraft(),
 draftPick:()=>{
  const d=read($('#match'))
  modal('Перебросить бойца',d.players.map((p,k)=>btn('rerollFighter',p.name.trim()||'Игрок '+(k+1),'shuffle','',k)).join(''))
 },
 rerollFighter:k=>{const d=read($('#match'));ctx.actions.close();randomDraft(Number(k),d)},
 cityRound:direction=>{
  const g=ctx.game,form=$('#match'),d=form?read(form):ctx.db.drafts[key()]||initial(g)
  const round=Math.max(1,Math.min(g.caseOptions.maxRound,(d.caseFile?.round||1)+Number(direction)))
  d.caseFile={...d.caseFile,round}
  draft(key(),d);renderKeepingFocus(['cityRound',String(-Number(direction))])
 },
 clearFilters:()=>{filtersByScope.delete(journalScope()?.id||'');renderKeepingFocus()},
 newMatch:()=>modal('Выберите игру',ctx.games.flatMap(g=>g.modules.filter(m=>m!=='decks').map(m=>btn('go',g.name,m==='match-log'?'book':'trophy','',m+'/'+g.id))).join('')),
 editMatch,matchDetail:id=>{
  const m=ctx.db.matches.find(m=>m.id===id)
  const issue=storedCaseIssue(ctx.games.find(g=>g.id===m.game),m)
  modal(m.title,`<p>${fmt(m.date)}${m.boxes.length?' · '+e(m.boxes.join(', ')):''}</p>
   ${issue?'<p class="case-status">'+e(issue)+'</p>':''}
   ${m.arena?'<p>Арена · '+e(m.arena.name)+' · '+e(m.arena.source)+'</p>':''}
   ${m.caseFile?'<div class="log">'+[['Мотив',m.caseFile.motive],['Сценарий',m.caseFile.scenario],['Исход',m.caseFile.outcome],['Раунд',m.caseFile.round]]
    .filter(([,value])=>value).map(([label,value])=>'<div>'+label+' · '+e(value)+'</div>').join('')+'</div>':''}
   ${m.players.map(p=>`<div class="log"><b>${p.win?'★ ':''}${e(p.name)} ${p.total!=null?' · '+e(p.total)+' очк.':''}</b>
   ${p.actor?'<div>'+e(p.actor)+(p.source?' · '+e(p.source):'')+'</div>':''}
   ${p.level!=null?'<div>Уровень '+e(p.level)+' · Сила '+e(p.power)+'</div>':''}
   ${(m.labels||[]).map((n,k)=>'<div>'+e(n)+' · '+e(p.points[k])+'</div>').join('')}</div>`).join('')}
   ${m.battles?.length?'<h3>Бои</h3>'+m.battles.map(battleLine).join(''):''}${btn('editMatch','Редактировать матч','edit','',id)}${btn('deleteMatch','Удалить запись','trash','danger',id)}`)
 },deleteMatch:id=>confirmAction('Удалить матч?','Рейтинг пересчитается. Отменить удаление нельзя.','Удалить',()=>change(db=>db.matches=db.matches.filter(m=>m.id!==id)))
})

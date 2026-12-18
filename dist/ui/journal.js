import {copy as themeCopy,matchLayout} from './design.js'
import {animateEntrance,isPointerActivation} from './motion.js'
import {ctx,$,on,btn,ib,e,i,uid,today,fmt,modal,change,confirmAction,guard,heading,banner,extras,field,plainField,check,select,opt,submit,namesList,requireNames,remember,boxNames,sources,draft,src,renderKeepingFocus,optionSearch,updateOptionPickers,durationText,close,players as playersText} from './common.js'
import {total,scored,filterMatches,stats,scoreLabels,draftMatch,groupWins,availableMaps,caseIssue,caseWinner,playerKey,equipmentStrength,strength,healthFor,tournamentPools,teamResults,tileTotal} from '../engine/records.js'
import {shipFactions,teamOutcomes} from './deck-results.js'
import {hasTableWidgets,usesRoleJournal} from '../engine/widget-config.js'
import {resolveWidgetSide} from '../engine/table-widgets.js'
import {widgetMobileState} from './table-widgets.js'
import {editHeroesMatch,heroesJournal} from './heroes-journal.js'
import {legendTable,legendStats,legendDetail,editLegend} from './legend.js'
import {pruneUnusedPhotos} from '../storage/index.js'
import {editDungeonAttempt} from './dungeon-campaign.js'
import {dungeonModes,dungeonStatuses} from '../engine/dungeon-campaign.js'
import {cycladesJournal,editCycladesMatch} from './cyclades-journal.js'
import {cycladesColors,cycladesGroups,cycladesModes,cycladesStats} from '../engine/cyclades.js'
import {limit} from '../engine/config.js'
import {collectionBoxes,collectionFor} from '../storage/index.js'
const casePortrait=role=>role==='r0'?'./assets/pilot/detective.svg':role==='r1'?'./assets/pilot/killer.svg':''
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
const validCaseMode=(options,value)=>options.modes?.includes(value)?value:''
const journalScope=()=>['journal','stats'].includes(ctx.page)?ctx.game:null
const headerDate=g=>['unmatched','city'].includes(g.id)&&['game','match-log'].includes(ctx.page)
const fanButton=g=>g.allowFanCharacters===true?btn('fan','Фановый персонаж','plus'):''
export function matchHeaderDate(g){
 if(!headerDate(g))return ''
 const date=ctx.db.drafts[key()]?.date??today()
 return `<input class="game-navigation-date" data-k="${e(g.id)}" type="date" name="date" value="${e(date)}" form="match" required aria-label="Дата партии" title="Дата партии">`
}
const tracksHealth=g=>g?.adventure?.trackHealth!==false
const tracksTiles=g=>Boolean(g.baseTiles)&&g.trackTiles!==false
const tileState=d=>({used:0,offset:0,enabled:false,...d?.tiles})
const remainingTiles=(g,d)=>Math.max(0,tileTotal(g,d.extras)+d.tiles.offset-d.tiles.used)
const readHealth=(form,fd,j,actor,g)=>{
 const fields=form.querySelector(`[data-health-slot="${j}"]`)
 if(!fields||fields.dataset.fighter!==actor)return undefined
 const defaults=healthFor(g.roster.find(r=>r.id===actor))
 const number=name=>fd.get(name)===''||fd.get(name)==null?null:Number(fd.get(name))
 return {fighter:actor,hp:number('hp'+j),deck:number('deck'+j),tokens:number('tokens'+j),
  sidekicks:defaults.sidekicks.map((side,k)=>({...side,hp:number('side'+j+'-'+k)}))}
}
function read(form){
 const f=new FormData(form),g=ctx.game
 const data={date:f.get('date'),extras:g.showExpansions===false?[]:f.getAll('extras'),players:[...form.querySelectorAll('.participant')].map((_,j)=>({
  name:f.get('p'+j),actor:f.get('a'+j)||'',win:form.elements.namedItem('w'+j)?.checked||false,points:g.scores.map((_,k)=>f.get('s'+j+'-'+k)||''),
  extraPoints:Object.fromEntries(extraScores(g).map((label,k)=>[label,form.elements.namedItem('x'+j+'-'+k)?.value||'']))
 }))}
 if(tracksTiles(g))data.tiles={...tileState(ctx.db.drafts[key()]),enabled:f.has('liveTiles')}
 if(g.baseTiles)data.players.forEach((p,j)=>p.meeple=f.get('meeple'+j)||'')
 if(g.adventure){
  data.mode=f.get('matchMode')||'standard'
  data.outcome=f.get('teamOutcome')||'';data.teamWinner=f.get('teamWinner')||''
  data.villain=f.get('villain')||'';data.minions=f.getAll('minions');data.firstPlayer=f.get('firstPlayer')??''
  data.players.forEach((p,j)=>{
   p.team=f.get('team'+j)||(j%2?'B':'A')
   if(tracksHealth(g))p.health=readHealth(form,f,j,p.actor,g)
  })
 }
 if(g.maps?.length){
  data.map=f.get('map')||''
  data.arenaNotice=!data.map&&form.querySelector('.arena-notice')?.hidden===false
  data.noRepeats=f.has('noRepeats')
  data.draftSources=f.has('limitDraftSources')?f.getAll('matchSource'):null
 }
 if(g.caseOptions){
  data.customMotive=f.get('motive')==='custom'
  data.caseFile={...ctx.db.drafts[key()]?.caseFile,motive:f.get('motive')==='custom'?f.get('customMotive')?.trim()||'':f.get('motive')||'',
   mode:validCaseMode(g.caseOptions,f.get('caseMode')),outcome:f.get('outcome')||''}
 }
 if(usesRoleJournal(g)){
  data.tableSide=f.get('tableSide')||''
  data.players.forEach((p,j)=>p.survived=!f.has('out'+j))
 }
 return data
}
function pointFields(g,p,j,layout,expansions){
 const points=(label,name,value,attrs='')=>(layout==='ledger'?plainField:field)(label,name,value,'number','step="1" placeholder="0" '+attrs)
 const pointsRow=(label,name,value,attrs)=>layout==='ledger'?`<div class="score-row"><i class="terrain" aria-hidden="true"></i>${points(label,name,value,attrs)}
  <div class="score-stepper">${ib('addPoint','minus','Убавить 1: '+label,name+':-1')}${ib('addPoint','plus','Прибавить 1: '+label,name)}</div></div>`:points(label,name,value,attrs)
 const fields=g.scores.map((n,k)=>pointsRow(n,'s'+j+'-'+k,p.points[k]??'')).join('')
 const visible=scoreLabels(g,expansions)
 const optional=extraScores(g).map((label,k)=>{
  const show=visible.includes(label)
  const input=pointsRow(label,'x'+j+'-'+k,p.extraPoints?.[label]??'',show?'':'disabled')
  return `<div data-extra-score="${e(label)}" ${show?'':'hidden'}>${input}</div>`
 }).join('')
 const result=layout==='ledger'
  ? `<div class="score-total"><strong>Итого</strong><output class="total" aria-label="Итого" data-score-total>${total(playerPoints(g,expansions,p))}</output></div>`
  : '<strong class="total"></strong>'
 return '<div class="fields">'+fields+optional+'</div>'+result
}
function healthMarkup(g,p,j,opened=false){
 const fighter=g.roster.find(row=>row.id===p.actor),health=p.health?.fighter===p.actor?p.health:healthFor(fighter)
 const stat=(label,name,value)=>`<div class="live-number">${ib('adjustHealth','minus','Уменьшить: '+label,name+':-1')}${plainField(label,name,value,'number','min="0" max="999" step="1" placeholder="0"')}${ib('adjustHealth','plus','Увеличить: '+label,name+':1')}</div>`
 return `<details class="health-tracker" data-health-slot="${j}" data-fighter="${e(p.actor)}" ${opened?'open':''}><summary>Бой · Трекер HP</summary>
  <div class="stack">${stat('HP бойца','hp'+j,health.hp)}${health.sidekicks.map((side,k)=>stat('HP · '+side.name,'side'+j+'-'+k,side.hp)).join('')}
  ${stat('Карт в колоде','deck'+j,health.deck)}${stat('Особые жетоны','tokens'+j,health.tokens)}</div></details>`
}
function meeple(g,p,j){
 const color=g.roster.find(row=>row.id===p.meeple)?.color
 return `<div class="meeple-field">${select('Цвет миплов','meeple'+j,opt('','Без цвета')+g.roster.map(row=>opt(row.id,row.name,row.id===p.meeple)).join(''))}
  <span class="seat-swatch" data-meeple-color="${j}" style="--seat-color:${e(color||'transparent')}" ${color?'':'hidden'}></span></div>`
}
const matchMinimum=(g,d)=>g.adventure&&d.mode==='cooperative'?1:g.players.min
function participants(g,d,layout){
 const deal=usesRoleJournal(g)?g.roleDeal:null
 const showSource=!deal&&g.showCharacterSource!==false
 const roster=deal?deal.roles:g.roster.slice().sort((a,b)=>a.name.localeCompare(b.name,'ru'))
 return d.players.map((p,j)=>{
  const index=layout==='comic'?'<span class="panel-index" aria-hidden="true">#'+String(j+1).padStart(2,'0')+'</span>':''
  const name=field('Имя или профиль','p'+j,p.name,'text','list="names" required maxlength="80"')
  const actorOptions=opt('',showSource?'Выберите персонажа':'Выберите роль')+
   roster.map(r=>opt(r.id,showSource?r.name+' · '+r.source:r.name,p.actor===r.id)).join('')
  const role=!deal&&!g.characters?'':g.maps?.length?optionSearch('Персонаж','a'+j,actorOptions,'Найти бойца','required'):
   select(showSource?'Персонаж':'Роль','a'+j,actorOptions,'required')
  const result=deal?check('Выбыл','out'+j,'yes',p.survived===false):
   scores(g)?pointFields(g,p,j,layout,d.extras):check('Победитель','w'+j,'1',p.win)
  const remove=d.players.length>1&&(g.adventure||d.players.length>g.players.min)?btn('removeSeat','Убрать игрока','minus','subtle',j,
   d.players.length<=matchMinimum(g,d)?'disabled':''):''
  const team=g.adventure?`<div data-match-mode="teams" ${d.mode==='teams'?'':'hidden'}>${select('Команда','team'+j,['A','B'].map(t=>opt(t,'Команда '+t,t===(p.team||(j%2?'B':'A')))).join(''))}</div>`:''
  const fields=name+role+(g.baseTiles?meeple(g,p,j):'')+team+result+(g.adventure&&tracksHealth(g)?healthMarkup(g,p,j):'')+remove
  if(deal&&layout==='warrant')return `<div class="warrant-card"><div class="warrant-sheet">
   <fieldset class="participant"><legend><i class="rank-pin" aria-hidden="true"></i>Игрок ${j+1}<span class="rank-victory" hidden>Победа</span></legend>${fields}</fieldset></div></div>`
  const body=layout==='dossier'
   ? `<div class="dossier-record"><div class="dossier-photo" aria-hidden="true"><img src="${casePortrait(p.actor)||src(g.cover)}" alt=""><b hidden>Победитель</b><span>Фото № 0${j+1}</span></div><div class="stack">${fields}</div></div>`
   : fields
  return `<fieldset class="participant bg-card"><legend>${index}Игрок ${j+1}</legend>${body}</fieldset>`
 }).join('')
}
function themedMatch(g,layout,info,rows,controls,save,d){
 const stamp=layout==='dossier'?'<span class="dossier-stamp">'+e(themeCopy(g,'stamp','Секретно'))+'</span>':''
 const folder=layout==='dossier'?'<span class="dossier-tab">'+e(g.visual.artifact)+'</span>':''
 const draftLayout=layout==='comic'&&Boolean(g.maps?.length&&g.adventure)
 return `
 <form id="match" class="record-match ${layout}-match stack">${folder}
 <div class="record-title-row"><h1 class="record-title">${e(themeCopy(g,'header',g.name))}</h1>${stamp}</div>
 ${!draftLayout&&info?`<div class="record-meta">${info}</div>`:''}
 ${matchDetails(g,d,draftLayout,draftLayout?info:'')}${g.adventure&&!draftLayout?adventureFields(g,d):''}${tracksTiles(g)?tileFields(g,d):''}${namesList()}<div class="record-panels">${rows}</div>
 ${g.caseOptions?.roles?'<p class="case-status" role="status"></p>':''}
 ${scores(g)?scorePrompt:''}
 <div class="record-actions">${save}${controls}</div>
 <div class="record-sources">${g.caseOptions?.roles?
  `<p class="muted" data-case-role-hint>${e(g.note)}</p>${sources({...g,note:''})}`:sources(g)}</div></form>`
}
function adventureFields(g,d){
 const mode=d.mode||'standard'
 const variants=[['standard','Обычный матч'],...(d.players.length===4?[['teams','Команды 2 на 2']]:[]),['cooperative','Приключения · кооператив']]
 const first=opt('','Не указан')+d.players.map((p,j)=>opt(j,p.name.trim()||'Игрок '+(j+1),String(j)===String(d.firstPlayer??''))).join('')
 return `<section class="panel stack match-variants"><div class="fields">${select('Режим','matchMode',variants.map(([value,label])=>opt(value,label,value===mode)).join(''))}
  ${select('Кто ходил первым','firstPlayer',first)}</div>
  <div data-match-mode="teams" ${mode==='teams'?'':'hidden'}>${select('Победившая команда','teamWinner',opt('','Выберите команду')+['A','B'].map(t=>opt(t,'Команда '+t,t===d.teamWinner)).join(''))}</div>
  <div class="stack" data-match-mode="cooperative" ${mode==='cooperative'?'':'hidden'}>
   <div class="fields">${select('Злодей','villain',choices(g.adventure.villains,d.villain,'Выберите злодея'))}
   ${select('Исход команды','teamOutcome',opt('','Выберите исход')+Object.entries(teamOutcomes).map(([k,label])=>opt(k,label,k===d.outcome)).join(''))}</div>
   <details><summary>Приспешники</summary><div class="extra-list">${g.adventure.minions.map(name=>check(name,'minions',name,d.minions?.includes(name))).join('')}</div></details>
  </div><p class="muted" id="match-mode-message" role="status"></p></section>`
}
function tileFields(g,d){
 const tiles=tileState(d),shown=remainingTiles(g,{...d,tiles})
 return `<section class="panel stack">${check('Считать оставшиеся тайлы','liveTiles','yes',tiles.enabled)}
  <div id="tile-controls" class="inline" ${tiles.enabled?'':'hidden'}>${field('Осталось тайлов','tilesRemaining',shown,'number','min="0" max="10000" step="1"')}
   ${btn('consumeTile','−1 тайл','','','','aria-label="Убрать один тайл"')}</div></section>`
}
function caseModes(options,selected){
 if(!options.modes?.length)return ''
 return `<fieldset class="case-modes"><legend>Режим игры</legend><div class="case-modes__choices">${options.modes.map(mode=>
  `<label class="check"><input type="radio" name="caseMode" value="${e(mode)}" ${mode===selected?'checked':''}>${e(mode)}</label>`).join('')}</div></fieldset>`
}
function matchDetails(g,d,draftLayout,info){
 if(g.maps?.length){
  const arena=availableMaps(g,d.players.length)
  const invalid=d.map&&!arena.some(m=>m.id===d.map)
  const arenaPicker=`<div class="stack">
  ${optionSearch('Арена','map',opt('','Не указана')+arena.map(m=>opt(m.id,m.name+' · '+m.source,m.id===d.map)).join(''),'Найти арену','aria-describedby="arena-notice"')}
  <p id="arena-notice" class="arena-notice" role="status" ${invalid||d.arenaNotice?'':'hidden'}>Прежняя арена не подходит для этого числа игроков. Выберите другую.</p></div>`
  const draftFields=`<div class="stack">${check('Запретить повторы из предыдущего драфта','noRepeats','yes',d.noRepeats)}
  <div class="inline draft-actions">${btn('randomDraft','Случайный драфт','shuffle')}${btn('draftPick','Перебросить одного бойца')}${g.adventure?btn('tournamentDraft','Драфт на выбор','shuffle'):''}${g.id==='unmatched'?fanButton(g):''}</div>
  ${extras({expansions:collectionBoxes(g)},d.draftSources||[],{name:'matchSource',label:'Наборы для драфта',
   before:check('Ограничить драфт отмеченными наборами','limitDraftSources','yes',Array.isArray(d.draftSources))})}
  </div>`
  return `<section class="match-details fields">${draftLayout?`${adventureFields(g,d)}<div class="stack">${arenaPicker}${draftFields}
   ${info?`<div class="record-meta">${info}</div>`:''}</div>`:arenaPicker+draftFields}</section>`
 }
 if(!g.caseOptions)return ''
 const {motives,outcomes}=g.caseOptions,details=d.caseFile||{}
 const custom=d.customMotive||(details.motive&&!motives.includes(details.motive))
 return `<section class="match-details fields">
 ${select('Мотив убийцы','motive',choices(motives,custom?'custom':details.motive,'Не указан')+opt('custom','Ввести свой',custom))}
 <div id="custom-motive" ${custom?'':'hidden'}>${field('Свой мотив','customMotive',custom?details.motive:'','text','maxlength="100"')}</div>
 ${caseModes(g.caseOptions,details.mode)}
 <div class="match-outcome">${select('Исход партии','outcome',choices(outcomes,details.outcome,'Не указан'))}
 <p class="outcome-value" aria-hidden="true" ${details.outcome?'':'hidden'}>${e(details.outcome)}</p></div></section>`
}
export function matchForm(g){
 if(g.resultMode==='legend-journal')return legendTable(g)
 if(g.resultMode==='heroes-journal')return heroesJournal(g)
 if(g.resultMode==='cyclades-journal')return cycladesJournal(g)
 const d=ctx.db.drafts[key()]||initial(g)
 const layout=matchLayout(g),roleJournal=usesRoleJournal(g)
 const side=roleJournal?select('Победившая сторона','tableSide',opt('','Выберите сторону')+
  g.matchResult.sides.map(s=>opt(s.id,s.label,s.id===d.tableSide)).join(''),'required'):''
 const info=(headerDate(g)?'':field('Дата партии','date',d.date,'date','required'))+extras(g,d.extras)+
  (layout&&g.id==='unmatched'&&g.maps?.length?'':fanButton(g))+side
 const rows=participants(g,d,layout)
 const canAdd=g.players.max>g.players.min||g.showExpansions!==false&&g.expansions.some(x=>x.max>g.players.min)
 const add=canAdd?`<button type="button" data-do="addSeat" ${d.players.length>=limit(g,d.extras)?'disabled':''}>Добавить игрока</button>`:''
 const controls=`${add}
 ${g.caseOptions?.roles||roleJournal?'':'<p class="muted">'+(scores(g)?'Пустое поле считается нулём. При равном лучшем счёте победят все лидеры.':'Отметьте одного или нескольких победителей.')+'</p>'}`
 const save=submit(themeCopy(g,'save','Сохранить матч'))
 if(roleJournal&&layout==='warrant')return `<form id="match" class="warrant-table warrant-journal stack">
  <header class="warrant-heading"><h1>${e(themeCopy(g,'header',g.name))}</h1></header>
  <div class="record-meta">${info}</div>${namesList()}
  <div class="warrant-players" aria-label="Участники">${rows}</div>
  <div class="warrant-actions">${save}${controls}</div>${sources(g)}</form>`
 if(layout)return themedMatch(g,layout,info,rows,controls,save,d)
 return heading(g,'Запись матча')+`
 <form id="match" class="split"><div class="stack">${banner(g)}<section class="panel stack">
 ${info}${sources(g)}</section></div><section class="panel stack"><h2>Игроки и результат</h2>${namesList()}
 ${rows}${g.caseOptions?.roles?'<p class="case-status" role="status"></p>':''}${scores(g)?scorePrompt:''}${controls}${save}</section></form>`
}
function validateJournalRoles(g,players){
 const {counts,roles}=g.roleDeal,expected=counts[players.length]
 if(!expected)throw Error('Проверьте число участников')
 if(roles.every(role=>players.filter(p=>p.role===role.id).length===(expected[role.id]||0)))return
 const composition=roles.filter(role=>expected[role.id]).map(role=>role.name+' × '+expected[role.id])
 throw Error('Состав ролей для '+players.length+' игроков: '+composition.join(', ')+'.')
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
  const photo=actor.closest?.('.dossier-record')?.querySelector('.dossier-photo')
  if(photo){
   const img=photo.querySelector('img'),stamp=photo.querySelector('b')
   const portrait=casePortrait(actor.value)||src(ctx.game.cover)
   if(img.getAttribute('src')!==portrait){
    img.setAttribute('src',portrait)
    animateEntrance(img,'print')
   }
   if(stamp.hidden&&win.checked){
    stamp.hidden=false
    animateEntrance(stamp,'seal')
   }else stamp.hidden=!win.checked
  }
 }
 const issue=caseIssue(rules,d.players.map(p=>({...p,role:p.actor})),d.caseFile.outcome)
 const hint=form.querySelector('[data-case-role-hint]')
 if(hint)hint.hidden=Object.keys(rules.roles).every(role=>d.players.some(p=>p.actor===role))
 const status=form.querySelector('.case-status')
 const message=issue||(required?'Победитель выбран по исходу партии.':'')
 if(status.textContent!==message)status.textContent=message
 form.querySelector('[type=submit]').disabled=Boolean(issue)
}
function updateAdventureForm(form,d){
 form.querySelectorAll('[data-match-mode]').forEach(section=>{
  section.hidden=section.dataset.matchMode!==d.mode
  section.querySelectorAll('input,select').forEach(input=>input.disabled=section.hidden)
 })
 const first=form.elements.firstPlayer
 for(const [index,p] of d.players.entries()){
  first.options[index+1].textContent=p.name.trim()||'Игрок '+(index+1)
  const win=form.elements.namedItem('w'+index)
  win.disabled=d.mode!=='standard'
  if(win.disabled)win.checked=d.mode==='cooperative'?d.outcome==='win':d.teamWinner===p.team
 }
 const minimum=matchMinimum(ctx.game,d)
 form.querySelectorAll('[data-do="removeSeat"]').forEach(button=>button.disabled=d.players.length<=minimum)
 const mode=form.querySelector('#match-mode-message')
 let issue=''
 if(d.players.length<minimum)issue='Добавьте ещё одного игрока или выберите «Приключения». '
 else if(d.mode==='cooperative'&&(!d.villain||!d.outcome))issue='Выберите злодея и исход команды.'
 else if(d.mode==='teams'&&(d.players.filter(p=>p.team==='A').length!==2||!d.teamWinner))issue='Нужны два игрока в каждой команде и команда-победитель.'
 mode.textContent=issue.trim();form.querySelector('[type=submit]').disabled=Boolean(issue)
}
function updateMeeples(form,g,d){
 for(const [j,p] of d.players.entries()){
  const select=form.elements.namedItem('meeple'+j),swatch=form.querySelector('[data-meeple-color="'+j+'"]'),color=g.roster.find(row=>row.id===p.meeple)?.color
  for(const option of select.options)option.disabled=Boolean(option.value&&option.value!==p.meeple&&d.players.some(other=>other.meeple===option.value))
  if(color)swatch.style.setProperty('--seat-color',color)
  swatch.hidden=!color
 }
}
function updateRanks(form,g,d){
 const side=g.matchResult.sides.find(row=>row.id===d.tableSide)
 form.querySelectorAll('.warrant-sheet').forEach((sheet,index)=>{
  const player=d.players[index],badge=sheet.querySelector('.rank-pin')
  const won=side?.roles.includes(player.actor)??false
  if(sheet.dataset.rank!==player.actor){
   sheet.dataset.rank=player.actor
   if(player.actor)animateEntrance(badge,'imprint')
  }
  const victory=sheet.querySelector('.rank-victory')
  if(won&&victory.hidden)animateEntrance(victory,'gilt')
  victory.hidden=!won
 })
}
export function updateMatch(){
 const form=$('#match');if(!form)return
 updateOptionPickers(form)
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
 if(g.adventure)updateAdventureForm(form,d)
 if(g.baseTiles)updateMeeples(form,g,d)
 if(usesRoleJournal(g)&&matchLayout(g)==='warrant')updateRanks(form,g,d)
 if(d.tiles){
  const remaining=remainingTiles(g,d)
  form.querySelector('#tile-controls').hidden=!d.tiles.enabled
  if(document.activeElement!==form.elements.tilesRemaining)form.elements.tilesRemaining.value=remaining
  form.querySelector('[data-do=consumeTile]').disabled=remaining<=0
 }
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
 const form=ev.target.closest('#match')||ev.target.form
 if(form?.id!=='match')return
 if(ev.target.matches('[type=search]'))return
 const g=ctx.game,name=ev.target.name
 if(g.adventure&&tracksHealth(g)&&/^a\d+$/.test(name)){
  const j=Number(name.slice(1)),old=form.querySelector(`[data-health-slot="${j}"]`)
  old.outerHTML=healthMarkup(g,{actor:ev.target.value},j,old.open)
 }
 if(g.visual?.style==='cadastre'&&ev.target.closest('.score-row')){
  const seat=ev.target.closest('.participant')
  animateEntrance(seat.querySelector('.seat-swatch'),'place')
  animateEntrance(seat.querySelector('.score-total output'),'gilt')
  animateEntrance(ev.target.closest('.score-row').querySelector('.terrain'),'place')
 }
 if(tracksTiles(g)&&name==='tilesRemaining'){
  const d=read(form),input=ev.target
  if(input.value&&input.validity.valid){d.tiles.offset=Number(input.value)+d.tiles.used-tileTotal(g,d.extras);draft(key(),d)}
 }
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
 const roleJournal=usesRoleJournal(g),roster=roleJournal?g.roleDeal.roles:g.roster
 const side=roleJournal?resolveWidgetSide(g,{},d.tableSide):null
 let rows=d.players.map(p=>{
  const r=roster.find(r=>r.id===p.actor)
  if(roleJournal&&!r)throw Error('Укажите роль каждого игрока')
  if(g.characters&&!r)throw Error('Выберите персонажа для каждого игрока')
  const {extraPoints,meeple,health,team,...record}=p
  const color=g.baseTiles?g.roster.find(row=>row.id===meeple):null
  return {...record,name:p.name.trim(),actor:r?.name||'',...(g.caseOptions?.roles||roleJournal?{role:r?.id}:{}),
   ...(side?{win:side.roles.includes(r.id)}:{}),
   ...(color?{meeple:color.id,meepleName:color.name,meepleColor:color.color}:{}),...(health?{health}:{}),...(d.mode==='teams'?{team}:{}),
   source:g.showCharacterSource===false?'':r?.source||'',points:playerPoints(g,d.extras,p).map(Number)}
 })
 requireNames(rows)
 if(rows.length<matchMinimum(g,d))throw Error('Проверьте число участников')
 if(roleJournal)validateJournalRoles(g,rows)
 const colors=rows.map(p=>p.meeple).filter(Boolean)
 if(new Set(colors).size!==colors.length)throw Error('Выберите разные цвета миплов')
 if(d.mode==='cooperative'&&!g.adventure.villains.includes(d.villain))throw Error('Выберите злодея')
 if(g.adventure)rows=teamResults(rows,d)
 if(scores(g))rows=scored(rows)
 if(d.mode!=='cooperative'&&!rows.some(p=>p.win))throw Error('Отметьте победителя')
 const map=availableMaps(g,rows.length).find(m=>m.id===d.map)
 if(d.map&&!map)throw Error('Выберите арену для этого числа игроков')
 const m={id:uid(),game:g.id,title:g.name,date:d.date,boxes:[...new Set([...boxNames(g,d.extras),...rows.map(p=>p.source).filter(Boolean),...(map?[map.source]:[])])],players:rows,labels:scoreLabels(g,d.extras)}
 if(side)m.tableSide=side.label
 if(map)m.arena={id:map.id,name:map.name,source:map.source}
 if(d.caseFile)m.caseFile=d.caseFile
 if(d.mode==='teams'){m.mode='teams';m.teamWinner=d.teamWinner}
 if(d.mode==='cooperative'){m.mode='cooperative';m.outcome=d.outcome;m.adventure={villain:d.villain,minions:d.minions}}
 if(d.firstPlayer!=null&&d.firstPlayer!=='')m.firstPlayer=Number(d.firstPlayer)
 if(d.tiles?.enabled)m.tiles=remainingTiles(g,d)
 const fileCase=g.id==='city'&&isPointerActivation()
 return change(db=>{remember(db,rows);db.matches.unshift(m);delete db.drafts[key()]},matchLayout(g)?'journal/'+g.id:'journal','Матч сохранён').then(()=>{
  if(fileCase)window.addEventListener('hashchange',()=>{
   const row=$('.record-report .matchrow[data-k="'+m.id+'"]')
   animateEntrance(row,'file',fileCase)
  },{once:true})
 })
}))
function seats(k){
 const d=read($('#match'))
 if(k==null)d.players.push(empty());else{
  d.players.splice(+k,1)
  if(d.mode==='teams')d.mode='standard'
  if(d.firstPlayer!==''&&d.firstPlayer!=null){if(+d.firstPlayer===+k)d.firstPlayer='';else if(+d.firstPlayer>+k)d.firstPlayer=String(+d.firstPlayer-1)}
 }
 if(d.map&&!availableMaps(ctx.game,d.players.length).some(m=>m.id===d.map)){
  d.map=''
  d.arenaNotice=true
 }
 draft(key(),d);renderKeepingFocus(['addSeat'])
}
function tournament(){
 const g=ctx.game,d=read($('#match'))
 modal('Драфт на выбор',select('Бойцов на игрока','size',opt(2,'2 бойца',true)+opt(3,'3 бойца'))+
  check('Разрешить один бан на игрока','allowBan','yes')+submit('Раздать пулы'),fd=>{
  const pools=tournamentPools(g,d.players.length,Number(fd.get('size')),{sources:d.draftSources??undefined,previous:d.noRepeats?d.players.map(p=>p.actor):[]})
  const pick=pools.map((pool,i)=>{
   const rows=pool.map(id=>g.roster.find(row=>row.id===id))
   const cards=rows.map(row=>`<label class="check draft-fighter"><input type="radio" name="pick${i}" value="${e(row.id)}" required><span><b>${e(row.name)}</b><br><small>${e(row.source)}${row.hp?' · '+row.hp+' HP':''}</small></span></label>`).join('')
   return `<fieldset class="stack"><legend>${e(d.players[i].name.trim()||'Игрок '+(i+1))}</legend>${fd.has('allowBan')?select('Бан','ban'+i,opt('','Без бана')+rows.map(row=>opt(row.id,row.name)).join('')):''}${cards}</fieldset>`
  }).join('')
  modal('Выбор бойцов',pick+submit('Применить выбор'),choices=>{
   const ids=pools.map((_,i)=>choices.get('pick'+i))
   if(ids.some((id,i)=>!pools[i].includes(id)||choices.get('ban'+i)===id))throw Error('Выберите бойца из своего пула. Забаненный боец недоступен.')
   d.players.forEach((p,i)=>{p.actor=ids[i];delete p.health})
   close();applyDraft(d)
  },{guardEdits:true,returnTo:true})
 })
}
function applyDraft(d,slot=null){
 draft(key(),d)
 renderKeepingFocus()
 if(ctx.game.id!=='unmatched')return
 const panels=$('.comic-match .record-panels')
 if(!panels)return
 Array.from(panels.children).forEach((panel,index)=>{
  if(slot===null||slot===index)animateEntrance(panel.querySelector('.option-picker summary'),'fighter')
 })
}
function randomDraft(slot=null,d=read($('#match'))){
 const g=ctx.game,actors=d.players.map(p=>p.actor)
 const result=draftMatch(g,actors.length,{sources:d.draftSources??undefined,actors,slot,
  previous:d.noRepeats&&slot==null?actors:[]})
 result.actors.forEach((actor,k)=>d.players[k].actor=actor)
 if(result.map){d.map=result.map;d.arenaNotice=false}
 applyDraft(d,slot)
}
const filtersByScope=new Map()
function currentFilters(scope){
 const id=scope?.id||''
 if(!filtersByScope.has(id))filtersByScope.set(id,{game:id,box:'',from:'',to:'',a:'',b:''})
 return filtersByScope.get(id)
}
function filters(f,scope){
 const games=ctx.games
 const selected=scope||games.find(g=>g.id===f.game)
 const boxes=[...new Set(ctx.db.matches.filter(m=>!f.game||f.game===m.game).flatMap(m=>m.boxes))].sort()
 return `<div class="panel filterbar" id="filters">${scope?'':select('Игра','game',opt('','Все игры')+games.map(g=>opt(g.id,g.name,g.id===f.game)).join(''))}
 ${selected?.resultMode==='cyclades-journal'?select('Режим игры','cycladesMode',opt('','Все режимы')+
  Object.entries(cycladesModes).map(([id,label])=>opt(id,label,id===f.cycladesMode)).join('')):''}
 ${selected?.showExpansions===false&&selected.showCharacterSource===false?'':select(selected?.showExpansions===false?'Источник персонажа':'Коробка или дополнение','box',opt('','Все наборы')+boxes.map(x=>opt(x,x,x===f.box)).join(''))}
 ${field('С даты','from',f.from,'date',invalidDates(f)?'aria-invalid="true" aria-describedby="filter-date-error"':'')}${field('По дату','to',f.to,'date',invalidDates(f)?'aria-invalid="true" aria-describedby="filter-date-error"':'')}${btn('clearFilters','Сбросить','','subtle')}</div>`
}
const invalidDates=f=>Boolean(f.from&&f.to&&f.from>f.to)
document.addEventListener('change',ev=>{
 if(!ev.target.closest('#filters,.opponents'))return
 const f=currentFilters(journalScope())
 const {name,value}=ev.target;f[name]=value
 if(name==='game'){f.box='';f.cycladesMode=''}
 if(!['a','b'].includes(name))f.a=f.b=''
 renderKeepingFocus()
})
const winner=m=>dungeonStatuses[m.dungeonQuest?.status]||teamOutcomes[m.outcome]||m.faction||m.tableSide||m.players.filter(p=>p.win).map(p=>p.name).join(', ')
const card=m=>`<button class="matchrow" data-do="matchDetail" data-k="${e(m.id)}"><span><small>${fmt(m.date)}</small><strong>${e(m.title)}</strong>${m.legend?'<small>'+e(m.boxes.join(' · '))+'</small>':''}${m.dungeonQuest?`<small>${e(m.boxes[0])} · ${e(m.mission)}</small>`:''}${m.cyclades?`<small>${e(cycladesModes[m.cyclades.mode])} · ${playersText(m.players.length)}</small>`:''}<small>${e([...new Set(m.players.map(p=>p.name))].join(' · '))}</small></span><span class="winner">${i(m.dungeonQuest?'book':'trophy',19)} ${e(winner(m))}</span>${i('right',18)}</button>`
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
function expandedStats(s,showHealth){
 return `${s.cooperative?`<h3>Кооператив</h3><p>Победы команды · ${s.cooperative.wins} из ${s.cooperative.games} (${s.cooperative.rate}%)</p>`:''}
  ${s.factions.length?'<h3>Победы фракций</h3>'+grid(['Фракция','Победы'],s.factions):''}
  <h3>По числу игроков</h3>${grid(['Игроков','Партий','Побед, %'],s.byCount.map(row=>[row.size,row.games,row.rate+'%']))}
  ${s.months.length?'<h3>Партии по месяцам</h3>'+grid(['Месяц','Партий'],s.months.map(([month,number])=>[month.split('-').reverse().join('.'),number])):''}
  ${s.first.length?'<h3>Победы с первого хода</h3>'+grid(['Игрок','Начал','Побед, %'],s.first.map(p=>[p.name,p.games,p.rate+'%'])):''}
  ${showHealth&&s.health.length?'<h3>Остаток HP</h3>'+grid(['Игрок','Партий','Средний HP'],s.health.map(p=>[p.name,p.games,p.average.toFixed(1)])):''}`
}
function report(rows,f){
 const title=rows[0].title,game=ctx.games.find(g=>g.id===rows[0].game)
 if(game?.resultMode==='legend-journal')return legendStats(rows.filter(m=>m.legend),grid)
 if(game?.resultMode==='cyclades-journal'){
  const people=cycladesStats(rows)
  return `<section class="panel stack"><h2>${e(title)}</h2><p>Партий · ${rows.length}</p>${grid(
   ['Игрок','Партий','Побед','Побед, %','В среднем метрополий'],
   people.map(p=>[p.name,p.played,p.wins,Math.round(100*p.wins/p.played)+'%',(p.metropolises/p.played).toLocaleString('ru',{maximumFractionDigits:2})]))}</section>`
 }
 if(game?.resultMode==='dungeon-campaign'){
  const books=new Map()
  for(const match of rows){
   if(!match.dungeonQuest)continue
   const name=match.boxes[0],status=match.dungeonQuest.status
   const counts=books.get(name)||{passed:0,failed:0,active:0}
   counts[status]++
   books.set(name,counts)
  }
  return `<section class="panel stack"><h2>${e(title)}</h2><h3>Попытки по книгам</h3>${grid(
    ['Книга квестов','Пройдено','Провалено','В процессе'],
    [...books].map(([book,counts])=>[book,counts.passed,counts.failed,counts.active]))}</section>`
 }
 const valid=rows.filter(m=>!storedCaseIssue(game,m))
 const skipped=rows.length-valid.length
 const warning=skipped?`<p class="case-status">Записей с противоречивыми ролями или исходом · ${skipped}. Эти записи доступны в журнале.</p>`:''
 if(!valid.length)return `<section class="panel stack"><h2>${e(title)}</h2>${warning}<p>Нет согласованных результатов для статистики.</p></section>`
 rows=valid
 const s=stats(rows)
 const bySide=new Map((game?.matchResult?.sides||[]).map(side=>[side.label,0]))
 for(const [label,n] of s.sides)bySide.set(label,n)
 const totalSides=s.sides.reduce((sum,[,n])=>sum+n,0)
 const sideReport=totalSides?'<h3>Исходы по сторонам</h3>'+grid(['Сторона','Победы','Победы, %'],[...bySide].map(([label,n])=>[label,n,Math.round(100*n/totalSides)+'%'])):''
 const scoreByActor=hasTableWidgets(game)&&s.actors.some(p=>Number.isFinite(p.averageScore))
 const names=s.people.map(p=>p.name)
 const choices=(sel)=>opt('','Все игроки')+names.map(n=>opt(playerKey(n),n,playerKey(n)===sel)).join('')
 const pairs=s.pairs.filter(p=>[f.a,f.b].every(value=>!value||[p.nameA,p.nameB].map(playerKey).includes(value))&&(!f.a||f.a!==f.b))
 return `<section class="panel stack"><h2>${e(title)}</h2>${warning}<p>Партий · ${s.count}${s.average==null?'':' · Средний уровень победителя · '+s.average.toFixed(1)}</p>
 <h3>Рейтинг игроков</h3>${grid(['Игрок','Победы','Поражения','Победы, %'],s.people.map(p=>[p.name,p.wins,p.losses,p.rate+'%']))}
 ${game?.caseOptions?'':'<h3>Серии побед</h3>'+grid(['Игрок','Текущая','Лучшая'],s.people.map(p=>[p.name,p.current,p.best]))+expandedStats(s,tracksHealth(game))}${sideReport}
 ${s.actors.length?'<h3>'+(game?.resultMode==='houses'?'Дома Вестероса':e(game?.actorStatsLabel||'Персонажи'))+'</h3><p class="muted">Частота показывает долю выборов. Победы рассчитаны по участиям.</p>'+grid([game?.resultMode==='houses'?'Дом':'Персонаж','Выборы','Частота','Победы',...(scoreByActor?['Средний счёт']:[])],s.actors.map(r=>[r.name,r.games,r.frequency+'%',r.rate+'%',...(scoreByActor?[r.averageScore?.toFixed(1)??'—']:[])])):''}
 ${supplementalStats(rows,game)}<h3>Личные встречи</h3><p class="muted">Счёт показывает победы каждого участника над соперником. Общие победы и поражения вынесены отдельно.</p><div class="fields opponents">${select('Первый игрок','a',choices(f.a))}${select('Второй игрок','b',choices(f.b))}</div>
 ${pairs.length?grid(['Игрок А','А : Б','Игрок Б','Оба выиграли','Оба проиграли'],pairs.map(p=>[p.a,p.left+' : '+p.right,p.b,p.shared,p.neither])):'Нет встреч для этой пары.'}</section>`
}
export function journal(page){
 const scope=journalScope(),f=currentFilters(scope),layout=matchLayout(scope)
 const history=page==='journal',rows=filterMatches(ctx.db.matches,f)
  .filter(m=>!f.cycladesMode||m.cyclades?.mode===f.cycladesMode).sort((a,b)=>b.date.localeCompare(a.date))
 const title=history?'Журнал':'Статистика'
 const actions=!scope?btn('newMatch','Записать матч','plus','primary'):
  history&&scope.modules.includes('match-log')&&!hasTableWidgets(scope)?
   btn('go',scope.resultMode==='dungeon-campaign'?'К кампании':scope.resultMode==='cyclades-journal'?'Записать партию':'Записать матч','plus','primary','game/'+scope.id):''
 const content=`<div class="heading"><h1>${scope?e(scope.name)+' · ':''}${title}</h1><div class="inline">${actions}</div></div><div class="stack">${filters(f,scope)}
 ${invalidDates(f)?'<p id="filter-date-error" class="errors panel" role="alert">Начальная дата позже конечной. Укажите правильный диапазон.</p>':
  !rows.length?'<section class="panel blank">'+i(history?'book':'chart',42)+'<h2>Нет подходящих партий</h2><p>Запишите матч или измените фильтры.</p></section>':history?'<section class="panel">'+rows.map(card).join('')+'</section>':[...new Set(rows.map(m=>m.game))].map(id=>report(rows.filter(m=>m.game===id),f)).join('')}</div>`
 if(!scope)return content
 return `<section class="record-report${layout?' '+layout+'-report':''}">${widgetMobileState(scope,ctx.db.trackers[scope.id],true)}${content}</section>`
}
export const battleLine=b=>`<div class="log"><b>${e(b.name)} · ${e(b.result)}</b><div>Игрок ${e(b.hero)} · ${b.monsters?.length>1?'Монстры':'Монстр'} ${e(b.enemy)}</div><small>Подмога ${e(b.helper)} ${e(b.ally)} · Разовые эффекты ${e(b.extra)}${b.monsters?'':' · Модификатор монстра '+e(b.modifier)}</small>
 ${b.monsters?.length?'<ul>'+b.monsters.map((row,i)=>'<li>Монстр '+(i+1)+' · '+e(row.monster)+' · поправка '+e(row.modifier)+'</li>').join('')+'</ul>':''}</div>`
function editMatch(id){
 const m=ctx.db.matches.find(x=>x.id===id),g=m&&ctx.games.find(x=>x.id===m.game)
 if(!m)return
 if(m.legend&&g)return editLegend(m)
 if(m.dungeonQuest)return editDungeonAttempt(m)
 if(m.cyclades&&g)return editCycladesMatch(g,m)
 if(g?.resultMode==='heroes-journal')return editHeroesMatch(g,m)
 const labels=m.labels||[],caseOptions=g?.caseOptions,caseFile=m.caseFile||{},mode=g?.resultMode,separateEquipment=m.game==='munchkin'
 const rich=!caseOptions,cooperative=Boolean(m.outcome),teams=m.mode==='teams',house=mode==='houses',ship=mode==='factions',rim=mode==='outer-rim'
 const tableRule=g?.matchResult,sideResult=tableRule&&['side','tokens'].includes(tableRule.type),roleJournal=usesRoleJournal(g)
 const meansChoice=Boolean(tableRule?.chooseWinner),catalog=g?.roleDeal?.roles||g?.roster||[]
 const arenas=availableMaps(g||{},m.players.length)
 const fields=m.players.map((p,j)=>{
  const roster=Boolean(g?.characters||house||g?.roleDeal)
  const actor=roster?catalog.find(r=>r.id===p.role||r.name===p.actor&&(!p.source||p.source===r.source)):null
  const actorOptions=roster?opt('', 'Не указан')+
   (!actor&&p.actor?opt('previous',p.actor,true):'')+catalog.map(r=>opt(r.id,r.name,r===actor)).join(''):''
  return `<fieldset class="stack"><legend>Игрок ${j+1}</legend>
   ${field('Имя','name'+j,p.name,'text','required maxlength="80"')}
   ${actorOptions?select(house?'Дом':'Персонаж или роль','actor'+j,actorOptions):ship||rim||p.actor?field('Персонаж или роль','actorText'+j,p.actor):''}
   ${ship?select('Фракция игрока','side'+j,choices(shipFactions,p.faction,'Не указана')):''}
   ${rim?field('Корабль','ship'+j,p.ship)+field('Амбиция','ambition'+j,p.ambition)+field('Слава','fame'+j,p.fame,'number','min="0" max="'+Math.max(10,m.fameGoal||10)+'" required'):''}
   ${roleJournal?check('Выбыл','out'+j,'yes',p.survived===false):p.survived==null?'':check('Выжил','survived'+j,'yes',p.survived)}
   ${teams?select('Команда','team'+j,['A','B'].map(team=>opt(team,'Команда '+team,p.team===team)).join('')):''}
   ${tracksHealth(g)&&p.health?field('Остаток HP бойца','hp'+j,p.health.hp,'number','min="0" max="999"'):''}
   ${labels.map((label,k)=>field(label,'points'+j+'-'+k,p.points[k],'number','step="1" required')).join('')}
   ${p.level!=null?field('Уровень','level'+j,p.level,'number','min="1" max="99999" required')+
    field(separateEquipment?'Сила от вещей':'Бонусы','bonus'+j,separateEquipment?equipmentStrength(p):p.bonus,'number',
     `min="${separateEquipment?0:-99999}" max="99999" required`):''}
   ${labels.length||cooperative||teams||ship||sideResult?'':check('Победитель','win'+j,'yes',p.win)}</fieldset>`
 }).join('')
 const recorded=(rows,value)=>choices([...new Set([...rows,...(value?[value]:[])])],value,'Не указан')
 const dossier=caseOptions?field('Мотив убийцы','motive',caseFile.motive,'text','list="case-motives"')+
  `<datalist id="case-motives">${caseOptions.motives.map(motive=>opt(motive,motive)).join('')}</datalist>`+
  caseModes(caseOptions,caseFile.mode)+
  select('Исход партии','outcome',recorded(caseOptions.outcomes,caseFile.outcome))+
  '<p class="muted">Если исход определяет победителя, отметки победы обновятся при сохранении.</p>':''
 const arena=arenas.length||m.arena?select('Арена','arena',opt('','Не указана')+
  (m.arena&&!arenas.some(x=>x.id===m.arena.id)?opt('previous',m.arena.name,true):'')+
  arenas.map(x=>opt(x.id,x.name,x.id===m.arena?.id)).join('')):''
 const first=rich?select('Кто ходил первым','firstPlayer',opt('','Не указан')+m.players.map((p,i)=>opt(i,p.name,i===m.firstPlayer)).join('')):''
 const play=cooperative?select('Исход команды','outcome',Object.entries(teamOutcomes).map(([key,label])=>opt(key,label,key===m.outcome)).join('')):
  ship?select('Победившая фракция','faction',choices(shipFactions,m.faction,'Не указана'),'required'):
  teams?select('Победившая команда','teamWinner',['A','B'].map(team=>opt(team,'Команда '+team,m.teamWinner===team)).join('')):''
 const note=rich?'<label>Заметка о партии<textarea name="note" rows="3" maxlength="1000">'+e(m.note)+'</textarea></label>':''
 const tableFields=(m.tableFields||[]).map(f=>{
  const def=g?.matchFields?.find(row=>row.id===f.id),number=typeof f.value==='number'
  return field(f.label,'table-'+f.id,f.value,number?'number':'text',`${def?.required?'required ':''}${number?`step="1" ${def?.min!=null?'min="'+def.min+'"':''}`:'maxlength="500"'}`)
 }).join('')
 const tableWinner=tableRule?.type==='side'?select('Победившая сторона','tableSide',tableRule.sides.map(side=>opt(side.id,side.label,side.label===m.tableSide)).join('')):
  meansChoice?select('Победитель','tableWinner',opt('','Выберите')+m.players.map((p,i)=>opt(i,p.name,p.win)).join(''),'required'):''
 modal('Редактировать матч',field('Дата партии','date',m.date,'date','required')+arena+dossier+first+play+
  (mode==='cooperative'?field('Миссия / сценарий','mission',m.mission,'text','maxlength="120"'):'')+
  '<label>Коробки и наборы<textarea name="boxes" rows="3">'+e(m.boxes.join('\n'))+'</textarea></label>'+note+tableFields+tableWinner+fields+submit('Сохранить изменения'),fd=>{
   const next={...m,date:fd.get('date'),boxes:[...new Set(fd.get('boxes').split(/\r?\n/).map(x=>x.trim()).filter(Boolean))]}
   const selectedArena=arenas.find(x=>x.id===fd.get('arena'))
   if(selectedArena)next.arena={id:selectedArena.id,name:selectedArena.name,source:selectedArena.source}
   else if(fd.has('arena')&&fd.get('arena')!=='previous')delete next.arena
   if(caseOptions)next.caseFile={...caseFile,motive:fd.get('motive').trim(),mode:validCaseMode(caseOptions,fd.get('caseMode')),outcome:fd.get('outcome')}
   if(rich){
    next.note=fd.get('note').trim()
    if(fd.get('firstPlayer')==='')delete next.firstPlayer;else next.firstPlayer=Number(fd.get('firstPlayer'))
    if(fd.has('outcome'))next.outcome=fd.get('outcome')
    if(fd.has('faction'))next.faction=fd.get('faction')
    if(fd.has('teamWinner'))next.teamWinner=fd.get('teamWinner')
    if(fd.has('mission'))next.mission=fd.get('mission').trim()
   }
   const required=caseWinner(caseOptions,next.caseFile?.outcome)
   if(m.tableFields)next.tableFields=m.tableFields.map(f=>({...f,value:typeof f.value==='number'?Number(fd.get('table-'+f.id)):fd.get('table-'+f.id).trim()}))
   const wonSide=g&&resolveWidgetSide(g,Object.fromEntries((next.tableFields||[]).map(f=>[f.id,f.value])),fd.get('tableSide'))
   if(wonSide)next.tableSide=wonSide.label
   next.players=m.players.map((p,j)=>{
    const selected=fd.get('actor'+j),roster=catalog.find(r=>r.id===selected)
    const result={...p,name:fd.get('name'+j).trim(),win:fd.has('win'+j)}
    if(selected!==null&&selected!=='previous'){
     result.actor=roster?.name||'';result.source=g.showCharacterSource===false?'':roster?.source||''
     if(caseOptions)result.role=roster?.id||''
     if(roleJournal||hasTableWidgets(g))result.role=roster?.id||''
    }
    if(fd.has('actorText'+j))result.actor=fd.get('actorText'+j).trim()
    if(ship){result.faction=fd.get('side'+j);result.win=Boolean(next.faction&&result.faction===next.faction)}
    if(rim){result.ship=fd.get('ship'+j).trim();result.ambition=fd.get('ambition'+j).trim();result.fame=Number(fd.get('fame'+j))}
    if(roleJournal)result.survived=!fd.has('out'+j)
    else if(p.survived!=null)result.survived=fd.has('survived'+j)
    if(teams)result.team=fd.get('team'+j)
    if(!tracksHealth(g))delete result.health
    else if(p.health){const hp=fd.get('hp'+j);result.health={...p.health,hp:hp===''?null:Number(hp)}}
    if(caseOptions){
     result.role=caseRole(g,result)
     if(required)result.win=result.role===required
    }
    if(wonSide)result.win=wonSide.roles.includes(result.role)
    if(labels.length)result.points=labels.map((_,k)=>Number(fd.get('points'+j+'-'+k)))
    if(fd.has('level'+j)){
     const level=Number(fd.get('level'+j)),bonus=Number(fd.get('bonus'+j))
     if(!separateEquipment||p.power==null||level!==p.level||bonus!==equipmentStrength(p)){
      result.level=level;result.bonus=separateEquipment?equipmentStrength({bonus}):bonus
      result.power=strength(result,separateEquipment)
     }
    }
    return result
   })
   requireNames(next.players)
   if(roleJournal)validateJournalRoles(g,next.players)
   if(house&&next.players.some(p=>!p.actor)||house&&new Set(next.players.map(p=>p.actor)).size!==next.players.length)throw Error('Укажите разные дома')
   if(cooperative||teams)next.players=teamResults(next.players,{mode:cooperative?'cooperative':'teams',outcome:next.outcome,teamWinner:next.teamWinner})
   if(labels.length)next.players=scored(next.players).map((p,j)=>meansChoice?{...p,win:j===Number(fd.get('tableWinner'))}:p)
   const issue=caseIssue(caseOptions,next.players,next.caseFile?.outcome)
   if(issue||!cooperative&&!ship&&!next.players.some(p=>p.win))throw Error(issue||'Отметьте победителя.')
   return change(db=>{db.matches[db.matches.findIndex(x=>x.id===id)]=next;remember(db,next.players)},null,'Матч обновлён')
  },{returnTo:true,guardEdits:true})
}
on({
 addSeat:()=>seats(),removeSeat:k=>seats(k),
 randomDraft:()=>randomDraft(),
 tournamentDraft:tournament,
 adjustHealth:key=>{
  const [name,shift]=key.split(':'),input=$('#match').elements[name]
  input.value=Math.min(999,Math.max(0,Number(input.value)+Number(shift)));input.dispatchEvent(new Event('input',{bubbles:true}))
 },
 addPoint:key=>{
  const [name,step='1']=key.split(':')
  const input=$('#match').elements[name]
  if(!input.disabled){input.value=Number(input.value)+Number(step);input.dispatchEvent(new Event('input',{bubbles:true}))}
 },
 consumeTile:()=>{
  const d=read($('#match'))
  if(d.tiles&&remainingTiles(ctx.game,d)>0){d.tiles.used++;draft(key(),d);updateMatch()}
 },
 draftPick:()=>{
  const d=read($('#match'))
  modal('Перебросить бойца',d.players.map((p,k)=>btn('rerollFighter',p.name.trim()||'Игрок '+(k+1),'shuffle','',k)).join(''))
 },
 rerollFighter:k=>{const d=read($('#match'));ctx.actions.close();randomDraft(Number(k),d)},
 clearFilters:()=>{filtersByScope.delete(journalScope()?.id||'');renderKeepingFocus()},
 newMatch:()=>modal('Выберите игру',ctx.games.map(g=>btn('go',g.name,'book','','game/'+g.id)).join('')),
 editMatch,matchDetail:id=>{
  const m=ctx.db.matches.find(m=>m.id===id)
  if(m.legend)return legendDetail(m)
  const game=ctx.games.find(g=>g.id===m.game),issue=storedCaseIssue(game,m),quest=m.dungeonQuest,cyclades=m.cyclades
  const teamDetails=cyclades?cycladesGroups(cyclades.format).flatMap(({id,indices})=>{
   const players=indices.map(index=>m.players[index])
   const name=indices.length>1?'Команда '+id:players[0].name
   return [
    ...(indices.length>1?[[name+' · Метрополии',players.reduce((sum,p)=>sum+p.points[0],0)]]:[]),
    ['Золото · '+name,cyclades.gold[id]]
   ]
  }):[]
  modal(m.title,`<p>${fmt(m.date)}${m.boxes.length?' · '+e(m.boxes.join(', ')):''}</p>
   ${[
    ['Исход',quest?dungeonStatuses[quest.status]:teamOutcomes[m.outcome]],['Фракция',m.faction],[quest?'Сценарий':'Миссия',m.mission],['Злодей',m.adventure?.villain],
    ['Режим игры',dungeonModes[quest?.mode]||cycladesModes[cyclades?.mode]],['Владыка',quest?.overlord],
    ['Приспешники',m.adventure?.minions?.join(', ')],['Команда-победитель',m.teamWinner],['Первый ход',m.players[m.firstPlayer]?.name],
    ['Время партии',m.duration==null?'':durationText(m.duration)],['Осталось тайлов',m.tiles],['Победившая сторона',m.tableSide],
    ...teamDetails,...(m.tableFields||[]).map(r=>[r.label,r.value]),...(m.summary||[]).map(r=>[r.label,r.value])
   ].filter(([,value])=>value!=null&&value!=='').map(([label,value])=>'<p>'+e(label)+' · '+e(value)+'</p>').join('')}
   ${m.note?'<p class="match-note">'+e(m.note)+'</p>':''}
   ${issue?'<p class="case-status">'+e(issue)+'</p>':''}
   ${m.arena?'<p>Арена · '+e(m.arena.name)+' · '+e(m.arena.source)+'</p>':''}
   ${m.caseFile?'<div class="log">'+[['Мотив',m.caseFile.motive],['Режим',m.caseFile.mode],['Сценарий (старая запись)',m.caseFile.mode?'':m.caseFile.scenario],['Исход',m.caseFile.outcome]]
    .filter(([,value])=>value).map(([label,value])=>'<div>'+label+' · '+e(value)+'</div>').join('')+'</div>':''}
   ${m.players.map(p=>`<div class="log"><b>${p.win?'★ ':''}${e(p.name)} ${p.total!=null?' · '+e(p.total)+' очк.':''}</b>
   ${p.actor?'<div>'+e(p.actor)+(p.source?' · '+e(p.source):'')+'</div>':''}
   ${quest?`<div>Опыт · ${e(p.xp)} · Золото · ${e(p.gold)}</div>
    ${p.equipment?'<div>Снаряжение · '+e(p.equipment)+'</div>':''}${p.talents?'<div>Таланты · '+e(p.talents)+'</div>':''}`:''}
   ${cyclades?`<div>Цвет фракции · ${e(p.colors.map(color=>cycladesColors[color]?.[0]).join(', '))}</div>
    ${p.cycladesHeroes.length?`<div>Герои · ${e(p.cycladesHeroes.map(hero=>hero.name).join(', '))}</div>`:''}`:''}
    ${p.remainingResources==null?'':'<div>Остаток ресурсов на складе · '+e(p.remainingResources)+'</div>'}
   ${p.level!=null?'<div>Уровень '+e(p.level)+' · Сила '+e(p.power)+'</div>':''}
   ${[p.meepleName,p.team?'Команда '+p.team:'',p.faction,p.ship,p.ambition,p.fame==null?'':'Слава '+p.fame,p.survived==null?'':p.survived?'Выжил':'Выбыл'].filter(Boolean).map(value=>'<div>'+e(value)+'</div>').join('')}
   ${/^#[\da-f]{6}$/i.test(p.color||'')?'<span class="seat-swatch" title="Цвет игрока" style="--seat-color:'+e(p.color)+'"></span>':''}
   ${tracksHealth(game)&&p.health?'<div>HP · '+e(p.health.hp??'—')+(p.health.sidekicks.length?' · '+e(p.health.sidekicks.map(side=>side.name+' '+(side.hp??'—')).join(', ')):'')+'</div>':''}
   ${(m.labels||[]).map((n,k)=>'<div>'+e(n)+' · '+e(p.points[k])+'</div>').join('')}</div>`).join('')}
   ${m.battles?.length?'<h3>Бои</h3>'+m.battles.map(battleLine).join(''):''}${btn('editMatch',quest?'Редактировать попытку':'Редактировать матч','edit','',id)}${btn('deleteMatch','Удалить запись','trash','danger',id)}`)
 },deleteMatch:id=>{
  const quest=ctx.db.matches.find(m=>m.id===id)?.dungeonQuest
  return confirmAction(quest?'Удалить попытку?':'Удалить матч?',
   quest?'Прогресс кампании пересчитается.':'Рейтинг пересчитается. Отменить удаление нельзя.',
   'Удалить',()=>change(db=>{
    const removed=db.matches.find(m=>m.id===id)
    db.matches=db.matches.filter(m=>m.id!==id)
    if(removed?.legend)pruneUnusedPhotos(db)
   }))
 }
})

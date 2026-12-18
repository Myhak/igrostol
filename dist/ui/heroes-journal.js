import {btn,boxNames,change,check,ctx,draft,e,field,guard,i,modal,namesList,on,opt,plainField,remember,
 renderKeepingFocus,requireNames,select,sources,submit,takeDraftTimers,today,uid} from './common.js'
import {elapsedTime,heroesStandings} from '../engine/records.js'
import {draftActors,visibleRoster} from '../engine/table-widgets.js'
import {animateEntrance} from './motion.js'
import {collectionFor} from '../storage/index.js'

const draftKey=g=>g.id+'-match'
const emptySeat=()=>({name:'',role:'',points:[],remainingResources:null})
const scoreIcons=['tower','layers','chest','sword','diamond','star']
const factionIcons={
 mushroom:'sprig',werewolves:'claw',archons:'tower',lizards:'wave','dark-elves':'spade',cyclops:'target',
 humans:'helmet',undead:'skull',dwarves:'factory',orcs:'fist',elves:'bird',nagas:'trident',
 gremlins:'chest',mechanisms:'settings',elementals:'bolt',demons:'horns',halflings:'tent',cultists:'hood'
}

function factionOptions(g,boxes,selected){
 const available=visibleRoster(g,boxes)
 const groups=[...new Set(available.map(row=>row.source))]
 return opt('','Выберите фракцию')+groups.map(source=>
  `<optgroup label="${e(source)}">${available.filter(row=>row.source===source).map(row=>opt(row.id,row.name,selected===row.id)).join('')}</optgroup>`
 ).join('')
}
const scoresEntered=players=>players.every(p=>p.points.some(value=>value!==''&&value!=null))

function resultText(data,result){
 if(!scoresEntered(data.players))return 'Введите ПО каждого игрока, чтобы увидеть результат.'
 if(result.needsResources)return 'Ничья по ПО. Укажите остаток ресурсов у лидеров.'
 const winners=result.players.flatMap((p,j)=>p.win?[p.name.trim()||'Игрок '+(j+1)]:[])
 return (winners.length>1?'Совместная победа · ':'Победитель · ')+winners.join(', ')
}

function seatsMarkup(g,data,editing,result){
 const ready=scoresEntered(data.players)
 return data.players.map((p,j)=>{
  const faction=g.roster.find(row=>row.id===p.role)
  const tied=ready&&result.tied.includes(j)
  const won=ready&&result.players[j].win
  const fields=g.scores.map((label,k)=>`<label class="heroes-score">${i(scoreIcons[k]||'star',18)}<span>${e(label)}</span>
   <input type="number" step="1" name="hero-score-${j}-${k}" value="${e(p.points[k])}" placeholder="0"></label>`).join('')
  return `<fieldset class="heroes-sheet" data-hero-seat="${j}" ${won?'data-winner':''}>
   <legend>Игрок ${j+1}</legend>
   <div class="heroes-identity">
    <span class="heroes-seal" data-faction="${e(p.role||'')}" aria-hidden="true">${i(factionIcons[p.role]||'aether-gate',32)}</span>
    ${field('Имя или профиль','hero-name-'+j,p.name,'text','required list="names" maxlength="80"')}
    ${select('Фракция','hero-faction-'+j,factionOptions(g,data.extras,p.role),'required')}
   </div>
   <p class="heroes-trait" ${faction?.note?'':'hidden'}>${e(faction?.note)}</p>
   <div class="heroes-points" role="group" aria-label="Источники победных очков">${fields}</div>
   <div class="heroes-reserve" ${tied?'':'hidden'}>
    ${plainField('Остаток ресурсов на складе','hero-resources-'+j,p.remainingResources,'number',`min="0" step="1" ${tied?'required':'disabled'}`)}
   </div>
   <div class="heroes-total"><span>Итого</span><output aria-label="Итого ПО, игрок ${j+1}">${result.players[j].total}</output><abbr title="Победные очки">ПО</abbr>
    <span class="heroes-victory" ${won?'':'hidden'}>${i('trophy',17)}Победа</span>
   </div>
   ${!editing&&data.players.length>g.players.min?btn('heroesRemoveSeat','Убрать игрока','', 'subtle',j):''}
  </fieldset>`
 }).join('')
}

function fieldsMarkup(g,data,editing=false){
 const result=heroesStandings(data.players)
 const extras=g.expansions.filter(box=>box.id!=='base')
 return `<div class="heroes-fields" data-heroes-fields>
  <div class="heroes-toolbar">${field('Дата партии','date',data.date,'date','required')}
   ${extras.length?`<fieldset class="heroes-boxes"><legend>Дополнительные коробки</legend><div class="inline">${extras.map(box=>check(box.name,'extras',box.id,data.extras.includes(box.id))).join('')}</div></fieldset>`:''}
   ${!editing&&g.draft?btn('heroesDraft',g.draft.label,'dice'):''}
  </div>
  ${namesList()}
  <div class="heroes-section"><h2>Итоги партии</h2>
   ${!editing?btn('heroesAddSeat','Добавить игрока','plus','','',data.players.length>=g.players.max?'disabled':''):''}</div>
  <div class="heroes-seats">${seatsMarkup(g,data,editing,result)}</div>
  <div class="heroes-outcome">
   <label>Заметка о партии<textarea name="note" rows="2" maxlength="1000">${e(data.note)}</textarea></label>
   <div class="heroes-save">
    <p data-heroes-status role="status">${e(resultText(data,result))}</p>
    ${submit(editing?'Сохранить изменения':'Записать в журнал')}
   </div>
  </div>
 </div>`
}

export function heroesJournal(g){
 const data=ctx.db.drafts[draftKey(g)]??{
  date:today(),note:'',extras:collectionFor(ctx.db,g)||[],players:Array.from({length:g.players.min},emptySeat)
 }
 return `<section class="atlas-table heroes-journal">
  <header class="heroes-banner">
   <div><h1>Герои III</h1><p>Походный журнал</p></div>
   <div class="heroes-map" aria-hidden="true">${i('aether-gate',168)}</div>
  </header>
  <form id="heroes-match">${fieldsMarkup(g,data)}</form>
  ${sources(g)}
 </section>`
}

function readHeroes(form,g){
 const fd=new FormData(form)
 return {date:fd.get('date'),note:fd.get('note'),extras:fd.getAll('extras'),
  players:[...form.querySelectorAll('[data-hero-seat]')].map((_,j)=>{
   const resources=form.elements['hero-resources-'+j].value
   return {name:fd.get('hero-name-'+j),role:fd.get('hero-faction-'+j)||'',
    points:g.scores.map((_,k)=>fd.get('hero-score-'+j+'-'+k)??''),
    remainingResources:resources===''?null:Number(resources)}
  })}
}

function refreshHeroes(form,g,data,boxesChanged=false){
 const result=heroesStandings(data.players),ready=scoresEntered(data.players)
 const status=form.querySelector('[data-heroes-status]'),message=resultText(data,result)
 if(status.textContent!==message)status.textContent=message
 for(const [j,seat] of [...form.querySelectorAll('[data-hero-seat]')].entries()){
  const p=data.players[j],actor=form.elements['hero-faction-'+j]
  if(boxesChanged){
   actor.innerHTML=factionOptions(g,data.extras,p.role)
   p.role=actor.value
  }
  const faction=g.roster.find(row=>row.id===p.role)
  const seal=seat.querySelector('.heroes-seal'),icon=factionIcons[p.role]||'aether-gate'
  if(seal.dataset.icon!==icon){seal.innerHTML=i(icon,32);seal.dataset.icon=icon}
  if(seal.dataset.faction!==p.role){
   seal.dataset.faction=p.role||''
   animateEntrance(seal,'banner')
  }
  const trait=seat.querySelector('.heroes-trait'),note=faction?.note||''
  if(trait.textContent!==note)trait.textContent=note
  trait.hidden=!note
  const tied=ready&&result.tied.includes(j),resources=form.elements['hero-resources-'+j]
  seat.querySelector('.heroes-reserve').hidden=!tied
  resources.disabled=!tied;resources.required=tied
  const output=seat.querySelector('output'),value=String(result.players[j].total)
  if(output.textContent!==value)output.textContent=value
  const won=ready&&result.players[j].win
  if(won&&!seat.hasAttribute('data-winner'))animateEntrance(seat.querySelector('.heroes-victory'),'gilt')
  seat.toggleAttribute('data-winner',won)
  seat.querySelector('.heroes-victory').hidden=!won
 }
}

function matchData(g,data){
 if(data.players.length<g.players.min||data.players.length>g.players.max)throw Error('Проверьте число игроков.')
 if(!scoresEntered(data.players))throw Error('Введите ПО каждого игрока. Для нулевого результата укажите 0.')
 requireNames(data.players)
 const available=visibleRoster(g,data.extras)
 const rows=data.players.map(p=>{
  const faction=available.find(row=>row.id===p.role)
  if(!faction)throw Error('Выберите фракцию каждого игрока из отмеченных коробок.')
  const points=p.points.map(Number)
  if(points.some(value=>!Number.isSafeInteger(value)))throw Error('Введите целые числа ПО.')
  return {...p,name:p.name.trim(),points,actor:faction.name,source:faction.source}
 })
 if(new Set(rows.map(p=>p.role)).size!==rows.length)throw Error('Выберите разные фракции для всех игроков.')
 const result=heroesStandings(rows)
 if(result.needsResources)throw Error('Укажите остаток ресурсов на складе у игроков с равными ПО.')
 if(result.players.some(p=>!Number.isSafeInteger(p.total)))throw Error('Проверьте сумму победных очков.')
 const players=result.players.map(({remainingResources,...p},j)=>result.tied.includes(j)?{...p,remainingResources}:p)
 return {date:data.date,note:data.note.trim(),boxes:boxNames(g,data.extras),labels:[...g.scores],players}
}

export function editHeroesMatch(g,record){
 const data={date:record.date,note:record.note||'',players:record.players,
  extras:g.expansions.filter(box=>record.boxes.includes(box.name)).map(box=>box.id)}
 modal('Редактировать партию',fieldsMarkup(g,data,true),(_,form)=>{
  const updated={...record,...matchData(g,readHeroes(form,g))}
  return change(db=>{
   db.matches[db.matches.findIndex(m=>m.id===record.id)]=updated
   remember(db,updated.players)
  },null,'Матч обновлён')
 },{returnTo:true,guardEdits:true})
}

document.addEventListener('input',ev=>{
 const form=ev.target.form
 if(!form?.querySelector('[data-heroes-fields]'))return
 const g=ctx.game,data=readHeroes(form,g)
 refreshHeroes(form,g,data,ev.target.name==='extras')
 if(form.id==='heroes-match')draft(draftKey(g),data)
})

document.addEventListener('submit',guard(ev=>{
 const form=ev.target
 if(form.id!=='heroes-match')return
 ev.preventDefault()
 const g=ctx.game,record={id:uid(),game:g.id,title:g.name,...matchData(g,readHeroes(form,g))}
 return change(db=>{
  const duration=elapsedTime(takeDraftTimers(db,g.id)?.game,Date.now())
  if(duration)record.duration=duration
  remember(db,record.players)
  db.matches.unshift(record)
  delete db.drafts[draftKey(g)]
 },'journal/'+g.id,'Партия записана')
}))

function resizeSeats(index){
 const form=ctx.game&&document.querySelector('#heroes-match')
 if(!form)return
 const g=ctx.game,data=readHeroes(form,g)
 if(index==null){
  if(data.players.length>=g.players.max)return
  data.players.push(emptySeat())
 }else{
  if(data.players.length<=g.players.min)return
  data.players.splice(index,1)
 }
 draft(draftKey(g),data)
 renderKeepingFocus(['heroesAddSeat'])
 if(index==null)document.querySelector(`[name="hero-name-${data.players.length-1}"]`)?.focus()
}

on({
 heroesAddSeat:()=>resizeSeats(),
 heroesRemoveSeat:index=>resizeSeats(Number(index)),
 heroesDraft:(_,button)=>{
  const form=button.form,g=ctx.game,data=readHeroes(form,g)
  const picks=draftActors(g,data.players.length,data.extras,data.players.map(p=>p.role))
  for(const [j,id] of picks.entries())form.elements['hero-faction-'+j].value=data.players[j].role=id
  refreshHeroes(form,g,data)
  draft(draftKey(g),data)
 }
})

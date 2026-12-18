import {btn,change,check,ctx,draft,e,field,guard,modal,namesList,opt,players,remember,renderKeepingFocus,select,submit,today,uid} from './common.js'
import {animateEntrance} from './motion.js'
import {cycladesColors,cycladesFormats,cycladesMatch,cycladesModes,cycladesStandings} from '../engine/cyclades.js'

const draftKey=g=>g.id+'-match'
const emptySeat=()=>({name:'',colors:['',''],points:[null],heroes:[]})
const valueAsCount=value=>value==null||value===''?null:Number(value)
const formatLabel=({mode,size})=>cycladesModes[mode]+(mode==='duel'?'':' · '+players(size))
const sideName=(data,group)=>group.indices.length===2?'Команда '+group.id:
 data.players[group.indices[0]]?.name.trim()||'Игрок '+group.id
const colorOptions=selected=>opt('','Выберите цвет')+Object.entries(cycladesColors).map(([id,[label]])=>opt(id,label,id===selected)).join('')

function draftFor(g){
 return ctx.db.drafts[draftKey(g)]||{
  format:'standard3',date:today(),extras:[],note:'',minutes:null,gold:{},players:Array.from({length:3},emptySeat)
 }
}

function colorMark(id){
 const color=cycladesColors[id]?.[1]
 return color?`<span class="cyclades-color" style="--faction-color:${color}"></span>`:''
}

function seatMarkup(g,data,index){
 const seat=data.players[index],duel=data.format==='duel'
 const heroes=g.roster.filter(hero=>hero.expansion==='base'||data.extras.includes(hero.expansion))
 return `<fieldset class="cyclades-seat" data-cyclades-seat="${index}">
  <legend>Игрок ${index+1}</legend>
  <div class="cyclades-name">${field('Имя или профиль','cyclades-name-'+index,seat.name,'text','required list="names" maxlength="80"')}
   <span class="cyclades-colors" aria-hidden="true">${seat.colors.map(colorMark).join('')}</span></div>
  <div class="cyclades-pair">${select(duel?'Цвет первой фракции':'Цвет фракции','cyclades-color-'+index,colorOptions(seat.colors[0]),'required')}
   ${duel?select('Цвет второй фракции','cyclades-color-two-'+index,colorOptions(seat.colors[1]),'required'):''}</div>
  ${field('Метрополии к концу партии','cyclades-metros-'+index,seat.points[0],'number','min="0" step="1" required placeholder="0"')}
  ${heroes.length?`<details class="cyclades-heroes"><summary>Герои</summary><div class="cyclades-hero-options">${heroes.map(hero=>
   check(hero.name,'cyclades-heroes-'+index,hero.id,seat.heroes.includes(hero.id))).join('')}</div></details>`:''}
 </fieldset>`
}

function goldMarkup(data,result){
 return `<div class="cyclades-gold" data-cyclades-gold ${result.tied.length?'':'hidden'}>
  ${result.groups.map(group=>{
   const tied=result.tied.includes(group.id),id='cyclades-gold-'+group.id
   return `<div data-cyclades-tie="${group.id}" ${tied?'':'hidden'}>
    ${field('Золото · '+sideName(data,group),id,group.gold,'number',`min="0" step="1" ${tied?'required':'disabled'}`)}
   </div>`
  }).join('')}
 </div>`
}

function resultText(data,result){
 if(result.groups.some(group=>group.total===null))return 'Введите метрополии каждого игрока, включая ноль.'
 if(!result.winners.length)return 'Равенство по метрополиям. Укажите остаток золота у лидеров.'
 const winners=result.groups.filter(group=>result.winners.includes(group.id)).map(group=>sideName(data,group))
 return (winners.length>1?'Совместная победа · ':'Победитель · ')+winners.join(', ')
}

function fieldsMarkup(g,data,editing=false){
 const result=cycladesStandings(data),teams=cycladesFormats[data.format].mode==='teams'
 return `<div class="cyclades-fields" data-cyclades-fields data-format="${e(data.format)}" data-game="${e(g.id)}">
  <div class="cyclades-pair cyclades-meta">
   ${field('Дата партии','date',data.date,'date','required')}
   ${select('Режим игры','cyclades-format',Object.entries(cycladesFormats).map(([id,format])=>opt(id,formatLabel(format),id===data.format)).join(''))}
  </div>
  ${g.expansions.filter(box=>box.id!=='base').map(box=>check(box.name,'cyclades-box',box.id,data.extras.includes(box.id))).join('')}
  ${namesList()}
  <h2>Итоги партии</h2>
  ${teams?`<div class="cyclades-teams">${result.groups.map(group=>`<section class="cyclades-team">
   <header><h3>Команда ${group.id}</h3><span data-cyclades-team="${group.id}">${group.total===null?'':group.total+' метроп.'}</span></header>
   <div class="cyclades-seats">${group.indices.map(index=>seatMarkup(g,data,index)).join('')}</div>
  </section>`).join('')}</div>`:`<div class="cyclades-seats">${data.players.map((_,index)=>seatMarkup(g,data,index)).join('')}</div>`}
  <section class="cyclades-result" data-victory="${Boolean(result.winners.length)}">
   <p role="status" data-cyclades-result>${e(resultText(data,result))}</p>
   ${goldMarkup(data,result)}
  </section>
  <details class="cyclades-notes" ${data.note||data.minutes!=null?'open':''}>
   <summary>Длительность и заметка</summary>
   ${field('Длительность, мин','cyclades-duration',data.minutes,'number','min="1" step="1"')}
   <label>Заметка о партии<textarea name="cyclades-note" rows="2" maxlength="1000">${e(data.note)}</textarea></label>
  </details>
  ${submit(editing?'Сохранить изменения':'Записать в журнал')}
 </div>`
}

export function cycladesJournal(g){
 return `<section class="marble-table marble-journal">
  <header class="cyclades-banner">
   <div><h1>Журнал Киклад</h1><p>${e(g.edition)}</p></div>
   ${btn('go','Все партии','book','','journal/'+g.id)}
  </header>
  <form id="cyclades-match">${fieldsMarkup(g,draftFor(g))}</form>
 </section>`
}

function readCyclades(fields){
 const form=fields.closest('form'),fd=new FormData(form),format=fields.dataset.format
 return {
  format,date:fd.get('date'),extras:fd.getAll('cyclades-box'),note:fd.get('cyclades-note'),minutes:valueAsCount(fd.get('cyclades-duration')),
  gold:Object.fromEntries([...fields.querySelectorAll('[data-cyclades-tie]')].map(node=>[
   node.dataset.cycladesTie,valueAsCount(node.querySelector('input').value)
  ])),
  players:[...fields.querySelectorAll('[data-cyclades-seat]')].map((_,index)=>({
   name:fd.get('cyclades-name-'+index), colors:[fd.get('cyclades-color-'+index),fd.get('cyclades-color-two-'+index)].filter(value=>value!==null),
   points:[valueAsCount(fd.get('cyclades-metros-'+index))],heroes:fd.getAll('cyclades-heroes-'+index)
  }))
 }
}

function updateResult(fields,data){
 const result=cycladesStandings(data)
 const status=fields.querySelector('[data-cyclades-result]'),text=resultText(data,result)
 const victory=String(Boolean(result.winners.length))
 if(status.parentElement.dataset.victory!==victory){
  status.parentElement.dataset.victory=victory
  if(result.winners.length)animateEntrance(status,'laurel')
 }
 if(status.textContent!==text)status.textContent=text
 fields.querySelector('[data-cyclades-gold]').hidden=!result.tied.length
 for(const group of result.groups){
  const row=fields.querySelector('[data-cyclades-tie="'+group.id+'"]'),input=row.querySelector('input')
  const tied=result.tied.includes(group.id),total=fields.querySelector('[data-cyclades-team="'+group.id+'"]')
  row.hidden=!tied
  row.querySelector('label').textContent='Золото · '+sideName(data,group)
  input.disabled=!tied;input.required=tied
  if(total)total.textContent=group.total===null?'':group.total+' метроп.'
 }
}

document.addEventListener('input',ev=>{
 const fields=ev.target.closest?.('[data-cyclades-fields]')
 if(!fields||ctx.busy)return
 const g=ctx.games.find(game=>game.id===fields.dataset.game),data=readCyclades(fields),form=ev.target.form
 const main=form.id==='cyclades-match',name=ev.target.name
 if(name==='cyclades-format'||name==='cyclades-box'){
  if(name==='cyclades-format'){
   data.format=ev.target.value
   const {size,mode}=cycladesFormats[data.format]
   data.players=Array.from({length:size},(_,index)=>{
    const p=data.players[index]||emptySeat()
    return {...p,colors:mode==='duel'?[p.colors[0],p.colors[1]||'']:p.colors.slice(0,1)}
   })
   data.gold={}
  }
  if(main){draft(draftKey(g),data);renderKeepingFocus()}
  else{fields.outerHTML=fieldsMarkup(g,data,true);form.elements.namedItem(name)?.focus({preventScroll:true})}
  return
 }
 updateResult(fields,data)
 const seat=ev.target.closest('[data-cyclades-seat]')
 if(seat&&name.startsWith('cyclades-color-'))
  seat.querySelector('.cyclades-colors').innerHTML=data.players[Number(seat.dataset.cycladesSeat)].colors.map(colorMark).join('')
 if(main)draft(draftKey(g),data)
})

document.addEventListener('submit',guard(ev=>{
 if(ev.target.id!=='cyclades-match')return
 ev.preventDefault()
 if(ctx.busy)return
 const g=ctx.game,record={id:uid(),game:g.id,title:g.name,...cycladesMatch(g,readCyclades(ev.target.querySelector('[data-cyclades-fields]')))}
 return change(db=>{
  remember(db,record.players)
  db.matches.unshift(record)
  delete db.drafts[draftKey(g)]
 },'journal/'+g.id,'Партия записана')
}))

export function editCycladesMatch(g,record){
 const data={
  format:record.cyclades.format,date:record.date,extras:g.expansions.filter(box=>record.boxes.includes(box.name)).map(box=>box.id),
  note:record.note||'',minutes:record.duration==null?null:record.duration/60000,gold:record.cyclades.gold,
  players:record.players.map(p=>({...p,heroes:p.cycladesHeroes.map(hero=>hero.id)}))
 }
 modal('Редактировать партию',fieldsMarkup(g,data,true),(_,form)=>{
  const updated={...record,...cycladesMatch(g,readCyclades(form.querySelector('[data-cyclades-fields]')))}
  return change(db=>{
   db.matches[db.matches.findIndex(m=>m.id===record.id)]=updated
   remember(db,updated.players)
  },null,'Партия обновлена')
 },{returnTo:true,guardEdits:true})
}

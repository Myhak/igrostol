import {copy as themeCopy,trackerLayout} from './design.js'
import {ctx,$,on,btn,ib,e,i,uid,today,modal,change,guard,heading,banner,extras,field,check,select,opt,submit,namesList,requireNames,remember,boxNames,sources,draft,confirmAction,markDialogDirty} from './common.js'
import {strength,combat,genderOf,toggleGender,rollEscape} from '../engine/records.js'
import {battleLine,recordBar} from './journal.js'
import {collectionFor} from '../storage/index.js'
const colors=['#ed6655','#3988d5','#379056','#e39b16','#9a59c8','#15a5a0','#de5998','#57586a']
const seat=j=>({name:'',color:colors[j%colors.length]})
const key=()=>ctx.id+'-start'
const current=()=>ctx.db.trackers[ctx.id]
const maxCounter=99999
const bounds=(p,attr)=>attr==='power'?[p.level-maxCounter,p.level+maxCounter]:[attr==='level'?1:-maxCounter,maxCounter]
function read(form){
 const fd=new FormData(form)
 return {extras:fd.getAll('extras'),players:[...form.querySelectorAll('.seat')].map((_,j)=>({name:fd.get('n'+j),color:fd.get('c'+j)}))}
}
function start(g){
 const d=ctx.db.drafts[key()]||{extras:collectionFor(ctx.db,g)||[],players:Array.from({length:g.players.min},(_,j)=>seat(j))}
 const layout=trackerLayout(g)
 const content=`<form id="start" class="split"><div class="stack">${layout?'':banner(g)}<section class="panel stack">${extras(g,d.extras)}${btn('trackerExtra','Своё дополнение','plus')}${sources(g)}</section></div>
 <section class="panel stack"><h2>Участники</h2>${namesList()}
 ${d.players.map((p,j)=>`<div class="seat">${field('Цвет','c'+j,p.color,'color')}${field('Игрок '+(j+1),'n'+j,p.name,'text','required list="names" maxlength="80"')}${d.players.length>g.players.min?ib('removePlayer','minus','Убрать игрока',j):''}</div>`).join('')}
 ${d.players.length<g.players.max?btn('addPlayer','Добавить игрока','plus'):''}${submit('Начать партию')}</section></form>`
 const goal='Победа на уровне '+g.goal
 return layout?dungeon(g,goal,content):heading(g,goal,btn('go','Настройки','settings','','admin/'+g.id))+content
}
function adjust(p,k,attr,label){
 const value=attr==='power'?strength(p):p[attr], [min,max]=bounds(p,attr)
 return `<div class="counter bg-tracker counter-${attr}"><span class="bg-tracker__label">${label}</span>${ib('adjust','minus','Уменьшить · '+label,k+':'+attr+':-1',value<=min?'disabled':'')}
 <button class="bg-tracker__value" data-do="number" data-k="${k}:${attr}" ${String(value).length>3?'data-wide-number':''} aria-label="${e(label+' '+value+' · Ввести вручную')}" title="Ввести вручную">${value}</button>${ib('adjust','plus','Увеличить · '+label,k+':'+attr+':1',value>=max?'disabled':'')}</div>`
}
function dungeon(g,meta,content){
 return recordBar(g,'score-tracker')+`<section class="dungeon-table stack">
 <header class="dungeon-title"><h1>${e(themeCopy(g,'header',g.name))}</h1><p>${e(meta)}</p></header>${content}</section>`
}
export function tracker(g){
 const t=current()
 if(!t)return start(g)
 const layout=trackerLayout(g)
 const winners=t.players.filter(p=>p.level>=t.goal)
 const label=themeCopy(g,'battle','Бой')
 const actions=btn('battles','Журнал боёв · '+t.battles.length,'book')+btn('finish','Конец партии','trophy',layout?'':'primary')
 const content=`
 ${winners.length?'<div class="panel win">'+i('trophy')+' Достигли цели · '+e(winners.map(p=>p.name).join(', '))+' '+btn('finish','Сохранить итог')+'</div>':''}
 <div class="people">${t.players.map((p,k)=>`<section class="panel stack bg-card"><h2 class="person"><span style="--player:${/^#[\da-f]{6}$/i.test(p.color)?p.color:colors[0]}">${e(p.name.slice(0,1))}</span>${e(p.name)}</h2>
 ${adjust(p,k,'level','Уровень')}${layout?'':adjust(p,k,'bonus','Бонусы')}${adjust(p,k,'power','Сила')}
 <div class="fighter-actions">${layout?btn('number','Бонусы · '+p.bonus,'','subtle',k+':bonus'):''}
 ${g.playerGender?btn('toggleGender','Пол '+(genderOf(p)==='f'?'Ж':'М'),'','subtle player-gender',k,'aria-label="'+e(p.name+' · '+(genderOf(p)==='f'?'Пол Ж, женский':'Пол М, мужской')+' · Сменить пол')+'"'):''}
 ${btn('fight',label,'star','primary',k,'title="Открыть расчёт боя"')}</div></section>`).join('')}</div>`
 const goal='Победа на уровне '+t.goal
 return layout
  ? dungeon(g,goal,content+`<footer class="dungeon-actions">${btn('pickFighter',label,'star','primary')}${actions}</footer>`)
  : heading(g,'Уровень '+Math.max(...t.players.map(p=>p.level))+' · '+goal,actions)+content
}
function seats(index){
 const d=read($('#start'))
 if(index==null)d.players.push(seat(d.players.length));else d.players.splice(+index,1)
 draft(key(),d);ctx.render()
}
document.addEventListener('submit',guard(ev=>{
 if(ev.target.id!=='start')return
 ev.preventDefault()
 const d=read(ev.target),g=ctx.game
 const rows=d.players.map(p=>({...p,name:p.name.trim(),level:1,bonus:0,...(g.playerGender?{gender:genderOf(p)}:{})}))
 requireNames(rows)
 return change(db=>{remember(db,rows);db.trackers[g.id]={players:rows,goal:g.goal,boxes:boxNames(g,d.extras),battles:[]};delete db.drafts[key()]})
}))
function set(k,attr,n){
 const [min,max]=bounds(current().players[k],attr)
 if(!Number.isSafeInteger(n)||n<min||n>max)throw Error('Введите целое число от '+min+' до '+max+'.')
 return change(db=>{const p=db.trackers[ctx.id].players[k];if(attr==='power')p.bonus=n-p.level;else p[attr]=n})
}
const readBattle=f=>({monster:+f.get('monster'),modifier:+f.get('modifier'),helper:+f.get('helper'),extra:+f.get('extra'),tie:f.has('tie')})
function updateFight(){
 const out=$('#fight-result');if(!out)return
 const form=out.closest('form'),player=current().players[+out.dataset.k],r=combat(player,readBattle(new FormData(form)))
 out.textContent='Сила '+r.hero+' против '+r.enemy+'. '+(r.win?(r.delta===0?'Победа при равенстве.':'Преимущество · '+r.delta):'Для победы не хватает '+r.need+'.')
 const increase=form.elements.raiseLevel
 if(increase){
  const enabled=form.elements.result.value==='Победа'&&player.level<maxCounter
  increase.disabled=!enabled
  increase.closest('label').hidden=!enabled
  if(!enabled)increase.checked=false
 }
}
document.addEventListener('input',ev=>{
 if(ev.target.closest('#start'))draft(key(),read($('#start')))
 if(ev.target.name==='escapeModifier')ev.target.form.querySelector('.escape-result').textContent=''
 if(ev.target.closest('dialog')&&$('#fight-result'))updateFight()
})
function fight(k){
 const t=current(),p=t.players[k],escape=ctx.game.playerGender
  ? `<fieldset class="escape-roll"><legend>Смывка d6</legend>
    <div class="escape-steps">${ib('escapeModifier','minus','Уменьшить модификатор смывки','-1')}
    ${field('Модификатор','escapeModifier',0,'number','min="-99" max="99" required')}
    ${ib('escapeModifier','plus','Увеличить модификатор смывки','1')}</div>
    ${btn('rollEscape','Бросить d6','dice','secondary')}<output class="escape-result" aria-live="polite"></output>
   </fieldset>`:''
 modal('Бой · '+p.name,`
 <p>Сила игрока · ${strength(p)}</p>
 <div class="fields">${field('Сила монстра','monster',1,'number','min="0" required')}${field('Модификатор','modifier',0,'number')}</div>
 <details><summary>+ Подмога</summary>${select('Помощник','ally',opt('','Указать вручную')+t.players.map((x,j)=>j===+k?'':opt(j,x.name+' · '+strength(x))).join(''))}${field('Сила помощника','helper',0,'number')}</details>
 <details><summary>+ Разовые бонусы и проклятия</summary>${field('Поправка к силе игрока','extra',0,'number')}</details>
 ${check('Победа при равной силе','tie','yes')}
 <output id="fight-result" data-k="${k}"></output>
 ${escape}
 <div class="modal-submit">${select('Фактический исход','result',opt('','Выберите исход')+['Победа','Бегство','Смерть'].map(n=>opt(n,n)).join(''),'required')}
 ${ctx.game.id==='munchkin'?check('Повысить уровень на 1','raiseLevel','yes',false,'disabled'):''}
 ${submit('Записать бой')}</div>`,fd=>{
  const values=readBattle(fd),entry={...values,...combat(p,values),name:p.name,result:fd.get('result'),ally:t.players[+fd.get('ally')]&&fd.get('ally')!==''?t.players[+fd.get('ally')].name:''}
  const raised=ctx.game.id==='munchkin'&&entry.result==='Победа'&&fd.has('raiseLevel')&&p.level<maxCounter
  return change(db=>{
   const session=db.trackers[ctx.id]
   session.battles.unshift(entry)
   if(raised)session.players[k].level++
  },null,raised?'Бой записан · уровень повышен':'Бой записан')
 },{guardEdits:true,returnTo:$('dialog').open})
 updateFight()
}
document.addEventListener('change',ev=>{
 if(ev.target.name==='ally'){
  ev.target.form.elements.helper.value=ev.target.value===''?0:strength(current().players[+ev.target.value]);updateFight()
 }
})
on({
 trackerExtra:()=>{draft(key(),read($('#start')));ctx.actions.extra()},addPlayer:()=>seats(),removePlayer:k=>seats(k),
 adjust:key=>{const [k,a,d]=key.split(':'),p=current().players[k];return set(k,a,(a==='power'?strength(p):p[a])+(+d))},
 toggleGender:k=>change(db=>{const players=db.trackers[ctx.id].players;players[k]=toggleGender(players[k])}),
 escapeModifier:(step,button)=>{
  const form=button.closest('form'),input=form.elements.escapeModifier
  const value=String(Math.max(-99,Math.min(99,(Number(input.value)||0)+Number(step))))
  if(input.value!==value){input.value=value;form.querySelector('.escape-result').textContent='';markDialogDirty()}
 },
 rollEscape:(_,button)=>{
  const form=button.closest('form'),r=rollEscape(Number(form.elements.escapeModifier.value))
  const expression=r.modifier?(r.modifier<0?' − ':' + ')+Math.abs(r.modifier):''
  form.querySelector('.escape-result').textContent='Последний бросок · '+r.die+expression+' = '+r.total+' · '+(r.escaped?'Убежал':'Непотребство!')
 },
 number:key=>{
  const [k,attr]=key.split(':'),p=current().players[k],[min,max]=bounds(p,attr)
  const label={level:'Уровень',bonus:'Бонусы',power:'Итоговая сила'}[attr]
  modal(p.name,field(label,'value',attr==='power'?strength(p):p[attr],'number',`required step="1" min="${min}" max="${max}"`)+
   (attr==='power'?'<p>Бонусы пересчитаются по введённой силе.</p>':'')+submit('Сохранить'),fd=>set(k,attr,+fd.get('value')),{guardEdits:true})
 },
 pickFighter:()=>{
  const t=current()
  if(t)modal('Кто вступает в бой?',t.players.map((p,k)=>btn('fight',p.name,'star','',k)).join(''))
 },
 fight,battles:()=>modal('Журнал боёв',current().battles.map(battleLine).join('')||'<p>Боёв пока нет.</p>'),
 finish:()=>{
  const t=current(),g=ctx.game
  modal('Итог партии',field('Дата','date',today(),'date','required')+'<h3>Победители</h3>'+t.players.map((p,k)=>check(p.name+' · уровень '+p.level+' · сила '+strength(p),'win',k,p.level>=t.goal)).join('')+submit('Сохранить в журнал')+btn('abandon','Завершить без записи','','danger'),fd=>{
   const winners=fd.getAll('win');if(!winners.length)throw Error('Выберите победителя')
   const m={...t,id:uid(),game:g.id,title:g.name,date:fd.get('date'),players:t.players.map((p,j)=>({...p,power:strength(p),win:winners.includes(String(j))}))}
   return change(db=>{db.matches.unshift(m);delete db.trackers[g.id]},trackerLayout(g)?'journal/'+g.id:'journal','Итог сохранён')
  })
 },
 abandon:()=>confirmAction('Удалить текущую партию?','Уровни и журнал боёв этой партии будут потеряны.','Завершить без записи',()=>change(db=>delete db.trackers[ctx.id],''))
})

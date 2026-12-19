import {copy as themeCopy,trackerLayout} from './design.js'
import {ctx,$,on,btn,ib,e,i,uid,today,modal,change,guard,heading,banner,extras,field,plainField,check,select,opt,submit,namesList,requireNames,remember,boxNames,sources,draft,confirmAction,markDialogDirty,takeDraftTimers,photo} from './common.js'
import {equipmentStrength,strength,combat,genderOf,toggleGender,rollEscape,battleConsequences,elapsedTime,playerKey} from '../engine/records.js'
import {createSession,cardFor,current as currentDeck,select as selectDeck,act,undo,restoreExiled} from '../engine/decks.js'
import {battleLine} from './journal.js'
import {collectionFor} from '../storage/index.js'
import {animateEntrance,isPointerActivation} from './motion.js'
const colors=['#ed6655','#3988d5','#379056','#e39b16','#9a59c8','#15a5a0','#de5998','#57586a']
const seat=j=>({name:'',color:colors[j%colors.length]})
const key=()=>ctx.id+'-start'
const current=()=>ctx.db.trackers[ctx.id]
const maxCounter=99999
const bounds=(p,attr,separateEquipment)=>attr==='power'?[p.level-maxCounter,p.level+maxCounter]:[attr==='level'?1:separateEquipment?0:-maxCounter,maxCounter]
const counterValue=(p,attr,separateEquipment)=>attr==='power'?strength(p):attr==='bonus'&&separateEquipment?equipmentStrength(p):p[attr]
const dungeonAvailable=(g,extra)=>{
 const dungeon=g.trackerFeatures?.dungeon
 return dungeon&&extra.some(id=>dungeon.expansions.includes(id))&&g.decks.some(d=>dungeon.decks.includes(d.id))
}
function read(form){
 const fd=new FormData(form)
 const d={extras:fd.getAll('extras'),players:[...form.querySelectorAll('.seat')].map((_,j)=>({name:fd.get('n'+j),color:fd.get('c'+j)}))}
 if(form.elements.goalMode){
  d.goalMode=fd.get('goalMode');d.customGoal=fd.get('customGoal')||form.elements.customGoal.value
 }
 if(form.elements.useDungeons){
  const allowed=dungeonAvailable(ctx.game,d.extras)
  d.useDungeons=allowed&&fd.has('useDungeons');d.dungeonSamples=fd.has('dungeonSamples');d.pool=fd.getAll('pool')
 }
 return d
}
function startSettings(g,d){
 const features=g.trackerFeatures
 if(!features)return ''
 const goals=features.goals||[]
 const mode=d.goalMode||(goals.some(goal=>goal.value===g.goal)?String(g.goal):'custom')
 const use=dungeonAvailable(g,d.extras)
 return (goals.length?select('Цель победы','goalMode',goals.map(goal=>opt(goal.value,goal.label,mode===String(goal.value))).join('')+
  opt('custom','Свой уровень',mode==='custom'))+`<div id="custom-goal" ${mode==='custom'?'':'hidden'}>
  ${field('Уровень для победы','customGoal',d.customGoal??g.goal,'number','min="2" max="99999" required '+(mode==='custom'?'':'disabled'))}</div>`:'')+
  (features.dungeon?`<div id="dungeons-setup" class="stack" ${use?'':'hidden'}>${check('Подземелья','useDungeons','yes',d.useDungeons)}
  <p>Порталы замешайте в Двери. При переходе выйдите из указанных подземелий и откройте новые.</p>
  ${g.expansions.filter(x=>features.dungeon.expansions.includes(x.id)).map(x=>'<div data-pool="'+e(x.id)+'" '+(d.extras.includes(x.id)?'':'hidden')+'>'+check(x.name,'pool',x.id,d.pool?.includes(x.id)??true)+'</div>').join('')}
  ${check('Демонстрация · только карты-примеры','dungeonSamples','yes',d.dungeonSamples)}</div>`:'')
}
function start(g){
 const d=ctx.db.drafts[key()]||{extras:collectionFor(ctx.db,g)||[],players:Array.from({length:g.players.min},(_,j)=>seat(j))}
 const layout=trackerLayout(g)
 const content=`<form id="start" class="split"><div class="stack">${layout?'':banner(g)}<section class="panel stack">${extras(g,d.extras)}${startSettings(g,d)}${btn('trackerExtra','Своё дополнение','plus')}${sources(g)}</section></div>
 <section class="panel stack"><h2>Участники</h2>${namesList()}
 ${d.players.map((p,j)=>`<div class="seat">${field('Цвет','c'+j,p.color,'color')}${field('Игрок '+(j+1),'n'+j,p.name,'text','required list="names" maxlength="80"')}${d.players.length>g.players.min?ib('removePlayer','minus','Убрать игрока',j):''}</div>`).join('')}
 ${d.players.length<g.players.max?btn('addPlayer','Добавить игрока','plus'):''}${submit('Начать партию')}</section></form>`
 const goal='Победа на уровне '+g.goal
 return layout?dungeon(g,goal,content):heading(g,goal)+content
}
function adjust(p,k,attr,label,separateEquipment=false){
 const value=counterValue(p,attr,separateEquipment),[min,max]=bounds(p,attr,separateEquipment)
 return `<div class="counter bg-tracker counter-${attr}"><span class="bg-tracker__label">${attr==='level'?'<i class="level-icon" aria-hidden="true"></i>':''}${label}</span>${ib('adjust','minus','Уменьшить · '+label,k+':'+attr+':-1',value<=min?'disabled':'')}
 <button class="bg-tracker__value" data-do="number" data-k="${k}:${attr}" ${String(value).length>3?'data-wide-number':''} aria-label="${e(label+' '+value+' · Ввести вручную')}" title="Ввести вручную">${value}</button>${ib('adjust','plus','Увеличить · '+label,k+':'+attr+':1',value>=max?'disabled':'')}</div>`
}
function totalCounter(p){
 const value=strength(p,true)
 return `<div class="counter bg-tracker counter-total"><span class="bg-tracker__label">Общая сила</span>
  <output class="bg-tracker__value" aria-label="Общая сила" ${String(value).length>3?'data-wide-number':''}>${value}</output></div>`
}
function dungeon(g,meta,content){
 return `<section class="dungeon-table stack">
 <header class="dungeon-title"><h1>${e(themeCopy(g,'header',g.name))}</h1><p>${e(meta)}</p></header>${content}</section>`
}
function dungeonCards(s){
 if(!s)return ''
 return `<section class="panel stack"><h2>Подземелья</h2><div class="feature-card-list">${s.decks.map(deck=>{
  if(deck.returnTo==='hold'){
   const keys=[...(deck.exiled||[]),...(deck.open==null?[]:[deck.open])]
   return '<div class="log stack">'+keys.map(key=>{
    const c=cardFor(s,key)
    return '<article><strong>'+e(c.name)+(c.sample?' · Пример':'')+'</strong><p>'+e(c.effectText||'')+'</p>'+
     (photo(c.photo)?'<img class="scan" alt="Фото карты" src="'+e(photo(c.photo))+'">':'')+
     btn('leaveDungeon','Выйти','','',String(key))+'</article>'
   }).join('')+btn('dungeonDraw',keys.length?'Открыть ещё одно подземелье':'Открыть подземелье','draw','',deck.id,deck.pile.length||deck.discard.length?'':'disabled')+'</div>'
  }
  const card=cardFor(s,deck.open)
  return `<div class="log stack"><h3>${e(deck.name)}</h3>${card?`<strong>${e(card.name)}</strong>${card.effectText?'<p>'+e(card.effectText)+'</p>':''}
   ${card.physicalNumber?'<small>Карта № '+card.physicalNumber+'</small>':''}${card.photo&&photo(card.photo)?'<img class="scan" alt="Фото карты" src="'+e(photo(card.photo))+'">':''}`:'<p class="muted">Карта пока не открыта.</p>'}
   ${btn('dungeonDraw',card?'Сменить карту':'Открыть карту','draw','',deck.id)}</div>`
 }).join('')}</div>${s.history.length?btn('undoDungeon','Отменить последнюю карту','undo'):''}</section>`
}
export function tracker(g){
 const t=current()
 if(!t)return start(g)
 const layout=trackerLayout(g),separateEquipment=g.id==='munchkin'
 const winners=t.players.filter(p=>p.level>=t.goal)
 const label=themeCopy(g,'battle','Бой')
 const actions=btn('battles','Журнал боёв · '+t.battles.length,'book')+btn('finish','Конец партии','trophy',layout?'':'primary')
 const content=`
 ${winners.length?'<div class="panel win">'+i('trophy')+' Достигли цели · '+e(winners.map(p=>p.name).join(', '))+' '+btn('finish','Сохранить итог')+'</div>':''}
 <div class="people">${t.players.map((p,k)=>`<section class="panel stack bg-card" style="--player:${/^#[\da-f]{6}$/i.test(p.color)?p.color:colors[0]}"><h2 class="person"><span>${e(p.name.slice(0,1))}</span>${e(p.name)}</h2>
 ${separateEquipment?`<div class="level-road" aria-hidden="true" style="--progress:${Math.min(100,p.level*100/t.goal)}%;--goal:${Math.min(20,t.goal)}"></div>`:''}
 ${adjust(p,k,'level','Уровень')}${separateEquipment?adjust(p,k,'bonus','Сила от вещей',true)+totalCounter(p):
  (layout?'':adjust(p,k,'bonus','Бонусы'))+adjust(p,k,'power','Сила')}
 <div class="fighter-actions">${layout&&!separateEquipment?btn('number','Бонусы · '+p.bonus,'','subtle',k+':bonus'):''}
 ${g.playerGender?btn('toggleGender','Пол '+(genderOf(p)==='f'?'Ж':'М'),'','subtle player-gender',k,'aria-label="'+e(p.name+' · '+(genderOf(p)==='f'?'Пол Ж, женский':'Пол М, мужской')+' · Сменить пол')+'"'):''}
 ${separateEquipment?'':btn('fight',label,'star','primary',k,'title="Открыть расчёт боя"')}
 ${g.trackerFeatures?.tags?btn('fighterTags',[p.race,p.class].filter(Boolean).join(' · ')||'Раса и класс','edit','subtle',k):''}</div></section>`).join('')}</div>${dungeonCards(t.dungeon)}`
 const goal='Победа на уровне '+t.goal
 const footer=`<footer class="dungeon-actions">${btn('pickFighter',label,'star','primary')}${actions}</footer>`
 return layout
  ? dungeon(g,goal,content+footer)
  : heading(g,'Уровень '+Math.max(...t.players.map(p=>p.level))+' · '+goal,separateEquipment?'':actions)+content+(separateEquipment?footer:'')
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
 const goal=d.goalMode?Number(d.goalMode==='custom'?d.customGoal:d.goalMode):g.goal
 if(!Number.isSafeInteger(goal)||goal<2||goal>maxCounter)throw Error('Укажите корректную цель победы')
 let dungeon
 if(d.useDungeons){
  const pool=d.pool.filter(id=>d.extras.includes(id))
  if(!pool.length)throw Error('Выберите набор подземелий')
  const stock=ctx.defaults?.find(x=>x.id===g.id)?.cards||[]
  const cards=g.cards.filter(c=>c.deck==='dungeons'&&pool.includes(c.expansion)&&
   (d.dungeonSamples?c.sample:!c.sample&&(c.verified||c.effectText||c.photo||!stock.some(x=>x.id===c.id))))
  const decks=g.decks.map(x=>x.id==='dungeons'?{...x,returnTo:'hold'}:x)
  const active=g.trackerFeatures.dungeon.decks.filter(id=>cards.some(c=>c.deck===id&&c.count>0)&&g.decks.some(deck=>deck.id===id))
  if(!active.length)throw Error('Добавьте карты подземелий или включите примеры')
  dungeon=createSession({...g,cards,decks,modules:['decks']},{players:rows.length,expansions:d.extras,active})
 }
 return change(db=>{
  const timers=takeDraftTimers(db,g.id)
  remember(db,rows);db.trackers[g.id]={players:rows,goal,boxes:boxNames(g,d.extras),battles:[],...(timers?{timers}:{}),...(dungeon?{dungeon}:{})};delete db.drafts[key()]
 })
}))
async function trackProgress(save){
 const before=current(),pointer=isPointerActivation()
 await save()
 if(!pointer||ctx.id!=='munchkin'||!current())return
 current().players.forEach((p,index)=>{
  if(p.level>before.players[index]?.level){
   animateEntrance($('.people .bg-card:nth-child('+(index+1)+') .level-icon'),'crown',pointer)
   if(p.level>=before.goal&&before.players[index].level<before.goal)animateEntrance($('.dungeon-table .win'),'laurel',pointer)
  }
 })
}
function set(k,attr,n){
 const separateEquipment=ctx.id==='munchkin'
 if(separateEquipment&&attr==='power')return
 const [min,max]=bounds(current().players[k],attr,separateEquipment)
 if(!Number.isSafeInteger(n)||n<min||n>max)throw Error('Введите целое число от '+min+' до '+max+'.')
 return trackProgress(()=>change(db=>{const p=db.trackers[ctx.id].players[k];if(attr==='power')p.bonus=n-p.level;else p[attr]=n}))
}
const readBattle=f=>{
 const modifiers=f.getAll('modifier')
 const monsters=f.getAll('monster').map((value,i)=>({monster:Number(value),modifier:Number(modifiers[i])}))
 return {monster:+f.get('monster'),modifier:+f.get('modifier'),...(monsters.length>1||ctx.game.trackerFeatures?.multiMonster?{monsters}:{}),helper:+f.get('helper'),extra:+f.get('extra'),tie:f.has('tie')}
}
function updateFight(){
 const out=$('#fight-result');if(!out)return
 const form=out.closest('form'),player=current().players[+out.dataset.k],r=combat(player,readBattle(new FormData(form)),ctx.id==='munchkin')
 const duel=form.querySelector('.duel-score')
 if(duel){
  duel.querySelector('[data-hero]').textContent=r.hero
  duel.querySelector('[data-enemy]').textContent=r.enemy
  duel.dataset.leading=r.win?'hero':'enemy'
 }
 out.textContent='Сила '+r.hero+' против '+r.enemy+'. '+(r.win?(r.delta===0?'Победа при равенстве.':'Преимущество · '+r.delta):'Для победы не хватает '+r.need+'.')
 const panels=form.querySelectorAll('[data-battle-result]')
 for(const panel of panels){
  panel.hidden=panel.dataset.battleResult!==form.elements.result.value
  for(const input of panel.querySelectorAll('input,select'))input.disabled=panel.hidden
 }
 const elf=form.elements.elf
 if(elf){const hasHelper=form.elements.ally.value!=='';elf.disabled=!hasHelper||form.elements.result.value!=='Победа';elf.closest('label').hidden=!hasHelper;if(!hasHelper)elf.checked=false}
}
document.addEventListener('input',ev=>{
 if(ev.target.closest('#start')){
  const form=$('#start'),d=read(form)
  if(form.elements.goalMode){
   const custom=d.goalMode==='custom'
   $('#custom-goal').hidden=!custom;form.elements.customGoal.disabled=!custom
  }
  if(form.elements.useDungeons)$('#dungeons-setup').hidden=!dungeonAvailable(ctx.game,d.extras)
  for(const row of form.querySelectorAll('[data-pool]'))row.hidden=!d.extras.includes(row.dataset.pool)
  draft(key(),d)
 }
 if(ev.target.name==='escapeModifier')ev.target.form.querySelector('.escape-result').textContent=''
 if(ev.target.closest('dialog')&&$('#fight-result'))updateFight()
})
const monsterFields=(first=false)=>`<fieldset class="monster-row"><legend>${first?'Монстр':'Дополнительный монстр'}</legend><div class="fields">
 ${field('Сила монстра','monster',first?1:0,'number','min="0" max="99999" required')}${field('Модификатор','modifier',0,'number','min="-99999" max="99999" required')}</div>
 ${first?'':btn('removeMonster','Убрать монстра','minus')}</fieldset>`
function fight(k){
 const t=current(),p=t.players[k],separateEquipment=ctx.id==='munchkin',escape=ctx.game.playerGender
  ? `<fieldset class="escape-roll"><legend>Смывка d6</legend>
    <div class="escape-steps">${ib('escapeModifier','minus','Уменьшить модификатор смывки','-1')}
    ${plainField('Модификатор','escapeModifier',0,'number','min="-99" max="99" required')}
    ${ib('escapeModifier','plus','Увеличить модификатор смывки','1')}</div>
    ${btn('rollEscape','Бросить d6','dice','secondary')}<output class="escape-result" aria-live="polite"></output>
   </fieldset>`:''
 const multi=ctx.game.trackerFeatures?.multiMonster, tags=ctx.game.trackerFeatures?.tags
 modal('Бой · '+p.name,`
 <p>Сила игрока · ${strength(p,separateEquipment)}</p>
 ${separateEquipment?'<div class="duel-score" aria-hidden="true"><div>Герой<strong data-hero></strong></div><div>Монстры<strong data-enemy></strong></div></div>':''}
 <div id="monsters" class="stack">${monsterFields(true)}</div>${multi?btn('addMonster','Добавить монстра','plus'):''}
 <details><summary>+ Подмога</summary>${select('Помощник','ally',opt('','Указать вручную')+t.players.map((x,j)=>j===+k?'':opt(j,x.name+' · '+strength(x,separateEquipment))).join(''))}${field('Сила помощника','helper',0,'number')}</details>
 <details><summary>+ Разовые бонусы и проклятия</summary>${field('Поправка к силе игрока','extra',0,'number')}</details>
 ${check('Победа при равной силе','tie','yes',Boolean(tags?.tieClass&&playerKey(p.class)===playerKey(tags.tieClass)))}
 <output id="fight-result" data-k="${k}"></output>
 ${escape}
 <div class="modal-submit">${select('Фактический исход','result',opt('','Выберите исход')+['Победа','Бегство','Смерть'].map(n=>opt(n,n)).join(''),'required')}
  ${multi?`<div class="battle-options" data-battle-result="Победа" hidden>${select('Начислить уровни после сохранения','levels',opt(0,'Без повышения')+[1,2,3].map(n=>opt(n,'+'+n,n===1)).join(''))}${tags?.helperRace?check('Помощник ('+tags.helperRace+'): +1 уровень','elf','yes'):''}</div>
  <div data-battle-result="Смерть" hidden>${check(separateEquipment?'Сбросить силу от вещей в 0':'Сбросить постоянные бонусы игрока в 0','clearBonus','yes')}</div>`:''}
 ${submit('Записать бой')}</div>`,fd=>{
  const values=readBattle(fd),entry={...values,...combat(p,values,separateEquipment),name:p.name,result:fd.get('result'),ally:t.players[+fd.get('ally')]&&fd.get('ally')!==''?t.players[+fd.get('ally')].name:''}
  const levels=multi?Number(fd.get('levels')):0,elf=multi&&fd.has('elf')&&fd.get('ally')!==''?Number(fd.get('ally')):null
  return trackProgress(()=>change(db=>{
   db.trackers[ctx.id]=battleConsequences(db.trackers[ctx.id],Number(k),entry,{levels,elf,clearBonus:fd.has('clearBonus')})
  },null,'Бой записан'))
 },{guardEdits:true,returnTo:$('dialog').open})
 updateFight()
}
document.addEventListener('change',ev=>{
 if(ev.target.name==='ally'){
  ev.target.form.elements.helper.value=ev.target.value===''?0:strength(current().players[+ev.target.value],ctx.id==='munchkin');updateFight()
 }
})
on({
 addMonster:()=>{
  const list=$('#monsters');if(list.children.length>=12)throw Error('Можно добавить до 12 монстров')
  markDialogDirty();list.insertAdjacentHTML('beforeend',monsterFields());list.lastElementChild.querySelector('input').focus({preventScroll:true});updateFight()
 },
 removeMonster:(_,button)=>{markDialogDirty();button.closest('.monster-row').remove();updateFight()},
 fighterTags:key=>{
  const p=current().players[key]
  const tags=ctx.game.trackerFeatures.tags
  const tag=(label,name,value,choices)=>field(label,name,value,'text',`list="${name}-list" maxlength="48"`)+
   `<datalist id="${name}-list">${choices.map(row=>opt(row,row)).join('')}</datalist>`
  modal('Раса и класс · '+p.name,tag('Раса','race',p.race,tags.races)+tag('Класс','class',p.class,tags.classes)+submit('Сохранить'),fd=>change(db=>{
   const seat=db.trackers[ctx.id].players[key];seat.race=fd.get('race').trim();seat.class=fd.get('class').trim()
  }),{guardEdits:true})
 },
 leaveDungeon:value=>{
  const s=current().dungeon,key=Number(value)
  const next=currentDeck(s).open===key?act(s,{type:'leaveDungeon'}):restoreExiled(s,'dungeons',key,'discard')
  return change(db=>db.trackers[ctx.id].dungeon=next)
 },
 dungeonDraw:id=>{
  const s=selectDeck(current().dungeon,id),deck=currentDeck(s),next=act(s,{type:deck.open==null?'draw':'next'})
  return change(db=>db.trackers[ctx.id].dungeon=next)
 },
 undoDungeon:()=>change(db=>db.trackers[ctx.id].dungeon=undo(current().dungeon)),
 trackerExtra:()=>{draft(key(),read($('#start')));ctx.actions.extra()},addPlayer:()=>seats(),removePlayer:k=>seats(k),
 adjust:key=>{const [k,a,d]=key.split(':'),p=current().players[k];return set(k,a,counterValue(p,a,ctx.id==='munchkin')+Number(d))},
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
  const [k,attr]=key.split(':'),p=current().players[k],separateEquipment=ctx.id==='munchkin'
  if(separateEquipment&&attr==='power')return
  const [min,max]=bounds(p,attr,separateEquipment)
  const label={level:'Уровень',bonus:separateEquipment?'Сила от вещей':'Бонусы',power:'Итоговая сила'}[attr]
  modal(p.name,field(label,'value',counterValue(p,attr,separateEquipment),'number',`required step="1" min="${min}" max="${max}"`)+
   (attr==='power'?'<p>Бонусы пересчитаются по введённой силе.</p>':'')+submit('Сохранить'),fd=>set(k,attr,+fd.get('value')),{guardEdits:true})
 },
 pickFighter:()=>{
  const t=current()
  if(t)modal('Кто вступает в бой?',t.players.map((p,k)=>btn('fight',p.name,'star','',k)).join(''))
 },
 fight,battles:()=>modal('Журнал боёв',current().battles.map(battleLine).join('')||'<p>Боёв пока нет.</p>'),
 finish:()=>{
  const t=current(),g=ctx.game,separateEquipment=g.id==='munchkin'
  modal('Итог партии',field('Дата','date',today(),'date','required')+'<h3>Победители</h3>'+t.players.map((p,k)=>check(p.name+' · уровень '+p.level+' · сила '+strength(p,separateEquipment),'win',k,p.level>=t.goal)).join('')+submit('Сохранить в журнал')+btn('abandon','Завершить без записи','','danger'),fd=>{
   const winners=fd.getAll('win');if(!winners.length)throw Error('Выберите победителя')
   const {timers,dungeon,...summary}=t,duration=elapsedTime(timers?.game,Date.now())
   const m={...summary,id:uid(),game:g.id,title:g.name,date:fd.get('date'),players:t.players.map((p,j)=>({...p,
    bonus:separateEquipment?equipmentStrength(p):p.bonus,power:strength(p,separateEquipment),win:winners.includes(String(j))})),...(duration?{duration}:{})}
   return change(db=>{db.matches.unshift(m);delete db.trackers[g.id]},trackerLayout(g)?'journal/'+g.id:'journal','Итог сохранён')
  })
 },
 abandon:()=>confirmAction('Удалить текущую партию?','Уровни и журнал боёв этой партии будут потеряны.','Завершить без записи',()=>change(db=>delete db.trackers[ctx.id],''))
})

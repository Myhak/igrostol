import {ctx,e,on,btn,field,check,opt,select,submit,modal,change,confirmAction,remember,requireNames,uid,today,namesList,durationText} from './common.js'
import {activeHouses,counterValue,outerSeats} from '../engine/decks.js'
import {elapsedTime,teamResults} from '../engine/records.js'
import {deckSession} from './deck-actions.js'
import {widgetCounter,validateDraftSeats} from '../engine/table-widgets.js'

export const shipFactions=['Люди','Гибриды','Культисты']
export const teamOutcomes={win:'Победа команды',loss:'Поражение'}
const options=(values,chosen,hint)=>opt('',hint)+values.map(value=>opt(value,value,value===chosen)).join('')
function resultForm(g,s){
 const mode=g.resultMode,coop=mode==='cooperative',ship=mode==='factions',houses=mode==='houses',rim=mode==='outer-rim'
 const saved=rim?outerSeats(s):s.widgets?.seats||Array.from({length:s.players},()=>({}))
 const names=houses?activeHouses(g,s).map(h=>h.name):[]
 const summary=[...(g.tableCounters||[]).map(def=>({label:def.name,value:counterValue(s,def)})),
  ...(s.widgets?(g.counters||[]).filter(def=>def.scope!=='player').map(def=>({label:def.label,value:widgetCounter(s,def).value})):[])]
 const boxes=s.boxLabels||s.expansions.filter(id=>id!=='base').map(id=>g.expansions.find(x=>x.id===id)?.name||id)
 const duration=elapsedTime(s.timers?.game,Date.now())
 const result=coop?select('Исход команды','outcome',opt('','Выберите исход')+Object.entries(teamOutcomes).map(([key,label])=>opt(key,label)).join(''),'required')+
  field('Миссия / сценарий','mission','','text','maxlength="120"'):
  ship?select('Победившая фракция','faction',options(shipFactions,'','Выберите фракцию'),'required'):''
 const fields=saved.map((p,i)=>{
  const role=coop?check('Выжил','survived'+i,'yes',true):
   houses?select('Дом','actor'+i,options(names,names[i],'Выберите дом'),'required'):
   ship?field('Персонаж или роль','actor'+i)+select('Фракция игрока','side'+i,options(shipFactions,'','Не указана')):
   rim?field('Персонаж','actor'+i)+field('Корабль','ship'+i)+field('Амбиция','ambition'+i)+field('Слава','fame'+i,p.fame,'number','required min="0" max="'+Math.max(10,s.fameGoal||10)+'"'):
   p.actor?field('Роль или персонаж','actor'+i,g.roster.find(row=>row.id===p.actor)?.name||p.actor):''
  const win=coop||ship?'':check('Победитель','win'+i,'yes',rim&&p.fame>=(s.fameGoal||10))
  return `<fieldset class="stack"><legend>Игрок ${i+1}</legend>${field('Имя','name'+i,p.name,'text','required list="names" maxlength="80"')}${role}${win}</fieldset>`
 }).join('')
 const info=[s.players+' участников',...boxes,...summary.map(row=>row.label+' · '+row.value),...(duration?['Время · '+durationText(duration)]:[])].join(' · ')
 const first=select('Первый ход','first',opt('','Не указан')+saved.map((_,i)=>opt(i,'Игрок '+(i+1))).join(''))
 modal('Итоги партии',`<p class="muted">${e(info)}</p>${namesList()}${field('Дата партии','date',today(),'date','required')}${result}${first}
  <div class="feature-card-list">${fields}</div><label>Заметка о партии<textarea name="note" maxlength="1000" rows="3"></textarea></label>${submit('Записать в журнал')}`,fd=>{
   const text=name=>String(fd.get(name)??'').trim()
   const outcome=coop?text('outcome'):undefined,faction=ship?text('faction'):undefined
   const players=saved.map((_,i)=>({name:text('name'+i),actor:text('actor'+i),win:ship?Boolean(faction&&text('side'+i)===faction):fd.has('win'+i),
    ...(coop?{survived:fd.has('survived'+i)}:{}),...(ship?{faction:text('side'+i)}:{}),
    ...(rim?{ship:text('ship'+i),ambition:text('ambition'+i),fame:Number(fd.get('fame'+i))}:{})}))
   requireNames(players)
   validateDraftSeats(g,saved)
   if(houses&&new Set(players.map(p=>p.actor)).size!==players.length)throw Error('Укажите разные дома')
   if(!coop&&!ship&&!players.some(p=>p.win))throw Error('Отметьте победителя партии')
   const note=text('note'),mission=text('mission'),firstPlayer=text('first')
   const row={id:uid(),game:g.id,title:g.name,date:text('date'),boxes,summary,
    players:coop?teamResults(players,{mode:'cooperative',outcome}):players,
    ...(outcome?{outcome}:{}),...(faction?{faction}:{}),...(mission?{mission}:{}),...(note?{note}:{}),
    ...(firstPlayer!==''?{firstPlayer:Number(firstPlayer)}:{}),...(duration?{duration}:{}),
    ...(rim?{fameGoal:s.fameGoal||10}:{})}
   return change(db=>{remember(db,players);db.matches.unshift(row);delete db.sessions[g.id]},'journal/'+g.id,'Партия записана')
  },{guardEdits:true,returnTo:true})
}
on({
 endDeck:()=>modal('Завершить партию?',btn('saveDeckResult','Завершить и записать в историю','book','primary')+
  btn('abandonDeck','Завершить без записи','trash','danger'),null,{returnTo:true}),
 saveDeckResult:()=>resultForm(ctx.game,deckSession()),
 abandonDeck:()=>confirmAction('Завершить без записи?','Текущие стопки и история отмены будут удалены.','Завершить без записи',()=>change(db=>delete db.sessions[ctx.id],''))
})

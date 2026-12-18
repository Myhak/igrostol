import {playerKey,total} from './records.js'

export const legendId='call-to-adventure'
export const bookKey=legendId+'-legend'
export const editions={base:'Дорога приключений',storm:'Архив Буресвета',origins:'Истоки'}
export const modes={versus:'Соревнование',coop:'Кооператив',solo:'Одиночная игра'}
export const darkness=[8,4,2,2,4,0,-4]
export const storySigns=d=>['Вера','Справедливость','Магия','Благородство','Злодейство',
 d.box==='storm'?'Знак Сияющих':d.wind?'Музыка':'Природа',...(d.wind&&d.mixed?['Природа']:[])]
export const setPoints=n=>n>=4?8:n===3?4:n===2?2:0
export const threshold=d=>3+2*d.players.length
export function adventurer(j){
 return {name:'',points:[],crest:j+1,shade:2,signs:{},names:[],act:0,acts:[{},{},{}]}
}
export function newBook(date){
 return {stage:'setup',date,box:'base',mode:'versus',chapter:1,players:[0,1].map(adventurer),seat:0,extras:[]}
}
export function validBook(d){
 return d&&Object.hasOwn(editions,d.box)&&Object.hasOwn(modes,d.mode)&&['setup','play','end'].includes(d.stage)&&
  Number.isInteger(d.chapter)&&d.chapter>=1&&d.chapter<=7&&(!d.wind||d.box==='base')&&
  typeof d.date==='string'&&Array.isArray(d.players)&&d.players.length>=1&&d.players.length<=4&&
  (d.players.length===1)===(d.mode==='solo')&&Number.isInteger(d.seat)&&!!d.players[d.seat]&&
  d.players.every(p=>p&&typeof p.name==='string'&&Number.isInteger(p.crest)&&p.crest>=1&&p.crest<=6&&
   Number.isInteger(p.shade)&&darkness[p.shade]!=null&&p.signs&&typeof p.signs==='object'&&Array.isArray(p.names)&&
   Object.values(p.signs).every(n=>Number.isSafeInteger(n)&&n>=0)&&
   p.names.every(n=>['Ветер','Железо','Огонь'].includes(n))&&new Set(p.names).size===p.names.length&&
   Array.isArray(p.acts)&&p.acts.length===3&&p.acts.every(a=>a&&typeof a==='object')&&Number.isInteger(p.act)&&!!p.acts[p.act])
}
export function collective(d){
 if(d.mode==='versus')return null
 if(d.box==='base')return !!d.defeated&&Number(d.enemyXP||0)<threshold(d)
 if(d.box==='storm'&&d.duel)return !!d.defeated
 return Number(d.enemyXP)===0&&(d.box==='origins'||d.players.every(p=>p.passed))
}
const amount=x=>Math.max(0,Math.trunc(Number(x)||0))
export function signCount(d,p,name){
 return amount(p.signs[name])+Number(name==='Знак Сияющих'&&d.box==='storm'&&collective(d)&&!d.duel)
}
export function evaluateBook(d){
 const success=collective(d),players=d.players.map(p=>{
  const sets=storySigns(d).reduce((sum,name)=>sum+setPoints(signCount(d,p,name)),0)
  const bonus=d.box==='storm'&&success&&!d.duel?9:d.box==='origins'&&success!==null&&p.passed?amount(p.bonus):0
  const points=[p.triumph,p.tragedy,sets,p.xp,p.heroCards,p.antiCards,p.destinyPoints,0,d.wind?p.names.length*3:0,bonus].map(amount)
  points[7]=darkness[p.shade]
  return {...p,name:p.name.trim(),points,total:total(points)}
 })
 return players.map(p=>{
  const rank=1+players.filter(other=>other.total>p.total).length
  const defected=d.box==='storm'&&d.duel&&p.traitor
  const win=success===null?rank===1:defected?!success:success
  return {...p,rank,win}
 })
}
export function makeEntry(d,game,id){
 const {stage,players,seat,timers,editId,extras,...legend}=d
 const success=collective(d)
 return {id,game:game.id,title:game.name,date:d.date,legend,boxes:[editions[d.box],...(d.wind?['Имя ветра']:[])],
  labels:game.scores,players:evaluateBook(d),...(success===null?{}:{outcome:success?'win':'loss'})}
}
export function restoreEntry(m){
 return {...m.legend,date:m.date,started:true,stage:'play',seat:0,extras:[],editId:m.id,players:structuredClone(m.players)}
}
export function chapterMap(rows){
 return Array.from({length:7},(_,i)=>{
  const attempts=rows.filter(m=>m.legend?.box==='origins'&&m.legend.campaign&&m.legend.chapter===i+1)
  return {chapter:i+1,count:attempts.length,complete:attempts.some(m=>m.legend.complete),opened:attempts.some(m=>m.legend.opened)}
 })
}
export function bookStats(rows){
 const people=new Map(),origins=new Map(),destinies=new Map()
 for(const m of rows)for(const p of m.players){
  const key=playerKey(p.name)
  const line=people.get(key)||{name:p.name,count:0,wins:0,score:0,best:-Infinity,triumph:0,tragedy:0}
  line.count++;line.wins+=Number(p.win);line.score+=p.total;line.best=Math.max(line.best,p.total)
  line.triumph+=p.points[0];line.tragedy+=p.points[1];people.set(key,line)
  for(const [map,word] of [[origins,p.origin],[destinies,p.destiny]]){
   const text=playerKey(word)
   if(text)map.set(text,(map.get(text)||0)+1)
  }
 }
 const popular=map=>[...map].sort((a,b)=>b[1]-a[1]).slice(0,3).map(([name,n])=>name+' × '+n).join(', ')||'—'
 return {people:[...people.values()],origins:popular(origins),destinies:popular(destinies)}
}

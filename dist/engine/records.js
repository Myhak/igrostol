import {shuffle,uniform} from './decks.js'

export const strength=p=>Number(p.level)+Number(p.bonus)
export const genderOf=p=>p.gender==='f'?'f':'m'
export const toggleGender=p=>({...p,gender:genderOf(p)==='f'?'m':'f'})
export const playerKey=name=>String(name??'').normalize('NFKC').trim().toLocaleLowerCase('ru')
export function rollEscape(modifier=0,random){
 if(!Number.isSafeInteger(modifier)||Math.abs(modifier)>99)throw Error('Введите модификатор смывки от −99 до 99')
 const die=uniform(6,random)+1,total=die+modifier
 return {die,modifier,total,escaped:total>=5}
}
export function scoreLabels(game,expansions=[]){
 return [...new Set([...(game.scores||[]),...Object.entries(game.expansionScores||{})
  .filter(([box])=>expansions.includes(box)).flatMap(([,labels])=>labels)])]
}
export const availableMaps=(game,count)=>(game.maps||[]).filter(m=>!m.max||m.max>=count)
export function caseWinner(rules,outcome){
 const winners=rules?.winnerByOutcome
 return winners&&Object.hasOwn(winners,outcome)?winners[outcome]:null
}
export function caseIssue(rules,players,outcome){
 const roles=Object.keys(rules?.roles||{})
 if(!roles.length)return ''
 if(players.length!==roles.length||!roles.every(role=>players.some(p=>p.role===role)))return 'Назначьте одного детектива и одного убийцу.'
 const winners=players.filter(p=>p.win)
 if(winners.length!==1)return 'Отметьте одного победителя.'
 const required=caseWinner(rules,outcome)
 return required&&winners[0].role!==required?'Победитель должен соответствовать исходу партии.':''
}
export function draftMatch(game,count,{sources,actors=[],previous=[],slot=null}={},random){
 const owns=item=>!sources||sources.includes(item.source)
 const fighterNames=new Map(game.roster.map(r=>[r.id,r.name.trim().toLocaleLowerCase('ru')]))
 const excluded=new Set([...(slot==null?previous:[...actors,...previous])].map(id=>fighterNames.get(id)))
 const variants=new Map()
 for(const row of game.roster.filter(owns)){
  const name=fighterNames.get(row.id)
  if(!excluded.has(name))variants.set(name,[...(variants.get(name)||[]),row.id])
 }
 const pool=shuffle([...variants.values()],random).map(ids=>ids.length===1?ids[0]:ids[uniform(ids.length,random)])
 if(slot!=null){
  if(!Number.isInteger(slot)||slot<0||slot>=count)throw Error('Выберите игрока для переброса')
  if(!pool.length)throw Error('В выбранных коробках нет другого бойца для переброса')
  return {actors:actors.map((id,index)=>index===slot?pool[0]:id)}
 }
 if(pool.length<count)throw Error('Слишком мало разных бойцов в выбранных коробках. Проверьте запрет повторов.')
 const maps=availableMaps(game,count).filter(owns)
 if(!maps.length)throw Error('В выбранных коробках нет арены для этого числа игроков')
 return {actors:pool.slice(0,count),map:maps[uniform(maps.length,random)].id}
}
export function groupWins(rows,label){
 const groups=new Map()
 for(const row of rows){
  const name=label(row)
  if(!name)continue
  const group=groups.get(name)||{name,games:0,wins:new Map()}
  group.games++
  for(const p of row.players)if(p.win&&p.actor)group.wins.set(p.actor,(group.wins.get(p.actor)||0)+1)
  groups.set(name,group)
 }
 return [...groups.values()].sort((a,b)=>b.games-a.games||a.name.localeCompare(b.name,'ru'))
}
export function combat(p,{monster=0,modifier=0,helper=0,extra=0,tie=false}={}){
 const hero=strength(p)+Number(helper)+Number(extra),enemy=Number(monster)+Number(modifier),delta=hero-enemy
 return {hero,enemy,delta,win:tie?delta>=0:delta>0,need:Math.max(0,(tie?0:1)-delta)}
}
export const total=values=>values.reduce((a,b)=>a+Number(b||0),0)
export function scored(rows){
 const scores=rows.map(p=>total(p.points)),max=Math.max(...scores)
 return rows.map((p,j)=>({...p,total:scores[j],win:scores[j]===max}))
}
export function filterMatches(rows,{game,box,from,to}={}){
 return rows.filter(m=>(!game||m.game===game)&&(!from||m.date>=from)&&(!to||m.date<=to)&&(!box||m.boxes.includes(box)||m.players.some(p=>p.source===box)))
}
export function stats(rows){
 const people=new Map(),actors=new Map(),pairs=new Map(),levels=[]
 const names=new Map()
 for(const m of rows)for(const p of m.players)if(!names.has(playerKey(p.name)))names.set(playerKey(p.name),p.name)
 const display=p=>names.get(playerKey(p.name))
 function add(map,id,win,name=id){
  const r=map.get(id)||{name,games:0,wins:0}
  r.games++;r.wins+=Number(win);map.set(id,r)
 }
 let picks=0
 for(const m of rows){
  for(const p of m.players){
   add(people,playerKey(p.name),p.win,display(p))
   if(p.actor){add(actors,p.actor,p.win);picks++}
   if(p.win&&Number.isFinite(p.level))levels.push(p.level)
  }
  for(let a=0;a<m.players.length;a++)for(let b=a+1;b<m.players.length;b++){
   const label=p=>display(p)+(p.actor?' · '+p.actor:'')
   let [x,y]=[m.players[a],m.players[b]].sort((u,v)=>label(u).localeCompare(label(v),'ru'))
   const key=JSON.stringify([label(x),label(y)])
   const r=pairs.get(key)||{a:label(x),b:label(y),nameA:display(x),nameB:display(y),left:0,right:0,shared:0,neither:0}
   if(x.win&&y.win)r.shared++;else if(x.win)r.left++;else if(y.win)r.right++;else r.neither++
   pairs.set(key,r)
  }
 }
 const rank=map=>[...map.values()].map(r=>({...r,losses:r.games-r.wins,rate:Math.round(100*r.wins/r.games)})).sort((a,b)=>b.wins-a.wins||b.rate-a.rate||a.name.localeCompare(b.name,'ru'))
 return {count:rows.length,people:rank(people),actors:rank(actors).map(r=>({...r,frequency:Math.round(100*r.games/picks)})),pairs:[...pairs.values()],average:levels.length?total(levels)/levels.length:null}
}

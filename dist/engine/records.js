export const strength=p=>Number(p.level)+Number(p.bonus)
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
 function add(map,id,win){
  const r=map.get(id)||{name:id,games:0,wins:0}
  r.games++;r.wins+=Number(win);map.set(id,r)
 }
 let picks=0
 for(const m of rows){
  for(const p of m.players){
   add(people,p.name,p.win)
   if(p.actor){add(actors,p.actor,p.win);picks++}
   if(p.win&&Number.isFinite(p.level))levels.push(p.level)
  }
  for(let a=0;a<m.players.length;a++)for(let b=a+1;b<m.players.length;b++){
   const label=p=>p.name+(p.actor?' · '+p.actor:'')
   let [x,y]=[m.players[a],m.players[b]].sort((u,v)=>label(u).localeCompare(label(v),'ru'))
   const key=JSON.stringify([label(x),label(y)])
   const r=pairs.get(key)||{a:label(x),b:label(y),nameA:x.name,nameB:y.name,left:0,right:0,shared:0,neither:0}
   if(x.win&&y.win)r.shared++;else if(x.win)r.left++;else if(y.win)r.right++;else r.neither++
   pairs.set(key,r)
  }
 }
 const rank=map=>[...map.values()].map(r=>({...r,losses:r.games-r.wins,rate:Math.round(100*r.wins/r.games)})).sort((a,b)=>b.wins-a.wins||b.rate-a.rate||a.name.localeCompare(b.name,'ru'))
 return {count:rows.length,people:rank(people),actors:rank(actors).map(r=>({...r,frequency:Math.round(100*r.games/picks)})),pairs:[...pairs.values()],average:levels.length?total(levels)/levels.length:null}
}

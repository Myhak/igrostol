import {shuffle,uniform} from './decks.js'

export const equipmentStrength=p=>Math.max(0,Number(p.bonus??0))
export const strength=(p,separateEquipment=false)=>separateEquipment?Math.max(0,Number(p.level)+equipmentStrength(p)):Number(p.level)+Number(p.bonus)
export const genderOf=p=>p.gender==='f'?'f':'m'
export const toggleGender=p=>({...p,gender:genderOf(p)==='f'?'m':'f'})
export const playerKey=name=>String(name??'').normalize('NFKC').trim().replace(/\s+/gu,' ').toLocaleLowerCase('ru')
export function mergeProfiles(db,source,target){
 const from=playerKey(source),to=playerKey(target),name=String(target).trim().replace(/\s+/gu,' ')
 if(!from||!to||source===target)throw Error('Выберите два профиля')
 const rows=[...db.matches,...Object.values(db.drafts),...Object.values(db.trackers),...Object.values(db.sessions)]
 const names=entry=>entry.widgets?.seats||(Array.isArray(entry.players)?entry.players:entry.seats||[])
 if(from!==to&&rows.some(entry=>{
  const keys=names(entry).map(p=>playerKey(p.name))
  return keys.includes(from)&&keys.includes(to)
 }))throw Error('Эти имена встречаются вместе в одной партии. Сначала проверьте участников этой партии.')
 const rename=label=>[from,to].includes(playerKey(label))?name:label
 for(const entry of rows){
  for(const player of names(entry))player.name=rename(player.name)
  for(const battle of entry.battles||[]){battle.name=rename(battle.name);if(battle.ally)battle.ally=rename(battle.ally)}
 }
 db.profiles=[...new Set(db.profiles.map(rename))]
 if(!db.profiles.includes(name))db.profiles.push(name)
}
export const freshTimers=()=>({game:{elapsed:0,startedAt:null},turn:{elapsed:0,startedAt:null,duration:120000,sound:false}})
export const elapsedTime=(clock,now)=>!clock?0:clock.elapsed+(clock.startedAt==null?0:Math.max(0,now-clock.startedAt))
export function changeTimer(timers,kind,action,now,value){
 const all=timers||freshTimers(),clock=all[kind]
 if(!clock||!['game','turn'].includes(kind)||!Number.isSafeInteger(now))throw Error('Неверный таймер')
 const elapsed=elapsedTime(clock,now),limit=kind==='turn'?clock.duration:Infinity
 switch(action){
  case 'start':return {...all,[kind]:{...clock,startedAt:clock.startedAt??now,elapsed:elapsed>=limit?0:clock.elapsed,...(elapsed>=limit?{startedAt:now}:{})}}
  case 'pause':return {...all,[kind]:{...clock,startedAt:null,elapsed:Math.min(elapsed,limit)}}
  case 'reset':return {...all,[kind]:{...clock,startedAt:null,elapsed:0}}
  case 'next':return {...all,[kind]:{...clock,startedAt:now,elapsed:0}}
  case 'duration':
   if(kind!=='turn'||!Number.isSafeInteger(value)||value<5000||value>3600000)throw Error('Выберите время от 5 секунд до 60 минут')
   return {...all,turn:{...clock,duration:value,elapsed:0,startedAt:null}}
  case 'sound':return {...all,turn:{...all.turn,sound:Boolean(value)}}
  default:throw Error('Неизвестная команда таймера')
 }
}
export const tileTotal=(game,boxes)=>Number(game.baseTiles||0)+game.expansions.filter(box=>boxes.includes(box.id)).reduce((n,box)=>n+(box.tileCount||0),0)
export const healthFor=fighter=>({hp:fighter?.hp??null,sidekicks:(fighter?.sidekicks||[]).flatMap(s=>
 Array.from({length:s.count},(_,i)=>({name:s.name+(s.count>1?' '+(i+1):''),hp:s.hp}))),deck:null,tokens:null})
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
function fighterPool(game,sources,excluded,random){
 const owns=item=>!sources||sources.includes(item.source)
 const fighterNames=new Map(game.roster.map(r=>[r.id,playerKey(r.name)]))
 const omitted=new Set(excluded.map(id=>fighterNames.get(id)))
 const variants=new Map()
 for(const row of game.roster.filter(owns)){
  const name=fighterNames.get(row.id)
  if(!omitted.has(name))variants.set(name,[...(variants.get(name)||[]),row.id])
 }
 return shuffle([...variants.values()],random).map(ids=>ids.length===1?ids[0]:ids[uniform(ids.length,random)])
}
export function tournamentPools(game,count,size,{sources,previous=[]}={},random){
 if(![2,3].includes(size)||!Number.isInteger(count)||count<1||count>game.players.max)throw Error('Укажите состав и 2 или 3 карты на игрока')
 const pool=fighterPool(game,sources,previous,random)
 if(pool.length<count*size)throw Error('Для такого пула не хватает разных бойцов в выбранных коробках')
 return Array.from({length:count},(_,i)=>pool.slice(i*size,(i+1)*size))
}
export function draftMatch(game,count,{sources,actors=[],previous=[],slot=null}={},random){
 const owns=item=>!sources||sources.includes(item.source)
 const pool=fighterPool(game,sources,slot==null?previous:[...actors,...previous],random)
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
export function combat(p,{monster=0,modifier=0,monsters,helper=0,extra=0,tie=false}={},separateEquipment=false){
 const adjusted=strength(p,separateEquipment)+Number(helper)+Number(extra)
 const hero=separateEquipment?Math.max(0,adjusted):adjusted
 const enemy=(monsters||[{monster,modifier}]).reduce((n,row)=>n+Number(row.monster)+Number(row.modifier),0)
 const delta=hero-enemy,win=tie?delta>=0:delta>0
 return {hero,enemy,delta,win,need:separateEquipment&&win?0:Math.max(0,(tie?0:1)+enemy-adjusted)}
}
export function battleConsequences(session,index,entry,{levels=0,elf=null,clearBonus=false}={}){
 const player=session.players[index],limit=99999
 if(!player||!Number.isInteger(levels)||levels<0||levels>3||elf!=null&&(!session.players[elf]||elf===index))throw Error('Проверьте последствия боя')
 const players=session.players.map((p,j)=>{
  if(index===j&&entry.result==='Победа')return {...p,level:Math.min(limit,p.level+levels)}
  if(elf===j&&entry.result==='Победа')return {...p,level:Math.min(limit,p.level+1)}
  if(index===j&&entry.result==='Смерть'&&clearBonus)return {...p,bonus:0}
  return p
 })
 return {...session,players,battles:[entry,...session.battles]}
}
export function skillCheck(target,cards,partial=0){
 const score=total(cards),difference=score-target
 return {score,difference,result:difference>=0?'Успех':-difference<=partial?'Частичный провал':'Провал'}
}
export function teamResults(players,{mode,outcome,teamWinner}={}){
 if(mode==='cooperative'){
  if(!['win','loss'].includes(outcome))throw Error('Укажите исход команды')
  return players.map(p=>({...p,win:outcome==='win'}))
 }
 if(mode==='teams'){
  if(players.length!==4||players.filter(p=>p.team==='A').length!==2||players.filter(p=>p.team==='B').length!==2||!['A','B'].includes(teamWinner))
   throw Error('Распределите по два игрока в каждую команду и укажите победителей')
  return players.map(p=>({...p,win:p.team===teamWinner}))
 }
 return players
}
export const total=values=>values.reduce((a,b)=>a+Number(b||0),0)
export function scored(rows){
 const scores=rows.map(p=>total(p.points)),max=Math.max(...scores)
 return rows.map((p,j)=>({...p,total:scores[j],win:scores[j]===max}))
}
export function heroesStandings(rows){
 const scores=scored(rows)
 const leaders=scores.flatMap((p,j)=>p.win?[j]:[])
 const tied=leaders.length>1?leaders:[]
 const reserves=tied.map(j=>scores[j].remainingResources)
 const needsResources=reserves.some(value=>!Number.isSafeInteger(value)||value<0)
 const mostResources=tied.length&&!needsResources?Math.max(...reserves):null
 const players=scores.map(p=>({...p,win:p.win&&!needsResources&&(mostResources==null||p.remainingResources===mostResources)}))
 return {players,tied,needsResources}
}
export function filterMatches(rows,{game,box,from,to}={}){
 return rows.filter(m=>(!game||m.game===game)&&(!from||m.date>=from)&&(!to||m.date<=to)&&(!box||m.boxes.includes(box)||m.players.some(p=>p.source===box)))
}
export function stats(rows){
 const people=new Map(),actors=new Map(),pairs=new Map(),levels=[],byCount=new Map(),months=new Map(),factions=new Map(),streaks=new Map(),first=new Map(),health=new Map(),actorScores=new Map(),sides=new Map()
 let cooperative=0,cooperativeWins=0
 const names=new Map()
 for(const m of rows)for(const p of m.players)if(!names.has(playerKey(p.name)))names.set(playerKey(p.name),p.name)
 const display=p=>names.get(playerKey(p.name))
 function add(map,id,win,name=id){
  const r=map.get(id)||{name,games:0,wins:0}
  r.games++;r.wins+=Number(win);map.set(id,r)
 }
 let picks=0
 for(const m of [...rows].reverse().sort((a,b)=>(a.date||'').localeCompare(b.date||''))){
  const size=m.players.length,group=byCount.get(size)||{size,games:0,wins:0,decisions:0}
  group.games++
  if(m.outcome==='win'||m.outcome==='loss'){
   cooperative++;cooperativeWins+=Number(m.outcome==='win')
   group.decisions++;group.wins+=Number(m.outcome==='win')
  }else{
   group.decisions+=size;group.wins+=m.players.filter(p=>p.win).length
  }
  byCount.set(size,group)
  if(m.date){const month=m.date.slice(0,7);months.set(month,(months.get(month)||0)+1)}
  if(m.faction)factions.set(m.faction,(factions.get(m.faction)||0)+1)
  if(m.tableSide)sides.set(m.tableSide,(sides.get(m.tableSide)||0)+1)
  const opener=m.players[m.firstPlayer]
  if(opener)add(first,playerKey(opener.name),opener.win,display(opener))
  for(const p of m.players){
   const key=playerKey(p.name),streak=streaks.get(key)||{current:0,best:0}
   add(people,key,p.win,display(p))
   streak.current=p.win?streak.current+1:0;streak.best=Math.max(streak.current,streak.best);streaks.set(key,streak)
   if(p.actor){
    add(actors,p.actor,p.win);picks++
    if(Number.isFinite(p.total)){
     const row=actorScores.get(p.actor)||{total:0,played:0}
     row.total+=p.total;row.played++;actorScores.set(p.actor,row)
    }
   }
   if(p.win&&Number.isFinite(p.level))levels.push(p.level)
   if(Number.isFinite(p.health?.hp)){
    const entry=health.get(key)||{name:display(p),games:0,hp:0}
    entry.games++;entry.hp+=p.health.hp;health.set(key,entry)
   }
  }
  if(m.outcome)continue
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
 return {count:rows.length,people:rank(people).map(p=>({...p,...streaks.get(playerKey(p.name))})),
  actors:rank(actors).map(r=>({ ...r,frequency:Math.round(100*r.games/picks),
   ...(actorScores.has(r.name)?{averageScore:actorScores.get(r.name).total/actorScores.get(r.name).played}:{})})),pairs:[...pairs.values()],average:levels.length?total(levels)/levels.length:null,
  byCount:[...byCount.values()].sort((a,b)=>a.size-b.size).map(r=>({...r,rate:Math.round(100*r.wins/r.decisions)})),
  months:[...months].reverse(),factions:[...factions],first:rank(first),sides:[...sides],
  cooperative:cooperative?{games:cooperative,wins:cooperativeWins,rate:Math.round(100*cooperativeWins/cooperative)}:null,
  health:[...health.values()].map(r=>({...r,average:r.hp/r.games}))}
}

import {playerKey} from './records.js'

export const cycladesModes={duel:'Дуэль',standard:'Каждый за себя',teams:'Командная'}
export const cycladesFormats={
 duel:{mode:'duel',size:2},standard3:{mode:'standard',size:3},standard4:{mode:'standard',size:4},
 standard5:{mode:'standard',size:5},teams4:{mode:'teams',size:4},teams6:{mode:'teams',size:6}
}
export const cycladesColors={
 yellow:['Жёлтая','#CBA448'],green:['Зелёная','#508357'],red:['Красная','#A73E3B'],
 purple:['Фиолетовая','#795699'],gray:['Серая','#535456'],blue:['Синяя','#3D6CA8']
}

export function cycladesGroups(format){
 const {mode,size}=cycladesFormats[format]
 const teamSize=mode==='teams'?2:1
 return Array.from({length:size/teamSize},(_,index)=>({
  id:String(index+1),indices:teamSize===2?[index*2,index*2+1]:[index]
 }))
}

const isCount=value=>Number.isSafeInteger(value)&&value>=0

export function cycladesStandings(data){
 const groups=cycladesGroups(data.format).map(group=>{
  const players=group.indices.map(index=>data.players[index])
  const complete=players.every(p=>isCount(p?.points?.[0]))
  const total=complete?players.reduce((sum,p)=>sum+p.points[0],0):null
  return {...group,total:isCount(total)?total:null,gold:data.gold[group.id]}
 })
 if(groups.some(g=>g.total===null))return {groups,tied:[],winners:[]}
 const most=Math.max(...groups.map(g=>g.total))
 const leaders=groups.filter(g=>g.total===most)
 if(leaders.length===1)return {groups,tied:[],winners:[leaders[0].id]}
 const tied=leaders.map(g=>g.id)
 if(leaders.some(g=>!isCount(g.gold)))return {groups,tied,winners:[]}
 const richest=Math.max(...leaders.map(g=>g.gold))
 return {groups,tied,winners:leaders.filter(g=>g.gold===richest).map(g=>g.id)}
}

export function cycladesMatch(game,data){
 const format=cycladesFormats[data.format]
 if(!format||data.players.length!==format.size)throw Error('Проверьте режим и число игроков')
 if(!/^\d{4}-\d{2}-\d{2}$/.test(data.date))throw Error('Укажите дату партии')
 const names=data.players.map(p=>playerKey(p.name))
 if(names.some(name=>!name)||new Set(names).size!==names.length)throw Error('Укажите разные имена всех игроков')
 const colors=data.players.flatMap(p=>p.colors)
 if(data.players.some(p=>p.colors.length!==(format.mode==='duel'?2:1))||
  colors.some(color=>!Object.hasOwn(cycladesColors,color))||new Set(colors).size!==colors.length)
  throw Error('Выберите разные цвета для всех фракций')
 const result=cycladesStandings(data)
 if(result.groups.some(g=>g.total===null))throw Error('Введите итоговые метрополии каждого игрока, включая ноль')
 if(!result.winners.length)throw Error('Укажите оставшееся золото у лидеров')
 if(data.minutes!==null&&(!isCount(data.minutes)||data.minutes<1||!isCount(data.minutes*60000)))throw Error('Укажите длительность целым числом минут')
 const boxes=game.expansions.filter(box=>data.extras.includes(box.id))
 const roster=game.roster.filter(hero=>hero.expansion==='base'||boxes.some(box=>box.id===hero.expansion))
 const players=result.groups.flatMap(group=>group.indices.map(index=>{
  const seat=data.players[index]
  return {
   name:seat.name.trim(),points:seat.points,colors:seat.colors,
   ...(format.mode==='teams'?{team:group.id}:{}),
   cycladesHeroes:roster.filter(hero=>seat.heroes.includes(hero.id)).map(({id,name})=>({id,name})),
   win:result.winners.includes(group.id)
  }
 }))
 return {
  date:data.date,note:data.note.trim(),boxes:boxes.map(box=>box.name),
  duration:data.minutes===null?null:data.minutes*60000,labels:['Метрополии'],players,
  cyclades:{format:data.format,mode:format.mode,gold:Object.fromEntries(result.tied.map(id=>[id,data.gold[id]]))}
 }
}

export function cycladesStats(matches){
 const people=new Map()
 for(const match of matches){
  if(!match.cyclades)continue
  for(const player of match.players){
   const key=playerKey(player.name)
   const total=people.get(key)||{name:player.name,played:0,wins:0,metropolises:0}
   total.played++
   if(player.win)total.wins++
   total.metropolises+=player.points[0]
   people.set(key,total)
  }
 }
 return [...people.values()].sort((a,b)=>b.wins-a.wins||a.name.localeCompare(b.name,'ru'))
}

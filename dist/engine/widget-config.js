const object=value=>value!=null&&typeof value==='object'&&!Array.isArray(value)
const text=value=>typeof value==='string'&&Boolean(value.trim())
const integer=Number.isSafeInteger
const list=value=>Array.isArray(value)?value:[]
const keys=(ids,validId)=>Array.isArray(ids)&&ids.length>0&&ids.every(validId)&&new Set(ids).size===ids.length
export function usesRoleJournal(game){
 return Boolean(game?.roleDeal&&game.matchResult?.type==='side'&&game.modules?.length===1&&game.modules[0]==='match-log')
}
export function hasTableWidgets(game){
 return Boolean(game&&game.resultMode!=='heroes-journal'&&!usesRoleJournal(game)&&(game.counters?.length||game.phases||game.draft||game.liveRules?.length||game.auction||game.roleDeal||game.matchFields?.length||game.matchResult||game.progression))
}
export function hasDeckWidgets(game){
 const counters=game.resultMode?game.counters?.filter(def=>def.scope==='player'):game.counters
 const roleIcons=game.visual?.rosterIcons
 return hasTableWidgets({...game,counters})||Boolean(roleIcons&&game.roster?.some(row=>Object.hasOwn(roleIcons,row.id)))
}

export function validateWidgets(game,raw,errors,validId){
 const validate=(key,label,valid)=>{
  if(raw[key]==null)return
  if(!valid(raw[key])){delete game[key];errors.push(label+' · неверная конфигурация')}
 }
 const rows=(value,test)=>Array.isArray(value)&&new Set(value.map(row=>row?.id)).size===value.length&&value.every(row=>object(row)&&validId(row.id)&&test(row))
 const labeled=row=>text(row.label)
 const bounds=c=>integer(c.min)&&integer(c.initial)&&c.initial>=c.min&&(c.max==null||integer(c.max)&&c.max>=c.initial)
 const within=(c,n)=>integer(n)&&n>=c.min&&(c.max==null||n<=c.max)
 const deckLimit=r=>object(r)&&game.decks.some(d=>d.id===r.deck)&&r.field==='controlLimit'&&(r.reset==null||typeof r.reset==='boolean')
 validate('counters','Счётчики',value=>rows(value,c=>labeled(c)&&bounds(c)&&
  (c.step==null||integer(c.step)&&c.step>0)&&(c.steps==null||Array.isArray(c.steps)&&c.steps.length>0&&c.steps.length<=8&&new Set(c.steps).size===c.steps.length&&c.steps.every(n=>integer(n)&&n!==0))&&
  ['warnAt','warnBelow','dangerAt','eliminateAt'].every(key=>c[key]==null||within(c,c[key]))&&
  (c.setup==null||typeof c.setup==='boolean'&&c.scope!=='player'&&c.max!=null)&&(c.group==null||text(c.group))&&
  (c.scope==null||['player','table'].includes(c.scope))&&(c.placement==null||['header','ledger'].includes(c.placement))&&
  (c.goalByPlayers==null||object(c.goalByPlayers)&&Object.entries(c.goalByPlayers).every(([n,target])=>/^\d+$/.test(n)&&Number(n)>=1&&within(c,target)))&&
  (c.cardLimit==null||deckLimit(c.cardLimit))))
 validate('phases','Фазы',p=>object(p)&&text(p.roundLabel)&&integer(p.rounds)&&p.rounds>=1&&p.rounds<=1000&&
  Array.isArray(p.steps)&&p.steps.length>0&&p.steps.every(text))
 validate('draft','Драфт',d=>object(d)&&text(d.label)&&game.roster.length>0&&
  [d.unique,d.allowRerollOne].every(x=>x==null||typeof x==='boolean')&&
  (d.uniqueBy==null||d.uniqueBy==='faction'&&game.roster.every(r=>text(r.faction)))&&
  (d.soloBot==null||object(d.soloBot)&&validId(d.soloBot.id)&&!game.roster.some(r=>r.id===d.soloBot.id)&&text(d.soloBot.name)&&
   (d.soloBot.exclude==null||game.roster.some(r=>r.id===d.soloBot.exclude))))
 validate('liveRules','Активные правила',value=>rows(value,r=>labeled(r)&&Array.isArray(r.values)&&r.values.length>0&&r.values.every(text)&&
  new Set(r.values).size===r.values.length&&r.values.includes(r.default)))
 validate('auction','Аукцион',a=>object(a)&&rows(a.gods,row=>text(row.name)&&(row.fixedLast==null||typeof row.fixedLast==='boolean'))&&
  a.gods.length>=2&&a.gods.filter(row=>row.fixedLast).length<=1)
 validate('roleDeal','Раздача ролей',r=>object(r)&&rows(r.roles,row=>text(row.name)&&(row.public==null||typeof row.public==='boolean'))&&r.roles.length>0&&
  object(r.counts)&&Array.from({length:game.players.max-game.players.min+1},(_,i)=>game.players.min+i).every(n=>{
   const values=r.counts[n]
   return object(values)&&Object.entries(values).every(([id,count])=>r.roles.some(role=>role.id===id)&&integer(count)&&count>=0)&&
    Object.values(values).reduce((sum,count)=>sum+count,0)===n
  })&&
  (r.healthCounter==null||game.counters?.some(c=>c.id===r.healthCounter&&c.scope==='player'&&c.eliminateAt!=null)))
 validate('progression','Последовательность дополнений',p=>object(p)&&text(p.label)&&keys(p.expansions,validId)&&p.expansions.every(id=>id!=='base'&&game.expansions.some(b=>b.id===id)))
 validate('matchFields','Поля партии',value=>rows(value,f=>labeled(f)&&['text','number'].includes(f.type)&&
  (f.suggest==null||typeof f.suggest==='boolean')&&(f.required==null||typeof f.required==='boolean')&&
  (f.min==null||f.type==='number'&&integer(f.min))))
 validate('matchResult','Итог партии',m=>{
  if(!object(m)||!['manual','points','counter','tokens','side'].includes(m.type)||
   ![m.requireActor,m.chooseWinner].every(value=>value==null||typeof value==='boolean'))return false
  if(m.type==='points')return game.scores.length>0
  if(m.type==='counter')return game.counters?.some(c=>c.id===m.counter&&c.scope==='player')
  if(!['tokens','side'].includes(m.type))return true
  const pool=m.type==='side'?list(game.roleDeal?.roles):game.roster
  if(!rows(m.sides,s=>labeled(s)&&keys(s.roles,validId)&&s.roles.every(id=>pool.some(r=>r.id===id))&&
   (m.type!=='tokens'||keys(s.fields,validId)&&s.fields.every(id=>game.matchFields?.some(f=>f.id===id&&f.type==='number'))))||m.sides.length<2)return false
  const roles=m.sides.flatMap(s=>s.roles)
  return new Set(roles).size===roles.length&&(m.type!=='tokens'||m.sides.some(s=>s.id===m.tie))
 })
 validate('actorStatsLabel','Статистика персонажей',text)
}

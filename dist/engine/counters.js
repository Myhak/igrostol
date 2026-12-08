export function legacyCounter({name,start,warning,warningHigh,...def}){
 return {...def,label:name,initial:start,scope:'table',placement:'ledger',
  ...(warning==null?{}:{[warningHigh?'warnAt':'warnBelow']:warning})}
}

export function mergeCounters(current=[],legacy=[]){
 return [...current,...legacy.filter(def=>!current.some(row=>row?.id===def.id))]
}

export function tableCounters(game){
 const counters=Array.isArray(game.counters)?game.counters:[]
 const legacy=Array.isArray(game.tableCounters)?game.tableCounters.filter(def=>def?.id).map(legacyCounter):[]
 return mergeCounters(counters,legacy).filter(def=>def&&def.scope!=='player')
}
export const counterSteps=def=>def.steps||[-(def.step||1),def.step||1]
export const clampCounter=(def,value,max=def.max)=>Math.max(def.min,Math.min(max??Number.MAX_SAFE_INTEGER,value))
export const tableReadings=session=>session?.counterValues?
 {...session.counterValues,...session.widgets?.counters}:session?.widgets?.counters

export function readCounter(values,def,max=def.max){
 const value=Object.hasOwn(values??{},def.id)?values[def.id]:def.initial
 return clampCounter(def,Number.isSafeInteger(value)?value:def.initial,max)
}

export function counterWidgets(widgets,counters){
 return {...(widgets??{seats:[],rules:{},fields:{}}),counters}
}

export function setCounterReading(widgets,def,value,seat){
 if(def.scope==='player')return {...widgets,seats:widgets.seats.map((row,index)=>index===seat?
  {...row,counters:{...row.counters,[def.id]:value}}:row)}
 return counterWidgets(widgets,{...widgets?.counters,[def.id]:value})
}

export function initialCounters(defs,setup){
 return Object.fromEntries(defs.map(def=>{
  const value=setup?.[def.id]
  return [def.id,def.setup&&Number.isSafeInteger(value)&&value===clampCounter(def,value)?value:def.initial]
 }))
}

const integers=values=>Object.fromEntries(Object.entries(values??{}).filter(([,value])=>Number.isSafeInteger(value)))

export function migrateCounterSession(session){
 if(!Array.isArray(session?.history))return session
 const {counterValues,history,...state}=session
 const legacyEntry=entry=>entry?.beforeTable?.field==='counterValues'||Object.hasOwn(entry?.beforeRound??{},'counterValues')
 if(!Object.hasOwn(session,'counterValues')&&!history.some(legacyEntry))return session
 let legacy=integers(counterValues),widgets=state.widgets
 const snapshot=()=>counterWidgets(widgets,{...legacy,...widgets?.counters})
 const before=snapshot(),entries=history.slice()
 // Replay the old undo snapshots backwards. Classic counters and the other widgets used separate storage.
 for(let i=entries.length-1;i>=0;i--){
  const entry=history[i],{beforeTable,beforeRound,beforeWidgets}=entry
  if(beforeWidgets)widgets=beforeWidgets
  if(beforeTable?.field==='widgets')widgets=beforeTable.value
  if(beforeTable?.field==='counterValues')legacy=integers(beforeTable.value)
  if(beforeRound)legacy=integers(beforeRound.counterValues)
  if(beforeTable?.field==='widgets'||beforeTable?.field==='counterValues'){
   const {beforeWidgets:ignored,...rest}=entry
   entries[i]={...rest,beforeTable:{field:'widgets',value:snapshot()}}
  }else if(beforeRound){
   const {counterValues:ignored,...round}=beforeRound
   entries[i]={...entry,beforeRound:round,beforeWidgets:snapshot()}
  }else if(beforeWidgets)entries[i]={...entry,beforeWidgets:snapshot()}
 }
 return {...state,widgets:before,history:entries}
}

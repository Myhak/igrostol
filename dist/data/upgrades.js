// One-time upgrades for installed catalog entries, including older JSON backups.
// Never replace an active session, a match, an uploaded photo or a custom roster.
export function upgradeCatalog(db,defaults){
 let changed=false
 for(const fresh of defaults){
  const saved=db.games.find(g=>g?.id===fresh.id)
  if(!saved){db.games.push(structuredClone(fresh));changed=true;continue}
  if(fresh.designVersion && (saved.designVersion||0)<fresh.designVersion){
   for(const key of ['theme','visual','designVersion'])saved[key]=structuredClone(fresh[key])
   changed=true
  }
  if(!(fresh.catalogVersion>1) || (saved.catalogVersion||1)>=fresh.catalogVersion)continue
  if(fresh.showExpansions===false){
   for(const key of ['showExpansions','allowFanCharacters','showCharacterSource','note'])saved[key]=fresh[key]
   // Keep local source metadata for old matches. Drop only obsolete draft selections.
   const draft=db.drafts?.[fresh.id+'-match']
   if(draft)draft.extras=[]
  }
  if(fresh.id==='thrones')upgradeWesteros(saved,fresh)
  saved.catalogVersion=fresh.catalogVersion
  changed=true
 }
 return changed
}
function upgradeWesteros(g,fresh){
 for(const k of ['expansions','decks','cards','setupOptions','sources'])if(!Array.isArray(g[k]))g[k]=[]
 const free=(rows,id)=>{let key=id,n=1;while(rows.some(x=>x?.id===key))key=id+'-'+n++;return key}
 let expansion=g.expansions.find(x=>x?.name?.toLowerCase()==='мать драконов')||g.expansions.find(x=>x?.id==='x1')
 if(!expansion){expansion={...fresh.expansions.find(x=>x.id==='x1')};g.expansions.push(expansion)}
 const option={...fresh.setupOptions[0],expansion:expansion.id}
 const existing=g.setupOptions.find(x=>x?.id===option.id)
 if(existing)Object.assign(existing,option);else g.setupOptions.push(option)
 for(const def of fresh.decks.filter(d=>!d.requiresOption)){
  const old=g.decks.find(d=>d?.id===def.id && d.name===def.name)
  if(old?.scenario?.when==='round-end' && old.timing==='Конец раунда'){
   old.scenario.when=def.scenario.when;old.timing=def.timing
  }
 }
 const def=fresh.decks.find(d=>d.requiresOption===option.id)
 let deck=g.decks.find(d=>/^Вестерос(?:а)?\s*(IV|4)$/iu.test(d?.name||''))
 if(!deck){deck={...structuredClone(def),id:free(g.decks,def.id)};g.decks.push(deck)}
 deck.requiresOption=option.id
 if(!g.cards.some(c=>c?.deck===deck.id)){
  for(const c of fresh.cards.filter(c=>c.deck===def.id)){
   g.cards.push({...c,id:free(g.cards,c.id),deck:deck.id,expansion:expansion.id})
  }
 }
 g.types={...fresh.types,...g.types}
 g.sources=[...new Set([...g.sources,...fresh.sources])]
}

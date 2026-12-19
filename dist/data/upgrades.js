import {normalizeCard,pruneFeatureReferences} from '../engine/config.js'
import {legacyCounter,tableCounters,mergeCounters,migrateCounterSession} from '../engine/counters.js'

export function migrateCounters(db){
 let changed=false
 for(const game of db.games){
  if(!Object.hasOwn(game??{},'tableCounters'))continue
  const old=Array.isArray(game.tableCounters)?game.tableCounters.filter(def=>def?.id):[]
  if(old.length)game.counters=mergeCounters(Array.isArray(game.counters)?game.counters:[],old.map(legacyCounter))
  delete game.tableCounters
  changed=true
 }
 for(const [id,session] of Object.entries(db.sessions??{})){
  const next=migrateCounterSession(session)
  if(next!==session){db.sessions[id]=next;changed=true}
 }
 return changed
}

export function removeUntrackedHealth(db){
 const ids=new Set(db.games.filter(g=>g?.adventure?.trackHealth===false).map(g=>g.id))
 if(!ids.size)return false
 const matches=(db.matches||[]).filter(match=>ids.has(match.game))
 const drafts=[...ids].map(id=>db.drafts?.[id+'-match'])
 let changed=false
 for(const row of [...matches,...drafts])for(const player of row?.players||[]){
  if(Object.hasOwn(player,'health')){delete player.health;changed=true}
 }
 return changed
}

// One-time upgrades for installed catalog entries, including older JSON backups.
// Preserve session and match data except for the explicitly requested game resets below.
export function upgradeCatalog(db,defaults){
 let changed=migrateCounters(db)
 for(const saved of db.games){
  if(!Array.isArray(saved?.cards))continue
  const cards=saved.cards.map(normalizeCard)
  if(cards.some((card,index)=>card!==saved.cards[index])){saved.cards=cards;changed=true}
 }
 for(const fresh of defaults){
  const saved=db.games.find(g=>g?.id===fresh.id)
  if(!saved){
   db.games.push(structuredClone(fresh))
   if(fresh.turnReference)rememberReference(db,fresh)
   changed=true;continue
  }
  const version=saved.catalogVersion||0,updated=fresh.catalogVersion>version
  const baseline=db.catalogReferences?.[fresh.id]
  if(fresh.turnReference&&(updated||!baseline)){
   if(baseline?sameValue(saved.turnReference,baseline):saved.turnReference==null)
    saved.turnReference=structuredClone(fresh.turnReference)
   if(!sameValue(baseline,fresh.turnReference)){rememberReference(db,fresh);changed=true}
  }
  if(fresh.designVersion && (saved.designVersion||0)<fresh.designVersion){
   for(const key of ['theme','visual','designVersion'])saved[key]=structuredClone(fresh[key])
   changed=true
  }
  // Match a stock label exactly. Custom labels, historical matches and active piles stay intact.
  for(const box of fresh.expansions||[]){
   const local=saved.expansions?.find(x=>x.id===box.id)
   if(!local)continue
   if(box.originalName&&local.name===box.originalName){
    for(const actor of saved.roster||[])if(actor.expansion===box.id&&actor.source===local.name)actor.source=box.name
    Object.assign(local,{name:box.name,originalName:box.originalName,workingTitle:box.workingTitle})
    changed=true
   }
   if(fresh.id==='hogwarts-battle'&&box.id==='x2'&&box.max===5&&local.max==null){local.max=5;changed=true}
  }
  if(fresh.id==='unfathomable'){
   const notice=saved.deckPlay?.notices?.find(n=>n.text==='Прибытие в Бостон · победа людей.')
   const replacement=fresh.deckPlay?.notices?.find(n=>n.all?.some(c=>c.counter==='distance'&&c.min===12))
   if(notice&&replacement&&notice.text!==replacement.text){Object.assign(notice,structuredClone(replacement));changed=true}
  }
  if(!updated)continue
  if(version<2&&fresh.showExpansions===false){
   for(const key of ['showExpansions','allowFanCharacters','showCharacterSource','note'])saved[key]=fresh[key]
   // Keep local source metadata for old matches. Drop only obsolete draft selections.
   const draft=db.drafts?.[fresh.id+'-match']
   if(draft)draft.extras=[]
  }
  if(fresh.id==='thrones'&&version<2)upgradeWesteros(saved,fresh)
  if(fresh.id==='maximum-apocalypse'&&version<2)upgradeApocalypse(saved,fresh)
  if(fresh.id==='bang-star-wars'&&version<2)upgradeBangJournal(db,saved,fresh)
  if(fresh.id==='deal-with-the-devil'&&version<2){
   saved.players=structuredClone(fresh.players)
   delete saved.phases
   resetGameRecords(db,fresh.id)
  }
  if(fresh.id==='geroi-3'&&version<2)upgradeHeroesJournal(db,saved,fresh)
  if(fresh.id==='dungeon-saga-origins'&&version<2)upgradeDungeonCampaign(db,saved,fresh)
  if(fresh.id==='cyclades'&&version<2)upgradeCycladesJournal(db,saved,fresh)
  if(fresh.id==='pathologic'&&version<2)upgradePathologic(saved)
  if(fresh.id==='sobakistan'&&version<2&&Array.isArray(saved.counters))saved.counters=saved.counters.filter(counter=>counter.id!=='round')
  const decks=addedDecks[fresh.id]
  if(decks&&version<(fresh.id==='thrones'?3:2))upgradeDeckCatalog(saved,fresh,decks)
  if(fresh.id==='unmatched'&&version<3&&fresh.maps){
   if(!Array.isArray(saved.maps))saved.maps=[]
   for(const map of fresh.maps)catalogEntry(saved.maps,map)
  }
  if(fresh.id==='city'&&fresh.caseOptions?.modes){
   saved.caseOptions={...structuredClone(fresh.caseOptions),...saved.caseOptions,modes:[...fresh.caseOptions.modes]}
   delete saved.caseOptions.scenarios
   delete saved.caseOptions.maxRound
   if(version<7){
    const obsolete=['Месть','Корысть','Ревность','Сокрытие улик','Власть']
    const previous=Array.isArray(saved.caseOptions.motives)?saved.caseOptions.motives:[]
    const custom=previous.filter(motive=>typeof motive==='string'&&!obsolete.includes(motive))
    saved.caseOptions.motives=[...new Set([...fresh.caseOptions.motives,...custom])]
   }
  }
  if(version<3&&(fresh.dangerTrack||fresh.cards?.some(c=>c.legacySpawn))&&Array.isArray(saved.cards))
   saved.cards=saved.cards.map(c=>withSpawnLevels(c,fresh.cards))
  if(fresh.id==='carcassonne'&&version<2&&fresh.expansionScores)saved.expansionScores={...fresh.expansionScores,...saved.expansionScores}
  if(fresh.id==='munchkin'&&version<2&&fresh.expansionGroups){
   saved.playerGender??=fresh.playerGender
   saved.expansionGroups??=[...fresh.expansionGroups]
   for(const box of saved.expansions||[]){
    const edition=fresh.expansions.find(x=>x.id===box.id&&x.name===box.name)
    if(edition)box.group??=edition.group
   }
  }
  if(fresh.id==='munchkin'&&version<3){
   const box=saved.expansions?.find(x=>x.id==='x18'&&x.name==='Munchkin 10 – Time Warp · Искривляние времени')
   const corrected=fresh.expansions?.find(x=>x.id==='x18')
   if(box&&corrected)box.name=corrected.name
  }
  if(version<5&&fresh.catalogVersion>=5&&fresh.id!=='city')upgradeFeatures(saved,fresh)
  if(saved.adventure&&fresh.adventure?.trackHealth===false)saved.adventure.trackHealth=false
  if(fresh.trackTiles===false)saved.trackTiles=false
  if(fresh.deckPlay?.manualDraws&&!saved.deckPlay?.manualDraws){
   const {zones='spawn-zones',round='round'}=saved.deckPlay?.spawn??{}
   saved.deckPlay={...saved.deckPlay,manualDraws:true}
   delete saved.deckPlay.spawn
   delete saved.dangerTrack
   if(saved.counters)saved.counters=saved.counters.filter(def=>def.id!==zones&&def.id!==round)
  }
  const outcome=saved.deckPlay?.counterOutcome
  if(saved.id==='thrones'&&fresh.catalogVersion>=8&&outcome?.counter==='wildling-threat'&&Array.isArray(outcome.options)){
   outcome.options=outcome.options.filter(option=>!['Дозор победил → 0','Одичалые победили → −2'].includes(option?.label))
   if(!outcome.options.length)delete saved.deckPlay.counterOutcome
  }
  upgradeAuditCatalog(saved,fresh,version)
  saved.catalogVersion=fresh.catalogVersion
  changed=true
 }
 return removeUntrackedHealth(db)||changed
}
function rememberReference(db,game){
 db.catalogReferences??={}
 db.catalogReferences[game.id]=structuredClone(game.turnReference)
}
function upgradeBangJournal(db,saved,fresh){
 for(const key of ['modules','roleDeal','matchResult','actorStatsLabel'])saved[key]=structuredClone(fresh[key])
 delete saved.counters
 saved.sources=[...new Set([...(saved.sources??[]),...fresh.sources])]
 if(saved.visual){
  for(const key of ['trackerLayout','counterLabels','counterIcons','counterValueOnly'])delete saved.visual[key]
  saved.visual.copy={...saved.visual.copy,save:fresh.visual.copy.save}
 }
 resetGameRecords(db,fresh.id)
}
function resetGameRecords(db,id){
 if(db.matches)db.matches=db.matches.filter(match=>match.game!==id)
 delete db.trackers?.[id]
 delete db.sessions?.[id]
 for(const suffix of ['-start','-table','-match','-timers'])delete db.drafts?.[id+suffix]
}
function upgradeCycladesJournal(db,saved,fresh){
 for(const key of ['edition','players','resultMode','expansions','roster'])saved[key]=structuredClone(fresh[key])
 for(const key of ['auction','counters','matchResult'])delete saved[key]
 saved.visual={...saved.visual,...structuredClone(fresh.visual)}
 delete saved.visual.godIcons
 saved.sources=[...new Set([...(saved.sources||[]),...fresh.sources])]
 resetGameRecords(db,fresh.id)
 delete db.collections?.[fresh.id]
}
function upgradeDungeonCampaign(db,saved,fresh){
 const id=fresh.id
 const photos=new Set([...(saved.cards||[]),...(db.sessions?.[id]?.cards||[])].map(card=>card?.photo).filter(Boolean))
 for(const key of ['modules','resultMode','roster','expansions','decks','cards','types','turnReference'])saved[key]=structuredClone(fresh[key])
 for(const key of ['counters','deckPlay','trackerFeatures','timers'])delete saved[key]
 saved.visual={...saved.visual,...structuredClone(fresh.visual)}
 for(const key of ['counterLabels','counterIcons','counterOrder','counterSpotlight','copy','sheetLabel','deckLabels','deckStamps','deckIcons'])delete saved.visual[key]
 saved.sources=[...new Set([...(saved.sources||[]),...fresh.sources])]
 resetGameRecords(db,id)
 delete db.collections?.[id]
 const catalogs=[...db.games,...Object.values(db.sessions||{}),...Object.values(db.trackers||{}).map(table=>table?.dungeon)]
 for(const catalog of catalogs)for(const card of catalog?.cards||[])photos.delete(card?.photo)
 for(const key of photos)delete db.photos?.[key]
}
function upgradeHeroesJournal(db,saved,fresh){
 for(const key of ['modules','resultMode','scores','draft'])saved[key]=structuredClone(fresh[key])
 delete saved.counters
 delete saved.matchResult
 saved.sources=[...new Set([...(saved.sources??[]),...fresh.sources])]
 saved.expansions??=[]
 for(const box of fresh.expansions){
  const installed=saved.expansions.find(row=>row.id===box.id)
  if(installed&&['Совместимость: Герои','Совместимость: Герои 2'].includes(installed.name))installed.name=box.name
  if(!installed)saved.expansions.push(structuredClone(box))
 }
 saved.roster??=[]
 for(const row of fresh.roster)if(!saved.roster.some(installed=>installed.id===row.id))saved.roster.push(structuredClone(row))
 if(saved.visual){
  delete saved.visual.trackerLayout
  delete saved.visual.sheetMarks
  saved.visual.artifact=fresh.visual.artifact
  saved.visual.copy={...saved.visual.copy,save:fresh.visual.copy.save}
 }
 resetGameRecords(db,fresh.id)
}
function upgradePathologic(saved){
 const obsolete=['day','infected','saved'],visual=saved.visual
 if(Array.isArray(saved.counters))saved.counters=saved.counters.filter(counter=>!obsolete.includes(counter.id))
 if(obsolete.includes(visual?.counterSpotlight)){
  delete visual.counterSpotlight
  delete visual.counterSpotlightMax
 }
 if(Array.isArray(visual?.counterOrder))visual.counterOrder=visual.counterOrder.filter(id=>!obsolete.includes(id))
 if(visual?.counterLabels)for(const id of obsolete)delete visual.counterLabels[id]
 const oldStep={title:'День и районы',steps:['Отмечайте день, заражённые и спасённые районы по состоянию города.']}
 if(Array.isArray(saved.turnReference))saved.turnReference=saved.turnReference.filter(row=>!sameValue(row,oldStep))
}
function upgradeApocalypse(saved,fresh){
 saved.deckPlay={...saved.deckPlay,disabledDecks:[...new Set([...(saved.deckPlay?.disabledDecks??[]),...fresh.deckPlay.disabledDecks])]}
 saved.counters=(saved.counters??[]).filter(counter=>!['day','hunger'].includes(counter.id))
 saved.expansionGroups??=[...fresh.expansionGroups]
 saved.expansions??=[]
 const kaiju=saved.expansions.find(box=>box.id==='x2'&&box.name==='Кайдзю')
 if(kaiju)kaiju.name=fresh.expansions.find(box=>box.id==='x2').name
 for(const def of fresh.expansions){
  if(def.id==='base'&&saved.expansions.some(box=>box.id==='base'))continue
  const box=saved.expansions.find(box=>box.name===def.name)||catalogEntry(saved.expansions,def)
  if(def.group)box.group??=def.group
 }
 saved.sources=[...new Set([...(saved.sources??[]),...fresh.sources])]
 const oldStart={title:'Начало хода',steps:['Сверьте день и состояние группы с листом сценария.']}
 const oldThreat={title:'Появление угрозы',steps:['Откройте карту из колоды монстров, когда этого требует сценарий.']}
 if(Array.isArray(saved.turnReference))saved.turnReference=saved.turnReference
  .filter(row=>!sameValue(row,oldThreat)).map(row=>sameValue(row,oldStart)?structuredClone(fresh.turnReference[0]):row)
}
const previousInk={
 city:['panel','#3A342C'],'maximum-apocalypse':['muted','#8F8573'],sobakistan:['muted','#8D8677'],
 'defenders-of-the-wild':['muted','#8B9682'],pathologic:['muted','#928975']
}
function upgradeAuditCatalog(saved,fresh,version){
 for(const key of ['timers','deckPlay','trackerFeatures'])if(fresh[key]!=null)saved[key]??=structuredClone(fresh[key])
 for(const row of saved.decks||[]){
  const freshDeck=fresh.decks.find(deck=>deck.id===row.id)
  if(freshDeck?.filterByTag)row.filterByTag??=structuredClone(freshDeck.filterByTag)
  if(freshDeck?.hideFromLedger)row.hideFromLedger??=true
 }
 for(const row of saved.counters||[]){
  const freshCounter=fresh.counters?.find(counter=>counter.id===row.id)
  if(freshCounter?.group)row.group??=freshCounter.group
 }
 for(const card of fresh.cards||[]){
  if(card.sample&&card.catalogSince>version&&saved.decks?.some(deck=>deck.id===card.deck)&&saved.expansions?.some(box=>box.id===card.expansion))
   catalogEntry(saved.cards??=[],card)
 }
 const [key,old]=previousInk[saved.id]||[]
 if(key&&saved.theme?.[key]===old)saved.theme[key]=fresh.theme[key]
 pruneFeatureReferences(saved)
}
const featureDecks={
 thrones:['objectives','iron-bank'],
 'outer-rim':['contact-yellow','contact-orange','contact-green','contact-blue','market','ai-deck','core-worlds'],
 unfathomable:['items','allies','feats'],
 munchkin:['dungeons','portals']
}
const sampleFixes={
 'white-death-demo':['abominations-citadel','abominations-gate','abominations-beast','spawn-vanguard','spawn-ridge','spawn-imperial'],
 'zombicide-undead-or-alive':['abominations-frontier','abominations-gears','abominations-rider','abominations-dust','spawn-canyon','spawn-rail','bounty-rifle','bounty-shotgun','bounty-steam'],
 'outer-rim':['nav-encounter-patrol','nav-encounter-breakdown','nav-encounter-beacon','nav-encounter-lane','planet-encounter-market','planet-encounter-repair','planet-encounter-cargo','contact-runner','contact-fugitive','contact-guide','ambitions-broker','ambitions-hunter','ambitions-crew'],
 unfathomable:['waypoints-buoy','waypoints-current','waypoints-storm','waypoints-station','damage-hull','damage-engine','damage-hold','damage-bridge','spells-ward','spells-call','spells-banish','boons-banes-lamp','boons-banes-oath','boons-banes-flood','boons-banes-echo']
}
function sameValue(a,b){
 if(a===b)return true
 if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false
 const keys=Object.keys(a)
 return keys.length===Object.keys(b).length&&keys.every(key=>Object.hasOwn(b,key)&&sameValue(a[key],b[key]))
}
function upgradeFeatures(saved,fresh){
 for(const key of ['customDice','resultMode','baseTiles','adventure'])
  if(fresh[key]!=null)saved[key]??=structuredClone(fresh[key])
 for(const key of sampleFixes[saved.id]||[]){
  const target=fresh.cards.find(c=>c.id===key),installed=saved.cards?.find(c=>c.id===key)
  if(!target?.sample||!installed)continue
  const previous={...target};delete previous.sample
  if(target.deck.startsWith('contact-'))previous.deck='contact'
  if(target.deck==='planet-encounter')delete previous.tags
  if(sameValue(installed,previous))Object.assign(installed,structuredClone(target))
 }
 if(saved.id==='outer-rim'){
  const blue=fresh.cards.find(c=>c.id==='outer-rim-1'),installed=saved.cards?.find(c=>c.id==='outer-rim-1')
  if(blue&&sameValue(installed,{...blue,deck:'contact'}))installed.deck=blue.deck
  const fame=legacyCounter({id:'fame',name:'Слава',min:0,max:10,start:0})
  if(saved.counters)saved.counters=saved.counters.filter(c=>!sameValue(c,fame))
  if(!saved.cards?.some(c=>c.deck==='contact'))saved.decks=saved.decks?.filter(d=>d.id!=='contact'||d.name!=='Контакты')
 }
 if(saved.id==='unfathomable'){
  const deck=saved.decks?.find(d=>d.id==='waypoints'),def=fresh.decks.find(d=>d.id==='waypoints')
  if(deck?.name===def.name&&deck.scenario?.when===def.scenario.when)deck.scenario.pick??=structuredClone(def.scenario.pick)
 }
 upgradeDeckCatalog(saved,fresh,featureDecks[saved.id]||[])
 for(const def of fresh.expansions||[]){
  const box=saved.expansions.find(x=>x.id===def.id&&x.name===def.name)
  if(box&&def.tileCount!=null)box.tileCount??=def.tileCount
 }
 if(fresh.expansionScores)saved.expansionScores={...structuredClone(fresh.expansionScores),...saved.expansionScores}
 saved.roster??=[]
 for(const def of fresh.roster||[]){
  const row=saved.roster.find(x=>x.id===def.id&&x.name===def.name&&x.source===def.source)
  if(!row&&saved.id==='thrones')catalogEntry(saved.roster,def)
  if(row)for(const key of ['hp','sidekicks','color'])if(def[key]!=null)row[key]??=structuredClone(def[key])
 }
}
// Installed cards and session snapshots can contain the original sample text.
// Only match untouched sample content, keeping edited and photographed cards.
export function withSpawnLevels(card,catalog){
 if(!card?.sample||card.levels||card.photo||card.choices?.length)return card
 const fresh=catalog?.find(c=>c.id===card.id&&c.game===card.game&&c.deck===card.deck&&c.name===card.name&&c.legacySpawn)
 const legacy=fresh?.legacySpawn
 if(!legacy||card.effectText!==legacy.effectText||card.scaling?.text!==legacy.scalingText||
  (card.scaling&&card.scaling.type!=='per-player'))return card
 return {...card,effectText:fresh.effectText,levels:{...fresh.levels},scaling:null}
}
const addedDecks={
 thrones:['wildlings','tides'],
 unfathomable:['waypoints','damage','spells','boons-banes'],
 'outer-rim':['nav-encounter','planet-encounter','contact','ambitions'],
 'white-death-demo':['abominations','spawn'],
 'zombicide-undead-or-alive':['abominations','spawn','bounty']
}
const free=(rows,id)=>{let key=id,n=1;while(rows.some(x=>x?.id===key))key=id+'-'+n++;return key}
function catalogEntry(rows,def){
 let entry=rows.find(x=>x?.id===def.id&&x.name===def.name)
 if(!entry){entry={...structuredClone(def),id:free(rows,def.id)};rows.push(entry)}
 return entry
}
function upgradeDeckCatalog(saved,fresh,ids){
 for(const key of ['expansions','setupOptions','decks','cards'])if(!Array.isArray(saved[key]))saved[key]=[]
 const counters=tableCounters(fresh)
 if(counters.length)saved.counters=mergeCounters(saved.counters??[],structuredClone(counters))
 if(fresh.dangerTrack)saved.dangerTrack=true
 const box=id=>{
  const def=fresh.expansions.find(x=>x.id===id)
  if(id==='base'&&saved.expansions.some(x=>x.id==='base'))return 'base'
  return (saved.expansions.find(x=>x.name===def.name)||catalogEntry(saved.expansions,def)).id
 }
 const legacy=saved.id==='outer-rim'&&saved.decks.find(d=>d.id==='encounter'&&d.name==='Встречи')
 for(const id of ids){
  const def=fresh.decks.find(d=>d.id===id)
  if(!def)continue
  const entry=catalogEntry(saved.decks,def)
  if(def.trackerAlert)entry.trackerAlert=def.trackerAlert
  if(def.expansion)entry.expansion=box(def.expansion)
  if(def.requiresOption){
   const option=fresh.setupOptions.find(o=>o.id===def.requiresOption)
   const installed=catalogEntry(saved.setupOptions,{...option,expansion:box(option.expansion)})
   entry.requiresOption=installed.id
  }
  for(const card of fresh.cards.filter(c=>c.deck===id)){
   const existing=saved.cards.find(c=>c.id===card.id)
   if(legacy&&existing?.deck===legacy.id&&existing.name===card.name)existing.deck=entry.id
   if(existing?.deck===entry.id){
    if(card.tags&&!existing.tags)existing.tags=[...card.tags]
   }else if(card.id.startsWith(id+'-')||!existing){
    saved.cards.push({...structuredClone(card),id:free(saved.cards,card.id),deck:entry.id,expansion:box(card.expansion)})
   }
  }
 }
 if(legacy&&!saved.cards.some(c=>c.deck===legacy.id))saved.decks=saved.decks.filter(d=>d!==legacy)
}
function upgradeWesteros(g,fresh){
 for(const k of ['expansions','decks','cards','setupOptions','sources'])if(!Array.isArray(g[k]))g[k]=[]
 let expansion=g.expansions.find(x=>x?.name?.toLowerCase()==='мать драконов')||g.expansions.find(x=>x?.id==='x1')
 if(!expansion){expansion={...fresh.expansions.find(x=>x.id==='x1')};g.expansions.push(expansion)}
 const option={...fresh.setupOptions.find(x=>x.id==='targaryen'),expansion:expansion.id}
 const existing=g.setupOptions.find(x=>x?.id===option.id)
 if(existing)Object.assign(existing,option);else g.setupOptions.push(option)
 for(const def of fresh.decks.filter(d=>!d.requiresOption&&d.scenario?.when==='westeros')){
  const old=g.decks.find(d=>d?.id===def.id && d.name===def.name)
  if(old?.scenario?.when==='round-end' && old.timing==='Конец раунда'&&def.scenario){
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

import {local} from './local.js'
import {removeCatalogExpansion} from '../engine/config.js'

export function pruneUnusedPhotos(db){
 const catalogs=[...db.games,...Object.values(db.sessions),...Object.values(db.trackers).map(table=>table?.dungeon)]
 const used=new Set(catalogs.flatMap(catalog=>Array.isArray(catalog?.cards)?catalog.cards.map(card=>card?.photo):[]))
 for(const book of [...(db.matches||[]).filter(m=>m.legend),db.drafts?.['call-to-adventure-legend']]){
  for(const player of book?.players||[]){
   used.add(player.board)
   for(const act of player.acts||[])used.add(act.photo)
  }
 }
 for(const key of Object.keys(db.photos))if(!used.has(key))delete db.photos[key]
}
export function removeGameExpansion(db,gameId,id){
 const game=db.games.find(row=>row.id===gameId)
 removeCatalogExpansion(game,id)
 for(const suffix of ['-match','-start','-table']){
  const draft=db.drafts[gameId+suffix]
  if(!draft)continue
  draft.extras=draft.extras.filter(box=>box!==id)
  if(draft.level===id)delete draft.level
 }
 if(db.collections?.[gameId])db.collections[gameId]=db.collections[gameId].filter(box=>box!==id)
 pruneUnusedPhotos(db)
}

export function collectionBoxes(game){
 if(game.maps?.length)return [...new Set([...game.roster,...game.maps].map(x=>x.source))]
  .sort((a,b)=>a.localeCompare(b,'ru')).map(name=>({id:name,name}))
 return game.showExpansions===false?[]:game.expansions.filter(x=>x.id!=='base')
}
export function collectionFor(db,game){
 if(!Array.isArray(db.collections?.[game.id]))return undefined
 const boxes=new Set(collectionBoxes(game).map(box=>box.id))
 return db.collections[game.id].filter(id=>boxes.has(id))
}
export function setCollection(db,game,ids){
 const selected=new Set(ids)
 db.collections??={}
 db.collections[game.id]=collectionBoxes(game).map(box=>box.id).filter(id=>selected.has(id))
}
// A module URL is opt-in. The adapter must implement load(id) and
// save(id, state, expectedRevision), returning the next revision.
export async function storage(moduleURL=null){
 if(!moduleURL)return local
 const adapter=await (await import(moduleURL)).connect({local})
 if(typeof adapter.load!=='function'||typeof adapter.save!=='function')throw Error('Некорректный модуль хранения')
 return adapter
}

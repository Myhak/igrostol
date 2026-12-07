import {local} from './local.js'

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

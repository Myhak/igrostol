import {local} from './local.js'
// A module URL is opt-in. The adapter must implement load(id) and
// save(id, state, expectedRevision), returning the next revision.
export async function storage(moduleURL=null){
 if(!moduleURL)return local
 const adapter=await (await import(moduleURL)).connect({local})
 if(typeof adapter.load!=='function'||typeof adapter.save!=='function')throw Error('Некорректный модуль хранения')
 return adapter
}

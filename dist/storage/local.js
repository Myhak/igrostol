// Keep photographs out of routine turn writes. State and changed images commit
// together. The revision check runs inside the same read/write transaction.
let opening
const loaded=new Map()
function open(){
 return opening??=new Promise((resolve,reject)=>{
  const r=indexedDB.open('igrostol',2)
  r.onupgradeneeded=()=>{
   for(const name of ['sessions','photos'])if(!r.result.objectStoreNames.contains(name))r.result.createObjectStore(name)
  }
  r.onsuccess=()=>{r.result.onversionchange=()=>r.result.close();resolve(r.result)}
  r.onerror=()=>reject(r.error)
  r.onblocked=()=>reject(Error('Закройте другие вкладки игры и обновите страницу'))
 })
}
export const local={
 async load(id){
  const database=await open()
  return new Promise((resolve,reject)=>{
   const tx=database.transaction(['sessions','photos'])
   const read=tx.objectStore('sessions').get(id),photos={}
   read.onsuccess=()=>{
    for(const key of read.result?.photoKeys||[]){
     const r=tx.objectStore('photos').get([id,key])
     r.onsuccess=()=>{if(r.result)photos[key]=r.result}
    }
   }
   tx.oncomplete=()=>{
    const record=read.result
    if(record?.photoKeys)record.state.photos=photos
    loaded.set(id,{...photos})
    resolve(record??null)
   }
   tx.onabort=()=>reject(tx.error)
  })
 },
 async save(id,state,revision){
  const database=await open()
  return new Promise((resolve,reject)=>{
   const tx=database.transaction(['sessions','photos'],'readwrite')
   const store=tx.objectStore('sessions'),images=tx.objectStore('photos'),read=store.get(id)
   const {photos={},...rest}=state
   let conflict=false
   read.onsuccess=()=>{
    if((read.result?.revision??0)!==revision){conflict=true;tx.abort();return}
    const previous=loaded.get(id)||{}
    for(const key of read.result?.photoKeys||[])if(!Object.hasOwn(photos,key))images.delete([id,key])
    for(const [key,data] of Object.entries(photos))if(previous[key]!==data)images.put(data,[id,key])
    store.put({state:rest,photoKeys:Object.keys(photos),revision:revision+1},id)
   }
   tx.oncomplete=()=>{loaded.set(id,{...photos});resolve(revision+1)}
   tx.onabort=()=>reject(conflict?Object.assign(Error('Данные изменились в другой вкладке.'),{code:'revision-conflict'}):tx.error||Error('Не удалось сохранить данные'))
  })
 }
}

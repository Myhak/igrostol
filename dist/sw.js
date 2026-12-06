const cacheName='igrostol-41cf786bf89ece77'
const files=[
  "./",
  "./app.js",
  "./architecture.html",
  "./assets/Bold.woff",
  "./assets/CondBold.woff",
  "./assets/LICENSE.txt",
  "./assets/NOTO-LICENSE.txt",
  "./assets/Regular.woff",
  "./assets/SansMono-Regular.woff",
  "./assets/Semibold.woff",
  "./assets/Serif-BoldItalic.woff",
  "./assets/SerifDisplay-Bold.woff",
  "./assets/bell.webp",
  "./assets/castle.webp",
  "./assets/dice.svg",
  "./assets/duel.webp",
  "./assets/fire.webp",
  "./assets/horde.webp",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./assets/logo.svg",
  "./assets/loot.webp",
  "./assets/noir.webp",
  "./assets/sea.webp",
  "./assets/space.webp",
  "./assets/storm.webp",
  "./assets/street.webp",
  "./assets/table.svg",
  "./assets/throne.webp",
  "./assets/west.webp",
  "./data/carcassonne.json",
  "./data/city.json",
  "./data/game.json",
  "./data/index.json",
  "./data/munchkin.json",
  "./data/outer-rim.json",
  "./data/template.json",
  "./data/thrones.json",
  "./data/unfathomable.json",
  "./data/unmatched.json",
  "./data/upgrades.js",
  "./data/zombicide-undead-or-alive.json",
  "./engine/backup.js",
  "./engine/config.js",
  "./engine/decks.js",
  "./engine/records.js",
  "./icons.js",
  "./index.html",
  "./manifest.webmanifest",
  "./storage/index.js",
  "./storage/local.js",
  "./style.css",
  "./ui/admin.js",
  "./ui/common.js",
  "./ui/deck.js",
  "./ui/journal.js",
  "./ui/tracker.js"
]
// Runtime
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(cacheName)
 await cache.addAll(files.map(path=>new Request(new URL(path,self.registration.scope),{cache:'reload'})))
 await self.skipWaiting()
})()))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const name of await caches.keys())if(name.startsWith('igrostol-')&&name!==cacheName)await caches.delete(name)
 await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url)
 if(req.method!=='GET'||url.origin!==location.origin)return
 event.respondWith(caches.open(cacheName).then(async cache=>(await cache.match(req,{ignoreSearch:true}))||fetch(req)))
})

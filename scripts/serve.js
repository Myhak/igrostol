import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {resolve,extname,sep} from 'node:path'
const root=resolve('dist')
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.webmanifest':'application/manifest+json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.woff':'font/woff','.woff2':'font/woff2','.zip':'application/zip'}
createServer(async(req,res)=>{
  try{
    const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname)
    const file=resolve(root,'.'+(path==='/'?'/index.html':path))
    if(!file.startsWith(root+sep))throw Error()
    const body=await readFile(file)
    res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream'})
    res.end(body)
  }catch{res.writeHead(404);res.end('404')}
}).listen(4173,'127.0.0.1',()=>console.log('http://127.0.0.1:4173'))

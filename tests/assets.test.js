import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const root=new URL('../dist/',import.meta.url)
const read=name=>readFileSync(new URL(name,root),'utf8')
test('Кэш установки содержит все локальные карты, шрифты, модули и иконки',()=>{
  const files=runInNewContext(read('sw.js')+'\nfiles',{self:{addEventListener(){}}})
  for(const file of files)assert.ok(existsSync(new URL(file,root)),file)
  const game=JSON.parse(read('data/game.json'))
  const manifest=JSON.parse(read('manifest.webmanifest'))
  const assets=[...game.cards.map(c=>'assets/'+c.art+'.webp'),...manifest.icons.map(i=>i.src),
    ...Array.from(read('style.css').matchAll(/url\(([^)]+)\)/g),m=>m[1]),
    ...Array.from(read('app.js').matchAll(/from '\.\/(.*?)'/g),m=>m[1])]
  for(const name of assets)assert.ok(files.includes('./'+name),name)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync,readdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {relative,join} from 'node:path'
import {runInNewContext} from 'node:vm'
const root=new URL('../dist/',import.meta.url)
const read=name=>readFileSync(new URL(name,root),'utf8')
test('Кэш установки содержит все локальные карты, шрифты, модули и иконки',()=>{
  const files=runInNewContext(read('sw.js')+'\nfiles',{self:{addEventListener(){}}})
  for(const file of files)assert.ok(existsSync(new URL(file,root)),file)
  const game=JSON.parse(read('data/game.json'))
  const manifest=JSON.parse(read('manifest.webmanifest'))
  const assets=[...game.cards.map(c=>'assets/'+c.art+'.webp'),...manifest.icons.map(i=>i.src),
    ...Array.from(read('index.html').matchAll(/rel="stylesheet" href="\.\/(.*?)"/g),m=>m[1]),
    ...Array.from(read('style.css').matchAll(/url\(([^)]+)\)/g),m=>m[1]),
    ...Array.from(read('app.js').matchAll(/from '\.\/(.*?)'/g),m=>m[1])]
  for(const name of assets)assert.ok(files.includes('./'+name),name)
})

test('Латиница и кириллица всех шрифтов доступны из кэша установки',()=>{
 const files=runInNewContext(read('sw.js')+'\nfiles',{self:{addEventListener(){}}})
 const css=read('fonts.css')
 for(const [,path] of css.matchAll(/url\(([^)]+)\)/g))assert.ok(files.includes('./'+path),path)
 for(const name of JSON.parse(read('data/index.json'))){
  const game=JSON.parse(read('data/'+name+'.json'))
  for(const key of ['title-font','body-font']){
   const family=game.theme[key].split(',')[0].replace(/^'|'$/g,'')
   const faces=Array.from(css.matchAll(/@font-face\s*\{[^}]+\}/g),match=>match[0]).filter(face=>face.includes("font-family: '"+family+"'"))
   assert.ok(faces.some(face=>face.includes('U+0301, U+0400-045F')),family+' · кириллица')
   assert.ok(faces.some(face=>face.includes('U+0000-00FF')),family+' · латиница')
  }
 }
})

test('Офлайн-кэш включает все конфиги, модули и SVG из dist',()=>{
 const files=new Set(runInNewContext(read('sw.js')+'\nfiles',{self:{addEventListener(){}}}))
 const dir=fileURLToPath(root)
 for(const file of readdirSync(dir,{recursive:true,withFileTypes:true})){
  if(!file.isFile()||file.name==='sw.js'||!(/\.(json|js|svg)$/.test(file.name)))continue
  const path='./'+relative(dir,join(file.parentPath,file.name)).replaceAll('\\','/')
  assert.ok(files.has(path),path)
 }
})

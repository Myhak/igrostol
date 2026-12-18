import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {upgradeCatalog} from '../dist/data/upgrades.js'
import {verify} from '../dist/engine/backup.js'
import {pruneUnusedPhotos} from '../dist/storage/index.js'
import {adventurer,bookKey,bookStats,chapterMap,collective,darkness,evaluateBook,makeEntry,
 newBook,restoreEntry,setPoints,storySigns,threshold} from '../dist/engine/legend.js'

const load=name=>JSON.parse(readFileSync(new URL('../dist/data/'+name+'.json',import.meta.url)))
const game=load('call-to-adventure')
function sample(){
 const d=newBook('2026-12-18')
 Object.assign(d.players[0],{name:'Ксюша',origin:'Охотник',shade:1,triumph:17,tragedy:2,
  destinyPoints:4,xp:2,heroCards:2,antiCards:1,signs:{Природа:4}})
 d.players[1].name='Павел'
 return d
}
test('Дорога приключений · пример из правил, шкала Тьмы и равные результаты',()=>{
 const d=sample()
 assert.equal(evaluateBook(d)[0].total,40)
 assert.deepEqual([0,1,2,3,4,5].map(setPoints),[0,0,2,4,8,8])
 assert.deepEqual(darkness.map((_,j)=>{d.players[1].shade=j;return evaluateBook(d)[1].total}),[8,4,2,2,4,0,-4])
 d.players[1].triumph=44
 assert.deepEqual(evaluateBook(d).map(p=>[p.rank,p.win]),[[1,true],[1,true]])
})
test('Кооператив и соло · порог опыта важнее победы в бою',()=>{
 for(let n=1;n<=4;n++){
  const d=sample()
  d.mode=n===1?'solo':'coop'
  d.players=Array.from({length:n},(_,j)=>adventurer(j))
  assert.equal(collective(d),false)
  d.defeated=true
  assert.equal(threshold(d),[5,7,9,11][n-1])
  d.enemyXP=threshold(d)-1
  assert.ok(evaluateBook(d).every(p=>p.win))
  d.enemyXP++
  assert.ok(evaluateBook(d).every(p=>!p.win))
 }
})
test('Имя ветра, Вражда и личная награда финального злодея',()=>{
 const d=sample(),p=d.players[0]
 d.wind=true;p.names=['Огонь','Железо']
 assert.ok(storySigns(d).includes('Музыка'))
 assert.equal(evaluateBook(d)[0].total,38)
 d.mixed=true
 assert.equal(evaluateBook(d)[0].total,46)
 Object.assign(d,{wind:false,box:'storm',mode:'coop',enemyXP:0})
 p.signs['Знак Сияющих']=1
 p.passed=true
 assert.equal(collective(d),false)
 d.players[1].passed=true
 assert.equal(collective(d),true)
 assert.equal(evaluateBook(d)[0].total,43)
 d.box='origins';d.players[1].passed=false
 for(const player of d.players)player.bonus=5
 assert.deepEqual(evaluateBook(d).map(row=>[row.win,row.points[9]]),[[true,5],[true,0]])
 d.enemyXP=1
 assert.equal(collective(d),false)
})
test('Истоки · карта семи глав и статистика пересчитываются по журналу',()=>{
 const d=sample()
 Object.assign(d,{campaign:true,mode:'coop',box:'origins',chapter:3,opened:true,enemyXP:1})
 const first=makeEntry(d,game,'one')
 Object.assign(d,{complete:true,opened:false,enemyXP:0})
 d.players[0].name=' ксюша '
 const second=makeEntry(d,game,'two')
 const map=chapterMap([first,second])
 assert.equal(map.length,7)
 assert.deepEqual(map[2],{count:2,chapter:3,opened:true,complete:true})
 assert.equal(chapterMap([first])[2].complete,false)
 assert.equal(bookStats([first,second]).people[0].wins,1)
 assert.equal(bookStats([first,second]).people.length,2)
})
test('Каталог 21 → 22 · летопись, снимки и черновик переживают резервное копирование',()=>{
 const games=load('index').map(load),old=games.filter(g=>g.id!==game.id)
 const db={version:3,games:structuredClone(old),drafts:{},sessions:{},trackers:{},profiles:[],matches:[],photos:{}}
 assert.equal(upgradeCatalog(db,games),true)
 assert.deepEqual(db.games.slice(0,21),old)
 assert.equal(upgradeCatalog(db,games),false)
 const d=sample()
 d.stage='end';d.players[0].board='final';d.players[0].acts[1]={photo:'act',events:'По пути в замок'}
 db.matches.push(makeEntry(d,game,'saved'))
 const copy=restoreEntry(db.matches[0])
 copy.players[0].board='new'
 db.drafts[bookKey]=copy
 for(const key of ['final','act','new','unused'])db.photos[key]='data:image/jpeg;base64,AA=='
 pruneUnusedPhotos(db)
 assert.deepEqual(Object.keys(db.photos),['final','act','new'])
 const backup=JSON.parse(JSON.stringify(db))
 assert.deepEqual(verify(backup),[])
 assert.equal(backup.matches[0].players[0].board,'final')
 assert.equal(evaluateBook(backup.drafts[bookKey])[0].total,40)
 delete backup.drafts[bookKey]
 pruneUnusedPhotos(backup)
 assert.deepEqual(Object.keys(backup.photos),['final','act'])
 db.drafts[bookKey].seat=6
 assert.throws(()=>verify(db),/летописи/)
})

import {act,current} from './decks.js'
import {playerKey} from './records.js'

export const dungeonStatuses={active:'В процессе',passed:'Пройден',failed:'Провален'}
export const dungeonModes={solo:'Соло',coop:'Кооператив',overlord:'С Владыкой'}
export const dungeonCampaignKey=id=>id+'-campaign'
export const dungeonBooks=game=>game.expansions.filter(book=>book.questCount)

export function dungeonDraft(game,saved,date){
 const books=dungeonBooks(game)
 const book=books.find(book=>book.id===saved?.book)||books[0]
 const number=Number(saved?.number)
 const party=(saved?.players||[]).filter(hero=>game.roster.some(row=>row.id===hero.id)).slice(0,4).map(hero=>({...hero}))
 return {
  extras:[],players:party.length?party:game.roster.slice(0,1).map(hero=>({id:hero.id,name:''})),
  heroes:{...saved?.heroes},book:book?.id,
  number:Number.isInteger(number)&&number>0&&number<=book?.questCount?number:1,
  questDate:saved?.questDate||date,title:saved?.title||'',note:saved?.note||'',
  result:Object.hasOwn(dungeonStatuses,saved?.result)?saved.result:'active',
  mode:Object.hasOwn(dungeonModes,saved?.mode)?saved.mode:'solo',solo:saved?.solo||'',overlord:saved?.overlord||''
 }
}

export const attemptsFor=(matches,game,book,number)=>matches.filter(match=>match.game===game&&match.dungeonQuest?.book===book&&
 (number===undefined||match.dungeonQuest.number===number))
export const activeAttempt=attempts=>attempts.find(match=>match.dungeonQuest.status==='active')
export const questStatus=attempts=>activeAttempt(attempts)?'active':
 attempts.some(match=>match.dungeonQuest.status==='passed')?'passed':attempts.length?'failed':''
export const completedQuests=attempts=>new Set(attempts.filter(match=>match.dungeonQuest.status==='passed').map(match=>match.dungeonQuest.number)).size
export const scenarioName=(number,title)=>'Сценарий '+number+(title?' · '+title:'')

export function dungeonAttempt(game,draft,status,id){
 const book=dungeonBooks(game).find(book=>book.id===draft.book)
 if(!book||!Number.isInteger(draft.number)||draft.number<1||draft.number>book.questCount||!Object.hasOwn(dungeonStatuses,status))
  throw Error('Выберите книгу, сценарий и результат')
 if(!Object.hasOwn(dungeonModes,draft.mode))throw Error('Выберите режим игры')
 if(!/^\d{4}-\d{2}-\d{2}$/.test(draft.questDate))throw Error('Укажите дату попытки')
 const seats=new Set()
 const players=draft.players.map(seat=>{
  const hero=game.roster.find(row=>row.id===seat.id)
  if(!hero||seats.has(hero.id))throw Error('Укажите разных героев')
  seats.add(hero.id)
  const name=(draft.mode==='solo'?draft.solo:seat.name).trim()
  if(!name)throw Error('Укажите имя игрока для каждого героя')
  const {xp=0,gold=0,equipment='',talents=''}=draft.heroes[hero.id]||{}
  if([xp,gold].some(value=>!Number.isSafeInteger(value)||value<0))throw Error('Опыт и золото должны быть целыми числами от нуля')
  return {name,actor:hero.name,source:hero.source,xp,gold,equipment,talents,win:status==='passed'}
 })
 if(!players.length||players.length>4)throw Error('Добавьте от одного до четырёх героев')
 const names=new Set(players.map(player=>playerKey(player.name)))
 const overlord=draft.mode==='overlord'?draft.overlord.trim():''
 if(draft.mode==='coop'&&names.size<2)throw Error('Для кооператива укажите хотя бы двух игроков')
 if(draft.mode==='overlord'&&(!overlord||names.has(playerKey(overlord))))
  throw Error('Укажите имя Владыки, которое отличается от имён игроков за героев')
 const title=draft.title.trim()
 return {
  id,game:game.id,title:game.name,date:draft.questDate,boxes:[book.name],players,note:draft.note.trim(),
  mission:scenarioName(draft.number,title),
  dungeonQuest:{book:book.id,number:draft.number,title,mode:draft.mode,overlord,status}
 }
}

export function explorationSearch(session,count){
 return {...act(session,{type:'draw'}),explorationRemaining:count-1,explorationShort:false}
}

export function resolveExploration(session,keep){
 const next=act(session,{type:keep?'exile':'discard'})
 if(!session.explorationRemaining)return next
 const deck=current(next)
 if(!deck.pile.length&&!deck.discard.length)return {...next,explorationRemaining:0,explorationShort:true}
 return {...act(next,{type:'draw'}),explorationRemaining:0}
}

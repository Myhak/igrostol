import {cardFor,createSession,current,restoreExiled} from '../engine/decks.js'
import {activeAttempt,attemptsFor,completedQuests,dungeonAttempt,dungeonBooks,dungeonCampaignKey,dungeonDraft,dungeonModes,
 dungeonStatuses,explorationSearch,questStatus,resolveExploration,scenarioName} from '../engine/dungeon-campaign.js'
import {mark} from './design.js'
import {animateEntrance,isPointerActivation} from './motion.js'
import {$,btn,change,confirmAction,ctx,draft,e,field,fmt,go,guard,ib,modal,namesList,on,opt,photo,remember,
 renderKeepingFocus,select,submit,today,uid} from './common.js'

const campaignKey=()=>dungeonCampaignKey(ctx.id)
const state=g=>dungeonDraft(g,ctx.db.drafts[dungeonCampaignKey(g.id)],today())
const attempts=(g,book,number)=>attemptsFor(ctx.db.matches,g.id,book,number)
const explorationLink=g=>btn('go','Исследование','chest','','decks/'+g.id)
const campaignLink=g=>btn('go','К кампании','book','','game/'+g.id)

export function dungeonActiveQuests(g){
 const lengths=new Map(dungeonBooks(g).map(book=>[book.id,book.questCount]))
 return ctx.db.matches.filter(({game,dungeonQuest:q})=>game===g.id&&q?.status==='active'&&
  Number.isInteger(q.number)&&q.number>=1&&q.number<=lengths.get(q.book))
}

function heroSheet(hero,seat,progress,mode,removable){
 const tag=hero.id, name=hero.name
 return `<section class="dungeon-hero" aria-labelledby="dungeon-hero-${e(tag)}">
  <header><h4 id="dungeon-hero-${e(tag)}">${e(name)}</h4>${removable?ib('dungeonRemoveHero','minus','Убрать из отряда: '+name,tag):''}</header>
  ${mode==='solo'?'':field('Игрок','player-'+tag,seat.name,'text','required list="names"')}
  <div class="dungeon-pair">
   ${field('Опыт','xp-'+tag,progress.xp??0,'number','min="0" required')}
   ${field('Золото','gold-'+tag,progress.gold??0,'number','min="0" required')}
  </div>
  ${field('Снаряжение','equipment-'+tag,progress.equipment)}
  ${field('Таланты','talents-'+tag,progress.talents)}
 </section>`
}

function bookPanel(g,d,books,book){
 const rows=attempts(g,book.id),completed=completedQuests(rows)
 const scenarios=Array.from({length:book.questCount},(_,index)=>{
  const number=index+1,history=rows.filter(match=>match.dungeonQuest.number===number)
  const status=questStatus(history)
  const label=scenarioName(number,history[0]?.dungeonQuest.title)
  return `<li>${btn('dungeonScenario',String(number),'','dungeon-scenario',number,
   `aria-label="${e(label+' · '+(dungeonStatuses[status]||'Нет попыток'))}" aria-pressed="${number===d.number}" data-quest-state="${e(status)}"`)}</li>`
 }).join('')
 return `<aside class="dungeon-book">
  <h2>Книги квестов</h2>
  <div class="dungeon-arch" aria-hidden="true"></div>
  ${select('Кампания','book',books.map(row=>opt(row.id,row.name,row.id===d.book)).join(''),'id="dungeon-book"')}
  <div class="dungeon-progress"><span>Пройдено сценариев</span><strong>${completed} / ${book.questCount}</strong></div>
  <progress aria-label="Пройдено сценариев" value="${completed}" max="${book.questCount}"></progress>
  <ol class="dungeon-scenarios" aria-label="Сценарии книги">${scenarios}</ol>
  <div class="dungeon-key">${Object.entries(dungeonStatuses).map(([id,label])=>`<span data-quest-state="${id}">${e(label)}</span>`).join('')}</div>
 </aside>`
}

function scenarioHistory(rows){
 if(!rows.length)return ''
 return `<section class="dungeon-history"><h2>Попытки сценария</h2><ul>${rows.map(m=>`<li>${btn('matchDetail',fmt(m.date)+' · '+dungeonStatuses[m.dungeonQuest.status],'book','',m.id)}</li>`).join('')}</ul></section>`
}

export function editDungeonAttempt(record){
 modal('Редактировать попытку',field('Дата попытки','date',record.date,'date','required')+
  `<label>Заметка о попытке<textarea name="note" rows="4">${e(record.note)}</textarea></label>`+submit('Сохранить'),data=>change(db=>{
   const match=db.matches.find(row=>row.id===record.id),quest=match.dungeonQuest
   match.date=data.get('date')
   match.note=data.get('note').trim()
   const currentDraft=db.drafts[dungeonCampaignKey(match.game)]
   if(quest.status==='active'&&currentDraft?.book===quest.book&&currentDraft.number===quest.number){
    currentDraft.questDate=match.date
    currentDraft.note=match.note
   }
  },null,'Попытка обновлена'),{guardEdits:true,returnTo:true})
}

export function dungeonCampaign(g){
 const d=state(g),books=dungeonBooks(g),book=books.find(book=>book.id===d.book)
 if(!book||!d.players.length)return '<p>Добавьте книги квестов и героев в настройках игры.</p>'
 const rows=attempts(g,d.book,d.number),active=activeAttempt(rows),status=questStatus(rows)
 const seats=d.players.map(seat=>heroSheet(g.roster.find(hero=>hero.id===seat.id),seat,d.heroes[seat.id]||{},d.mode,d.players.length>1)).join('')
 return `<section class="dungeon-campaign">
  <header class="dungeon-title">
   <div><h1>Хроника подземелий</h1><p>Легенды подземелий: Начало</p></div>
   ${mark(g,'dungeon-emblem')}
   <div class="dungeon-links">${btn('go','Все попытки','history','','journal/'+g.id)}${explorationLink(g)}</div>
  </header>
  <div class="dungeon-layout">
   ${bookPanel(g,d,books,book)}
   <form id="dungeon-campaign" class="dungeon-sheet">
    ${namesList()}
    <div class="dungeon-quest-heading">
    <div><p>${e(book.name)}${book.originalName?' · '+e(book.originalName):''}</p><h2>Сценарий ${d.number}</h2></div>
     <span class="dungeon-status" data-quest-state="${e(status)}">${e(dungeonStatuses[status]||'Нет попыток')}</span>
    </div>
    <div class="dungeon-pair">${field('Название сценария, если нужно','title',d.title)}
     ${field('Дата попытки','questDate',d.questDate,'date','required')}</div>
    <div class="dungeon-pair">${select('Режим игры','mode',Object.entries(dungeonModes).map(([id,label])=>opt(id,label,id===d.mode)).join(''))}
     ${d.mode==='solo'?field('Имя игрока','solo',d.solo,'text','required list="names"'):
      d.mode==='overlord'?field('Имя Владыки','overlord',d.overlord,'text','required list="names"'):''}</div>
    <div class="dungeon-party-heading"><h3>Отряд</h3>${btn('dungeonAddHero','Добавить героя','plus','', '',d.players.length===4?'disabled':'')}</div>
    ${d.mode!=='solo'?'<p class="dungeon-party-note">Если игрок ведёт нескольких героев, укажите его имя в каждой карточке.</p>':''}
    <div class="dungeon-party">${seats}</div>
    <label>Заметка о попытке<textarea name="note" rows="2">${e(d.note)}</textarea></label>
    <div class="dungeon-pair dungeon-submit">
     ${select('Результат попытки','result',Object.entries(dungeonStatuses).map(([id,label])=>opt(id,label,id===d.result)).join(''))}
     ${submit(active?'Обновить попытку':'Сохранить попытку')}
    </div>
   </form>
   ${scenarioHistory(rows)}
  </div>
 </section>`
}

function readCampaign(form,g=ctx.game){
 const d=state(g),data=new FormData(form)
 for(const key of ['title','questDate','mode','solo','overlord','note','result'])if(data.has(key))d[key]=data.get(key)
 for(const seat of d.players)if(data.has('player-'+seat.id))seat.name=data.get('player-'+seat.id)
 for(const {id} of d.players)d.heroes[id]={
  xp:Number(data.get('xp-'+id)),gold:Number(data.get('gold-'+id)),
  equipment:data.get('equipment-'+id),talents:data.get('talents-'+id)
 }
 return d
}

function scenarioDraft(g,d,book,number){
 const rows=attempts(g,book,number),active=activeAttempt(rows)
 return {...d,book,number,questDate:active?.date||today(),title:active?.dungeonQuest.title||rows[0]?.dungeonQuest.title||'',
  note:active?.note||'',result:'active'}
}

function selectScenario(book,number){
 const g=ctx.game,d=readCampaign($('#dungeon-campaign'),g)
 if(book===d.book&&number===d.number)return
 draft(campaignKey(),scenarioDraft(g,d,book,number))
 renderKeepingFocus()
 animateEntrance($('.dungeon-quest-heading'),'leaf')
}

document.addEventListener('change',ev=>{
 if(ctx.busy)return
 if(ev.target.id==='dungeon-book')return selectScenario(ev.target.value,1)
 const form=ev.target.closest?.('#dungeon-campaign')
 if(!form)return
 draft(campaignKey(),readCampaign(form))
 if(ev.target.name==='mode')renderKeepingFocus()
})

document.addEventListener('submit',guard(ev=>{
 if(ev.target.id!=='dungeon-campaign')return
 ev.preventDefault()
 if(ctx.busy)return
 const g=ctx.game,d=readCampaign(ev.target,g),status=d.result
 const active=activeAttempt(attempts(g,d.book,d.number))
 const record=dungeonAttempt(g,d,status,active?.id||uid())
 const fromPointer=isPointerActivation()
 return change(db=>{
  db.matches=[record,...db.matches.filter(match=>match.id!==record.id)]
  remember(db,[...record.players,...(record.dungeonQuest.overlord?[{name:record.dungeonQuest.overlord}]:[])])
  db.drafts[dungeonCampaignKey(g.id)]={...d,result:'active',note:status==='active'?d.note:'',questDate:status==='active'?d.questDate:today()}
 },null,'Попытка сохранена').then(()=>{
  if(status==='passed'&&ctx.game?.id===g.id){
   animateEntrance($('.dungeon-status[data-quest-state="passed"]'),'imprint',fromPointer)
   animateEntrance($('.dungeon-scenario[aria-pressed=true]'),'gilt',fromPointer)
  }
 })
}))

export function dungeonExploration(g){
 const s=ctx.db.sessions[g.id],deck=s&&current(s),card=deck&&cardFor(s,deck.open)
 const cards=g.cards.filter(card=>card.deck==='exploration'&&!card.sample&&card.count>0)
 const management=btn('openGameCards','Настроить карты','settings','',g.id)
 const open=card?`<article class="dungeon-reveal" aria-live="polite">
  <h2>${e(card.name)}</h2>
  ${card.effectText?`<p>${e(card.effectText)}</p>`:''}
  ${card.choices?.length?`<ul>${card.choices.map(row=>`<li><strong>${e(row.title)}</strong> · ${e(row.text)}</li>`).join('')}</ul>`:''}
  ${photo(card.photo)?`<img class="scan" src="${e(photo(card.photo))}" alt="${e(card.name)}">`:''}
  ${s.explorationRemaining?'<p>После этой карты откроется вторая карта сундука.</p>':''}
  <div class="inline">${btn('dungeonResolve','Сбросить карту','layers','primary','discard')}${btn('dungeonResolve','Оставить у героя','star','','keep')}</div>
 </article>`:''
 const ready=deck&&deck.pile.length+deck.discard.length>0
 return `<section class="dungeon-campaign dungeon-exploration">
  <header class="dungeon-title"><div><h1>Исследование</h1><p>Легенды подземелий: Начало</p></div>
   ${mark(g,'dungeon-emblem')}<div class="dungeon-links">${campaignLink(g)}</div></header>
  <section class="dungeon-sheet">
   ${deck?`<div class="dungeon-quest-heading"><h2>Колода исследования</h2>
    <p>В колоде <strong>${deck.pile.length}</strong> · В сбросе <strong>${deck.discard.length}</strong></p></div>
    ${open||`<p>${s.explorationShort?'Вторая карта сундука недоступна. Все карты остались у героев.':'Выберите действие, указанное в сценарии.'}</p>
    <div class="inline">${btn('dungeonSearch','Обыск · 1 карта','search','primary','1',ready?'':'disabled')}${btn('dungeonSearch','Сундук · 2 карты','chest','','2',ready?'':'disabled')}</div>`}
    ${deck.exiled?.length?`<details class="dungeon-kept"><summary>У героев · ${deck.exiled.length}</summary><ul>${deck.exiled.map(key=>
     `<li><span>${e(cardFor(s,key).name)}</span>${btn('dungeonReturnCard','Вернуть в сброс','layers','',key)}</li>`).join('')}</ul></details>`:''}
    <div class="inline dungeon-deck-tools">${management}${btn('dungeonStopExploring','Отключить колоду','close')}</div>`:
    `<h2>Колода исследования</h2><p>Можно пользоваться физической колодой. Для цифрового обыска добавьте свои карты и подключите колоду.</p>
     <div class="inline">${cards.length?btn('dungeonStartExploring','Подключить колоду','chest','primary'):''}${management}</div>`}
  </section></section>`
}

function changeExploration(update,message=''){
 const fromPointer=isPointerActivation()
 const id=ctx.id,route=location.hash
 let next
 return change(db=>{next=db.sessions[id]=update(db.sessions[id])},null,message).then(()=>{
  const drewCard=next?.history.at(-1)?.events.some(event=>event.kind==='draw')
  if(drewCard&&location.hash===route&&ctx.db.sessions[id]===next)animateEntrance($('.dungeon-reveal'),'card',fromPointer)
 })
}

on({
 resumeDungeonQuest:id=>{
  const record=ctx.db.matches.find(match=>match.id===id)
  const g=ctx.games.find(game=>game.id===record?.game&&game.resultMode==='dungeon-campaign')
  if(!g||!dungeonActiveQuests(g).includes(record))return
  const {book,number}=record.dungeonQuest,key=dungeonCampaignKey(g.id),d=state(g)
  if(!ctx.db.drafts[key]||book!==d.book||number!==d.number)draft(key,scenarioDraft(g,d,book,number))
  go('game/'+g.id)
 },
 dungeonScenario:number=>selectScenario(state(ctx.game).book,Number(number)),
 dungeonAddHero:()=>{
  const g=ctx.game,d=readCampaign($('#dungeon-campaign'),g)
  if(d.players.length>=4)return
  const heroes=g.roster.filter(hero=>!d.players.some(seat=>seat.id===hero.id))
  modal('Добавить героя',select('Герой','hero',heroes.map(hero=>opt(hero.id,hero.name)).join(''))+submit('Добавить в отряд'),data=>{
   d.players.push({id:data.get('hero'),name:''})
   return change(db=>{db.drafts[dungeonCampaignKey(g.id)]=d})
  })
 },
 dungeonRemoveHero:id=>{
  const d=readCampaign($('#dungeon-campaign'))
  if(d.players.length<2)return
  d.players=d.players.filter(hero=>hero.id!==id)
  draft(campaignKey(),d)
  renderKeepingFocus(['dungeonAddHero'])
 },
 dungeonStartExploring:()=>{
  const g=ctx.game
  return changeExploration(()=>createSession({...g,cards:g.cards.filter(card=>!card.sample)},{
   active:['exploration'],expansions:g.expansions.filter(box=>box.id!=='base').map(box=>box.id)
  }))
 },
 dungeonSearch:count=>changeExploration(s=>explorationSearch(s,Number(count))),
 dungeonResolve:how=>changeExploration(s=>resolveExploration(s,how==='keep')),
 dungeonReturnCard:key=>changeExploration(s=>restoreExiled(s,'exploration',Number(key),'discard'),'Карта возвращена в сброс'),
 dungeonStopExploring:()=>confirmAction('Отключить цифровую колоду?','Порядок карт, сброс и открытая карта будут сброшены.',
  'Отключить',()=>change(db=>{delete db.sessions[ctx.id]}))
})

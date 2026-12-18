import {btn,check,change,confirmAction,ctx,draft,e,fmt,guard,i,modal,on,opt,photo,plainField,numberStepper,
 remember,renderKeepingFocus,requireNames,select,today,uid} from './common.js'
import {animateEntrance} from './motion.js'
import {compress} from './photo.js'
import {legendGuide} from './legend-guide.js'
import {heroImage} from './legend-image.js'
import {pruneUnusedPhotos} from '../storage/index.js'
import {adventurer,bookKey,bookStats,chapterMap,collective,darkness,editions,evaluateBook,legendId,
 makeEntry,modes,newBook,restoreEntry,setPoints,signCount,storySigns,threshold} from '../engine/legend.js'

const book=()=>ctx.db.drafts[bookKey]||newBook(today())
const records=()=>ctx.db.matches.filter(m=>m.game===legendId&&m.legend)
const crest=p=>`<img class="lg-crest" src="./assets/legend/${p.crest}.svg" alt="">`
const field=(label,key,value,extra='')=>plainField(label,key,value,'text','maxlength="100" '+extra)
const notes=(label,key,value)=>`<label>${label}<textarea name="${key}" rows="3" maxlength="1600">${e(value)}</textarea></label>`
const flag=(label,key,value)=>check(label,key,'yes',value)
const options=(items,current)=>Object.entries(items).map(([v,label])=>opt(v,label,v===current)).join('')
const count=(label,key,value)=>`<div class="number-field"><label for="lg-${key}">${label}</label>${numberStepper(label,key,value??0,'min="0" max="999" step="1" inputmode="numeric"','lg-'+key)}</div>`
const acts=['I','II','III']
const awards=p=>p.rank===1&&p.win?'Наибольший вклад':p.rank+' место'
const chapterTitle=d=>d.campaign?' · Глава '+d.chapter:''
const subtitle=d=>e(editions[d.box]+(d.wind?' · Имя ветра':'')+' · '+modes[d.mode]+chapterTitle(d))
const goBack=d=>btn('lgCancel',d.editId?'Отменить правки':'Сбросить черновик','trash','lg-quiet')
function campaign(d){
 const map=chapterMap(records())
 return `<section class="lg-map"><h3>Путь кампании</h3><div>${map.map(row=>
  btn('lgChapter',row.chapter,'','',row.chapter,`aria-label="Глава ${row.chapter}, попыток ${row.count}" aria-pressed="${d.chapter===row.chapter}" data-done="${row.complete}"`)).join('')}</div>
  ${map.filter(row=>row.chapter===d.chapter).map(r=>`<p>Глава ${r.chapter} · Попыток ${r.count}${r.complete?' · Пройдена':''}${r.opened?' · Конверт открыт':''}</p>`).join('')}
  ${flag('Конверт открыт в этой партии','opened',d.opened)}</section>`
}
function setup(d,g){
 return `<div class="lg-cover">
  <div class="lg-scene"><div class="lg-motes"></div><div><span>Летопись героя</span><h1>Дорога приключений</h1></div></div>
  <div class="lg-leather">
   <div class="lg-fields">
    ${select('Коробка','box',options(editions,d.box))}
    ${plainField('Дата партии','date',d.date,'date','required')}
    ${select('Режим','mode',options(modes,d.mode))}
    ${d.mode==='solo'?'<p class="lg-solo">Один герой</p>':select('Игроки','size',[2,3,4].map(n=>opt(n,n,n===d.players.length)).join(''))}
   </div>
   ${d.box==='base'?flag('Дополнение «Имя ветра»','wind',d.wind)+(d.wind?flag('Используем и Музыку, и Природу','mixed',d.mixed):''):''}
   ${d.box==='origins'&&d.mode!=='versus'?flag('Играем кампанию','campaign',d.campaign)+(d.campaign?campaign(d):''):''}
   <h2>Герои летописи</h2>
   <div class="lg-fields">${d.players.map((p,j)=>`<div class="lg-person">${crest(p)}${field('Игрок '+(j+1),'name'+j,p.name,'required autocomplete="off" placeholder="Имя"')}</div>`).join('')}</div>
   <div class="lg-actions">${btn('lgStage',d.started?'Продолжить приключение':'Начать приключение','book','primary','play')+btn('lgStage',d.started?'Перейти к эпилогу':g.visual.copy.save,'edit','','end')}</div>${d.started?goBack(d):''}
  </div></div>`
}
function suggestion(label,key,p,d){
 const seed=d.box==='base'?{origin:['Охотник'],goal:['Связанный честью'],destiny:['Дитя природы']}:{}
 const choices=new Set([...(seed[key]||[]),...records().filter(m=>m.legend.box===d.box).flatMap(m=>m.players.map(row=>row[key])).filter(Boolean)])
 return field(label,key,p[key],`list="lg-${key}" autocomplete="off"`)+`<datalist id="lg-${key}">${[...choices].map(s=>opt(s,'')).join('')}</datalist>`
}
function picture(id,title){
 return photo(id)?`<button type="button" class="lg-thumb" data-do="lgPhoto" data-k="${e(id)}"><img alt="${title}" src="${e(photo(id))}"></button>`:''
}
function attachment(id,slot,title){
 return `<div class="lg-attach">${picture(id,title)}
  <label>${i('camera',20)}${id?'Заменить':title}<input type="file" accept="image/*" name="${slot}"></label>
  ${id?btn('lgRemove','Убрать снимок','trash','',slot):''}</div>`
}
function story(d,p){
 const titles=new Set(records().filter(m=>m.legend.box===d.box).flatMap(m=>m.players.flatMap(row=>
  row.acts.flatMap(a=>String(a.cards||'').split(',').map(s=>s.trim()).filter(Boolean)))))
 const act=p.acts[p.act],origins=d.box==='origins'
 return `<section class="lg-page lg-story">
  <div class="lg-person">${btn('lgCrest','','','lg-herald','','aria-label="Сменить герб"').replace('</button>',crest(p)+'</button>')}
   <h2>${e(p.name)}</h2></div>
  <div class="lg-fields">
   ${suggestion('Имя героя','hero',p,d)}
   ${origins?suggestion('Наследие','heritage',p,d):''}
   ${suggestion('Происхождение','origin',p,d)}
   ${suggestion(origins?'Класс':'Стремление','goal',p,d)}
   ${d.stage==='end'||p.revealed?suggestion('Судьба','destiny',p,d):btn('lgReveal','Открыть судьбу','star')}
  </div>
  ${p.revealed&&d.stage!=='end'?btn('lgReveal','Скрыть судьбу'):''}
  ${d.stage==='end'?notes('Эпилог героя','epilogue',p.epilogue)+attachment(p.board,'board','Фото планшета'):`
   <div class="lg-fields">${field('Союзники','allies',p.allies)+field('Противники','foes',p.foes)}</div>
   <div class="lg-tabs">${acts.map((n,j)=>btn('lgAct','Акт '+n,'','',j,`aria-pressed="${p.act===j}"`)).join('')}</div>
   <div class="lg-act" id="act-${p.act}">
    ${field('Карты истории','cards',act.cards,'list="lg-cards" placeholder="Названия через запятую"')+notes('События и заметки','events',act.events)}<datalist id="lg-cards">${[...titles].map(s=>opt(s,'')).join('')}</datalist>
    ${attachment(act.photo,'actPhoto','Фото акта '+acts[p.act])}
   </div>`}
 </section>`
}

const marks={
 'Вера':'M16 2L19 12L29 16L19 19L16 30L13 19L3 16L13 12Z M6 6L9 9M23 23L26 26M6 26L9 23M23 9L26 6',
 'Справедливость':'M16 4V27M8 28H24M3 9Q16 3 29 9M7 8L2 19H12L7 8M25 8L20 19H30L25 8M2 19Q7 26 12 19M20 19Q25 26 30 19',
 'Магия':'M16 2L29 15L16 30L3 15ZM8 15L16 8L24 15L16 23Z M16 12V18',
 'Благородство':'M4 10L10 15L16 4L22 15L28 10L25 23H7ZM8 27H24M16 15V19',
 'Злодейство':'M6 3Q4 14 12 12Q16 8 20 12Q28 14 26 3Q33 18 24 20L20 28H12L8 20Q0 18 6 3ZM10 17L14 20M22 17L18 20M16 24V28',
 'Музыка':'M11 23V8L26 4V20M11 12L26 8M11 23a4 3 0 1 1-8 0a4 3 0 1 1 8 0M26 20a4 3 0 1 1-8 0a4 3 0 1 1 8 0',
 'Знак Сияющих':'M16 1L21 11L31 16L21 21L16 31L11 21L1 16L11 11ZM5 5L27 27M27 5L5 27',
 'Природа':'M4 28L22 10M9 23Q0 7 28 4Q27 31 9 23ZM14 18L15 12M14 18L22 17'
}
function signRow(d,p,name){
 const value=p.signs[name]||0,effective=signCount(d,p,name),points=setPoints(effective)
 return `<div class="lg-sign" data-lit="${points>0}">
  <svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true"><path d="${marks[name]}"/></svg>
  <span>${name}<small>${effective>value?'Бонусный знак · ':''}+${points} очк.</small></span>
  ${btn('lgMinus','−','','',name,`aria-label="Уменьшить · ${name}" ${value===0?'disabled':''}`)}
  <strong>${e(effective)}</strong>${btn('lgPlus','+','','',name,`aria-label="Увеличить · ${name}"`)}
 </div>`
}
function scorePage(d,p){
 const path=p.shade<2?'light':p.shade>=4?'dark':'middle'
 return `<section tabindex="-1" class="lg-page lg-score" data-path="${path}">
  <div class="lg-result"><h2>Очки судьбы</h2><strong id="lg-total" aria-live="polite">${p.total}</strong></div>
  <div class="lg-tally">
   <div class="lg-track"><b>Тьма</b>${darkness.map((n,j)=>btn('lgShade',n>0?'+'+n:n,'','',j,
   `aria-pressed="${p.shade===j}" aria-label="Ступень ${j+1}, очки ${n}"`)).join('')}</div>
   <div><h3>Значки истории</h3>${storySigns(d).map(s=>signRow(d,p,s)).join('')}</div>
  </div>
  <small>${p.shade<2?'Только карты героя':p.shade<4?'Карты героя и антигероя':'Только карты антигероя'}${p.shade===6?' · Без покупки рун Тьмы':''}</small>
  <div class="lg-numbers">
   ${[['Триумф','triumph'],['Трагедия','tragedy'],['Условия судьбы','destinyPoints'],
     [d.box==='origins'?'Опыт вне класса':'Остаток опыта','xp'],['Карты героя','heroCards'],['Карты антигероя','antiCards']].map(([label,key])=>count(label,key,p[key])).join('')}
  </div>
  ${d.wind?'<h3>Изученные имена</h3><div class="inline">'+['Ветер','Железо','Огонь'].map(word=>flag(word,'word'+word,p.names.includes(word))).join('')+'</div>':''}
  ${d.mode!=='versus'&&d.box!=='base'?d.duel?flag('На стороне Вражды','traitor',p.traitor):
    flag('Финальное испытание пройдено','passed',p.passed)+(d.box==='origins'&&p.passed?count('Очки за злодея','bonus',p.bonus)+'<small>Добавьте полученные значки к наборам выше.</small>':''):''}
 </section>`
}
function foe(d){
 if(d.mode==='versus')return ''
 const base=d.box==='base',storm=d.box==='storm'
 return `<section class="lg-foe">
  ${field(storm?'Замысел Вражды':'Злодей','villain',d.villain)}
  ${d.duel?'':count(base?'Опыт злодея · предел '+threshold(d):'Осталось опыта из '+5*d.players.length,'enemyXP',d.enemyXP)}
  ${base||d.duel?flag(storm?'Сияющие победили':'Злодей повержен','defeated',d.defeated):''}
  ${storm?flag('Поединок защитников','duel',d.duel):''}
  ${d.campaign?flag('Глава пройдена по условиям карты','complete',d.complete):''}
  <strong id="lg-outcome">${outcome(d)}</strong>
 </section>`
}
function outcome(d){
 if(d.mode==='versus')return ''
 if(d.duel)return d.defeated?'Победа Сияющих':'Победа Вражды'
 if(!collective(d))return d.stage==='play'?'Победа пока не достигнута':'Поражение'
 return d.box==='storm'?'Победа · каждому +9 и знак Сияющих':'Победа'
}
function breakdown(labels,p){
 return `<dl class="lg-breakdown">${labels.map((s,j)=>j>7&&!p.points[j]?'':`<div><dt>${e(s)}</dt><dd>${e(p.points[j])}</dd></div>`).join('')}</dl>`
}
function results(d,players,labels){
 return players.map((p,j)=>`<article>
  <div class="lg-person">${crest(p)}<div><h3>${e(p.name)} · ${p.total}</h3>
   ${e(p.hero)} ${p.win?'✦ Победа':''} ${d.mode==='coop'?awards(p):d.mode==='versus'?p.rank+' место':''}</div></div>
  ${breakdown(labels,p)}
  ${btn('lgExport','Карточка PNG','star','',j)+btn('lgShare','Поделиться','','',j)}
 </article>`).join('')
}
export function legendTable(g){
 const d=book(),players=evaluateBook(d),p=players[d.seat],end=d.stage==='end'
 return `<section id="lg-${d.stage}" class="lg-book" tabindex="-1">
 ${d.stage==='setup'?setup(d,g):`
  <header class="lg-head"><div><h1>${end?'Эпилог':'Летопись героя'}</h1><p>${subtitle(d)} · ${e(fmt(d.date))}</p></div>
   ${btn('lgStage','Параметры партии','settings','','setup')+btn('lgJump','К очкам','trophy','lg-jump')}</header>
  ${foe(d)}
  <div class="lg-tabs lg-ribbons">${players.map((row,j)=>btn('lgSeat',row.name,'','',j,`aria-pressed="${j===d.seat}"`)).join('')}</div>
  <div class="lg-spread" id="lg-seat-${d.seat}">${story(d,p)+scorePage(d,p)}</div>
  ${end?`<h2 class="lg-award">Итоги приключения</h2><div class="lg-awards">${results(d,players,g.scores)}</div>`:''}
  <div class="lg-actions">${end?btn('lgStage','Вернуться к истории','back','','play')+btn('lgSave','Сохранить в журнал','book','primary'):
    btn('lgStage','Завершить приключение','trophy','primary','end')}
    ${goBack(d)}</div>`}</section>`
}

function redraw(d){
 draft(bookKey,d)
 renderKeepingFocus()
}
function resize(d,n){
 d.players=Array.from({length:n},(_,j)=>d.players[j]||adventurer(j))
 d.seat=Math.min(d.seat,n-1)
 if(n===1)d.mode='solo'
 if(d.box!=='base'&&!d.started)d.enemyXP=n*5
}
const shared=['size','date','mode','box','wind','mixed','campaign','opened','complete','villain','defeated','enemyXP','duel']
function update(d,key,value){
 const p=d.players[d.seat]
 if(/^name[0-3]$/.test(key))d.players[Number(key.at(-1))].name=value
 else if(key==='size')resize(d,Number(value))
 else if(key.startsWith('word')){
  const word=key.slice(4)
  p.names=p.names.filter(n=>n!==word)
  if(value)p.names.push(word)
 }else if(['cards','events'].includes(key))p.acts[p.act][key]=value
 else if(shared.includes(key)){
  d[key]=value
  if(key==='mode'&&(value==='solo'||d.players.length===1))resize(d,value==='solo'?1:Math.max(2,d.players.length))
  if(key==='box'){d.enemyXP=value==='base'?0:d.players.length*5;d.defeated=false;d.duel=false}
  if(d.box!=='base')d.wind=false
  if(d.box!=='origins'||d.mode==='versus')d.campaign=false
 }else p[key]=value
}
document.addEventListener('input',guard(ev=>{
 const el=ev.target
 if(!el.closest?.('.lg-book')||!el.name||ctx.busy||el.type==='file')return
 const d=book()
 if(el.type==='number'&&!el.validity.valid){el.reportValidity();return}
 const n=el.name==='size'?Number(el.value):el.name==='mode'&&el.value==='solo'?1:d.players.length
 if(n<d.players.length&&d.players.slice(n).some(p=>p.name)){
  const key=el.name,value=el.value
  el.value=key==='size'?d.players.length:d.mode
  return confirmAction('Убрать участников?','Записи и фотографии исключённых героев будут удалены из черновика.','Убрать',()=>
   change(db=>{update(db.drafts[bookKey],key,value);pruneUnusedPhotos(db)}))
 }
 update(d,el.name,el.type==='checkbox'?el.checked:el.value)
 if(el.type==='number'||el.type==='checkbox'||el.tagName==='SELECT')redraw(d)
 else draft(bookKey,d)
}))

function setPhoto(d,slot,key){
 const p=d.players[d.seat]
 if(slot==='board')p.board=key
 else p.acts[p.act].photo=key
}
document.addEventListener('change',guard(async ev=>{
 const el=ev.target
 if(!el.closest?.('.lg-attach')||!el.files?.length||ctx.busy)return
 const ref=book(),slot=el.name,file=el.files[0],seat=ref.seat,act=ref.players[seat].act
 el.value=''
 const image=await compress(file)
 if(!image||!el.isConnected||ref!==book()||ref.seat!==seat||ref.players[seat].act!==act)throw Error('Выберите снимок ещё раз на нужной странице.')
 await change(db=>{
  const id=uid()
  db.photos[id]=image
  setPhoto(db.drafts[bookKey],slot,id)
  pruneUnusedPhotos(db)
 },null,'Фото добавлено')
}))
function withHero(fn,selector,animation){
 return key=>{
  const d=book(),p=d.players[d.seat]
  fn(p,key,d)
  redraw(d)
  if(selector)animateEntrance(document.querySelector(selector),animation)
 }
}
function changeSign(step){
 return (key,button)=>{
  const d=book(),p=d.players[d.seat]
  p.signs[key]=Math.max(0,(p.signs[key]||0)+step)
  redraw(d)
  animateEntrance(button.closest('.lg-sign')?.querySelector('svg'),'gilt')
 }
}
function validInputs(){
 const invalid=document.querySelector('.lg-book :invalid')
 if(invalid){invalid.focus();invalid.reportValidity();return false}
 return true
}
function stage(next){
 const d=book()
 if(!validInputs()&&next!=='setup')return
 if(next!=='setup')requireNames(d.players)
 d.started=true
 if(next==='end')d.seat=0
 d.stage=next
 redraw(d)
 const root=document.querySelector('.lg-book')
 root.focus({preventScroll:true})
 window.scrollTo(0,0)
 animateEntrance(root,next==='play'?'openBook':'bookTurn')
}
function save(){
 if(!validInputs())return
 const d=book(),g=ctx.game,entry=makeEntry(d,g,d.editId||uid())
 requireNames(entry.players)
 return change(db=>{
  if(d.editId){
   const j=db.matches.findIndex(m=>m.id===d.editId)
   if(j===-1)db.matches.unshift(entry)
   else db.matches[j]=entry
  }else db.matches.unshift(entry)
  remember(db,entry.players)
  delete db.drafts[bookKey]
  pruneUnusedPhotos(db)
 },'journal/'+g.id,'История сохранена')
}
export function editLegend(m){
 const open=()=>change(db=>{
  db.drafts[bookKey]=restoreEntry(m)
  pruneUnusedPhotos(db)
 },'game/'+legendId)
 if(ctx.db.drafts[bookKey])return confirmAction('Заменить черновик?','Несохранённое приключение будет заменено записью из журнала.','Заменить',open)
 return open()
}
export function legendDetail(m){
 const d=m.legend
 modal('Летопись · '+fmt(m.date),`<div class="lg-history stack">
  <p>${subtitle(d)}${d.villain?' · '+e(d.villain):''} ${outcome({...d,players:m.players,stage:'end'})}</p>
  ${m.players.map((p,j)=>`<details ${j===0?'open':''}><summary>${e(p.name)} · ${p.total} ${p.win?'✦ Победа':''}</summary>
   <div class="lg-person">${crest(p)}<h3>${e(p.hero||p.name)}</h3></div>
   <p>${[p.heritage,p.origin,p.goal,p.destiny,...p.names].filter(Boolean).map(e).join(' · ')}</p>
   ${p.allies?'<p>Союзники · '+e(p.allies)+'</p>':''}${p.foes?'<p>Противники · '+e(p.foes)+'</p>':''}
   <p>${storySigns(d).filter(name=>p.signs[name]).map(name=>name+' × '+e(p.signs[name])).join(' · ')}</p>
   ${p.acts.map((a,k)=>a.cards||a.events||a.photo?`<h4>Акт ${acts[k]}</h4><p>${e(a.cards)}</p><p>${e(a.events)}</p>${picture(a.photo,'Фото акта')}`:'').join('')}
   <p>${e(p.epilogue)}</p>${picture(p.board,'Фото планшета')}
   ${breakdown(m.labels,p)}
   ${btn('lgExport','Карточка PNG','star','',j,`data-record="${e(m.id)}"`)}
   ${btn('lgShare','Поделиться','','',j,`data-record="${e(m.id)}"`)}
  </details>`).join('')}
  ${btn('editMatch','Редактировать','edit','',m.id)+btn('deleteMatch','Удалить запись','trash','danger',m.id)}
 </div>`)
}
export function legendStats(rows,grid){
 const s=bookStats(rows),coop=rows.filter(m=>m.legend.mode==='coop')
 return `<section class="panel stack"><h2>Дорога приключений</h2>
  <p>Партий · ${rows.length} · Общих побед в кооперативе · ${coop.filter(m=>m.outcome==='win').length} из ${coop.length}</p>
  ${grid(['Игрок','Партий','Побед','Среднее','Рекорд','Триумф на картах','Трагедия на картах'],
   s.people.map(p=>[p.name,p.count,p.wins,(p.score/p.count).toLocaleString('ru',{maximumFractionDigits:1}),p.best,p.triumph,p.tragedy]))}
  <p>Частые происхождения · ${e(s.origins)}</p><p>Частые судьбы · ${e(s.destinies)}</p>
  <h3>Герои летописи</h3>${rows.map(m=>btn('matchDetail',fmt(m.date)+' · '+m.players.map(p=>p.hero||p.name).join(', '),'book','',m.id)).join('')}
 </section>`
}
function exportHero(j,button){
 const id=button.dataset.record
 const entry=id?records().find(m=>m.id===id):makeEntry(book(),ctx.game,'')
 return heroImage(entry,Number(j),button.dataset.do==='lgShare')
}
on({
 lgJump:()=>{const score=document.querySelector('.lg-score');score.focus({preventScroll:true});score.scrollIntoView({block:'start'})},
 legendGuide:()=>{const d=book();modal('Памятка',legendGuide(d.box,d.mode,d.wind))},
 lgSeat:withHero((p,key,d)=>d.seat=Number(key),'.lg-spread','bookTurn'),
 lgAct:withHero((p,key)=>p.act=Number(key),'.lg-act','bookTurn'),
 lgChapter:withHero((p,key,d)=>{d.chapter=Number(key);d.opened=false;d.complete=false}),
 lgCrest:withHero(p=>p.crest=p.crest%6+1,'.lg-herald','gilt'),
 lgReveal:withHero(p=>p.revealed=!p.revealed,'.lg-story [name=destiny]','ink'),
 lgShade:withHero((p,key)=>p.shade=Number(key),'.lg-track [aria-pressed=true]','gilt'),
 lgMinus:changeSign(-1),lgPlus:changeSign(1),lgStage:stage,lgSave:save,
 lgPhoto:key=>modal('Снимок',`<img class="lg-photo" src="${e(photo(key))}" alt="Фотография приключения">`,null,{returnTo:true}),
 lgRemove:key=>change(db=>{setPhoto(db.drafts[bookKey],key,'');pruneUnusedPhotos(db)}),
 lgCancel:()=>confirmAction('Закрыть черновик?','Несохранённые изменения и новые снимки будут удалены.','Закрыть черновик',
  ()=>change(db=>{delete db.drafts[bookKey];pruneUnusedPhotos(db)},'game/'+legendId)),
 lgExport:exportHero,lgShare:exportHero
})

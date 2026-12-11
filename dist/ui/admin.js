import {upgradeCatalog} from '../data/upgrades.js'
import {isPhysical} from '../engine/config.js'
import {ctx,$,table,dialog,on,btn,ib,e,i,uid,modal,change,confirmAction,guard,go,notify,field,check,select,opt,submit,sources,thumbnail,photo,extras,markDialogDirty,renderKeepingFocus} from './common.js'
import {parse,validate,inspect,parseCardImport,appendCardImport,removeCatalogDeck,appendCatalogCards,physicalCardRows,normalizeCard} from '../engine/config.js'
import {verify} from '../engine/backup.js'
import {mergeProfiles} from '../engine/records.js'
import {hasDeckWidgets,hasTableWidgets} from '../engine/widget-config.js'
import {collectionBoxes,collectionFor,setCollection,pruneUnusedPhotos as cleanPhotos,removeGameExpansion} from '../storage/index.js'
let section='',last='',search=''
const game=()=>ctx.game||ctx.games[0]
const raw=(db,id)=>db.games.find(g=>g.id===id)
const hasDecks=g=>g.decks.length||g.modules.includes('decks')
const tabs=g=>[...(hasDecks(g)?[['cards','Карты']]:[]),...(g.modules.includes('match-log')||(hasDecks(g)?hasDeckWidgets(g):hasTableWidgets(g))&&g.roster.length?[['roster','Персонажи']]:[]),['config','Настройки игры']]
const report=errors=>errors.length?'<ul class="errors">'+errors.map(x=>'<li>'+e(x)+'</li>').join('')+'</ul>':'<p>Ошибок не найдено.</p>'
function download(file){
 const url=URL.createObjectURL(file),a=document.createElement('a')
 a.href=url;a.download=file.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)
}
const json=(data,name)=>new File([JSON.stringify(data,null,2)],name,{type:'application/json'})
const backup=()=>json(ctx.db,'igrostol-'+new Date().toISOString().slice(0,10)+'.json')
export const dataPage=()=>`<div class="heading"><h1>Данные</h1>${btn('go','Управление играми','back','','admin')}</div><div class="split"><section class="panel stack"><h2>Резервная копия</h2>
 <p>В одном JSON сохраняются игры, карты, фотографии, ростеры, профили, текущие партии, отмены и журнал. Рейтинги пересчитаются из матчей.</p>
 ${btn('export','Скачать всю базу','download','primary')}${btn('share','Поделиться файлом','share')}${btn('import','Восстановить из JSON','upload')}
 <p class="muted">При восстановлении база этого браузера заменяется целиком. Перед переносом сохраните актуальную копию. Облачный модуль не подключён.</p></section>
 <section class="panel stack data-docs"><h2>Игра и документация</h2>${btn('importGame','Добавить игру из JSON','upload')}
 <p class="muted">Файл одной игры содержит ссылки на локальные фото. Для переноса самих снимков используйте всю базу.</p>
 <a href="./architecture.html">Инструкции и источники</a><a href="./data/template.json" download>Шаблон новой игры</a><a href="./igrostol.zip" download aria-describedby="archive-network">Код приложения и тесты</a><p id="archive-network" class="muted">Для скачивания архива требуется подключение к сети.</p></section></div>`
function config(g){
 return `<div class="split"><section class="panel stack"><h2>Конфигурация</h2>${btn('validate','Проверить конфиг игры','check','primary')}${btn('editJSON','Редактировать JSON','edit')}${btn('exportGame','Скачать конфиг игры','download')}
 ${g.modules.includes('score-tracker')&&!hasTableWidgets(g)?btn('goal','Порог победы · '+g.goal,'trophy'):''}
 ${hasDecks(g)?btn('newDeck','Добавить колоду','plus')+g.decks.map(d=>`<div class="catalog-row">${btn('newDeck',d.name+' · '+d.scenario.count,'edit','',d.id)}${ib('removeDeck','trash','Удалить колоду '+d.name,d.id,'data-danger')}</div>`).join(''):''}
 ${sources(g)}<p class="muted">Новые карты и правила применяются при запуске следующей партии. Для текущей сохраняется исходный состав.</p>
 ${ctx.errors.length?report(ctx.errors):''}</section>
 ${g.showExpansions===false?'':`<section class="panel stack"><h2>Коробки и дополнения</h2>${btn('extra','Добавить дополнение','plus')}<div class="long-list">${g.expansions.filter(x=>x.id!=='base').map(x=>`<div class="catalog-row">${btn('extra',x.name,'edit','',x.id)}${ib('removeExtra','trash','Удалить дополнение '+x.name,x.id,'data-danger')}</div>`).join('')}</div></section>`}</div>`
}
function filtered(){
 const g=game(),cards=section==='cards'
 return (cards?g.cards:g.roster).map(x=>{
  const sub=cards?[g.decks.find(d=>d.id===x.deck)?.name,g.expansions.find(a=>a.id===x.expansion)?.name,g.types[x.type]||x.type,'× '+x.count,x.sample?'Пример':isPhysical(x)?'По номеру':''].filter(Boolean).join(' · '):g.showCharacterSource===false?'':x.source
  if(![x.name,sub,x.effectText,x.type].join(' ').toLowerCase().includes(search.toLowerCase()))return ''
  return `<div class="editrow">${cards?thumbnail(x,g):''}<button data-do="${cards?'card':'actor'}" data-k="${e(x.id)}"><strong>${e(x.name)}</strong><small>${e(sub)}</small></button>${ib(cards?'card':'actor','edit','Изменить '+x.name,x.id)}${ib('deleteItem','trash','Удалить '+x.name,x.id)}</div>`
 }).join('')||'<p class="muted">Нет записей. Добавьте новую или измените поиск.</p>'
}
function library(g){
 const cards=section==='cards'
 const cardActions=btn('card','Добавить карту','plus','primary')+btn('bulkCards','Массовый импорт','upload')+
  btn('physicalCards','Добавить номера карт','plus')+btn('batchPhotos','Пакетное фото','camera')
 return `<section class="panel stack"><div class="heading"><h2>${cards?'Карты · '+g.cards.length:(g.showCharacterSource===false?'Роли · ':'Персонажи · ')+g.roster.length}</h2><div class="inline">${cards?cardActions:g.allowFanCharacters===true?btn('fan','Фановый персонаж','plus','primary'):''}</div></div>
 ${cards?'<p class="muted">Можно сфотографировать карту или выбрать снимок из галереи. Изменения появятся в новой партии.</p>':sources(g)}
 <input id="find-item" type="search" aria-label="${cards?'Поиск карт':g.showCharacterSource===false?'Поиск ролей':'Поиск персонажей по имени или набору'}" placeholder="${cards?'Найти карту':g.showCharacterSource===false?'Найти роль':'Имя или набор'}" value="${e(search)}"><div id="items">${filtered()}</div></section>`
}
export function admin(){
 const g=game()
 if(!g)return '<h1>Управление</h1>'+report(ctx.errors)+btn('go','Данные и резервные копии','download','','data')
 if(last!==g.id||!tabs(g).some(([k])=>k===section)){last=g.id;section=tabs(g)[0][0];search=''}
 return `<div class="heading"><h1>Управление</h1><div class="inline">${btn('go','Данные и резервные копии','download','','data')}${btn('profiles','Профили игроков','users')}${collectionBoxes(g).length?btn('editCollection','Моя коллекция','layers'):''}
 ${select('Игра','adminGame',ctx.games.map(x=>opt(x.id,x.name,x.id===g.id)).join(''))}</div></div>
 <div class="admin-tabs">${tabs(g).map(([k,n])=>btn('section',n,'','',k,'aria-pressed="'+(section===k)+'"')).join('')}</div>
 ${ctx.errors.length&&section!=='config'?'<details class="panel"><summary>Ошибки конфигурации</summary>'+report(ctx.errors)+'</details>':''}
 ${section==='config'?config(g):library(g)}`
}
document.addEventListener('input',ev=>{if(ev.target.id==='find-item'){search=ev.target.value;$('#items').innerHTML=filtered()}})
document.addEventListener('change',ev=>{if(ev.target.name==='adminGame')go('admin/'+ev.target.value)})
async function compress(file){
 if(!file||!file.size)return null
 const url=URL.createObjectURL(file)
 try{
  const img=new Image();img.src=url;await img.decode()
  const ratio=Math.min(1,2048/Math.max(img.naturalWidth,img.naturalHeight)),canvas=document.createElement('canvas')
  canvas.width=Math.max(1,Math.round(img.naturalWidth*ratio));canvas.height=Math.max(1,Math.round(img.naturalHeight*ratio))
  const c=canvas.getContext('2d');c.drawImage(img,0,0,canvas.width,canvas.height)
  const result=canvas.toDataURL('image/jpeg',.9)
  if(!result.startsWith('data:image/jpeg'))throw Error()
  return result
 }catch{throw Error('Не удалось открыть снимок. Попробуйте JPEG или PNG.')}finally{URL.revokeObjectURL(url)}
}
let imageTask=null,removePhoto=false
const variant=(v={})=>`<fieldset class="variant"><legend>Вариант</legend>${field('Заголовок','choiceTitle',v.title,'text','required')}<label>Эффект<textarea name="choiceText" required>${e(v.text)}</textarea></label>${btn('removeChoice','Убрать вариант','minus','subtle')}</fieldset>`
function labelChoices(box){
 for(const button of box?.querySelectorAll('[data-do=removeChoice]')||[])button.lastChild.textContent=box.children.length===2?'Убрать оба варианта':'Убрать вариант'
}
const deckBox=(g,deck)=>deck?.expansion||g.setupOptions.find(o=>o.id===deck?.requiresOption)?.expansion
function editCard(id){
 const g=game(),c=g.cards.find(x=>x.id===id)||{}
 imageTask=null;removePhoto=false
 modal(id?'Редактирование карты':'Новая карта',`<p>${e(g.name)}</p>${btn('bulkCards','Массовый импорт','upload','',c.deck)}
 ${select('Дополнение','expansion',g.expansions.map(x=>opt(x.id,x.name,c.expansion===x.id)).join(''))}
 ${select('Колода','deck',g.decks.map(x=>opt(x.id,x.name,c.deck===x.id)).join(''),'required')}
 ${field('Название','name',c.name,'text','required')}${field('Тип','type',c.type||'event','text','required list="types"')}<datalist id="types">${Object.entries(g.types).map(([key,label])=>opt(key,label)).join('')}</datalist>
 ${isPhysical(c)?'<p class="muted">Пока используется номер физической карты. Введите эффект или прикрепите снимок. В новой партии он появится вместо подсказки.</p>':''}
 <label>Текст эффекта<textarea name="effectText" rows="3">${e(c.effectText)}</textarea></label>
 <div id="variants">${(c.choices||[]).map(variant).join('')}</div>${btn('addChoice','Вариант','plus')}
 ${field('Пересчёт на игрока, необязательно','scaling',c.scaling?.text||'','text','placeholder="Например, {N} зомби"')}
 ${field('Число копий','count',c.count??1,'number','min="0" max="10000" required')}
 <h3>Фото физической карты</h3><p class="muted">Снимок хранится в этом браузере. Длинная сторона уменьшается до 2048 пикселей. Можно оставить эффект пустым, если он виден на фото.</p>
 <div class="inline">${btn('camera','Снять','camera')}${btn('gallery','Из галереи','upload')}</div>
 <input hidden id="camera" type="file" accept="image/*" capture="environment"><input hidden id="gallery" type="file" accept="image/*">
 <div id="preview">${photo(c.photo)?'<img class="scan" src="'+e(photo(c.photo))+'" alt="Фото карты">'+btn('removePhoto','Убрать фото','trash'):''}</div>
 ${c.sample?check('Оставить пометку «Пример»','sample','yes',true):''}${submit('Сохранить карту')}`,async fd=>{
  const data=await imageTask,key=data?uid():removePhoto?null:c.photo
  const choices=fd.getAll('choiceTitle').map((t,j)=>({title:t.trim(),text:fd.getAll('choiceText')[j].trim()}))
  const text=fd.get('scaling').trim()
  const item={...c,id:id||uid(),game:g.id,name:fd.get('name').trim(),type:fd.get('type').trim(),effectText:fd.get('effectText').trim()||null,count:+fd.get('count'),deck:fd.get('deck'),expansion:fd.get('expansion'),scaling:text?{type:'per-player',text}:null,choices:choices.length?choices:null,photo:key,sample:fd.has('sample')}
  const deck=g.decks.find(d=>d.id===item.deck)
  const required=deckBox(g,deck)
  if(required&&item.expansion!==required)throw Error('Для этой колоды выберите дополнение «'+g.expansions.find(x=>x.id===required).name+'»')
  const result=validate({...g,cards:[item]})
  if(result.errors.length)throw Error(result.errors.join('. '))
  return change(db=>{if(data)db.photos[key]=data;upsert(raw(db,g.id),'cards',item);cleanPhotos(db)},null,'Карта сохранена')
 },{guardEdits:true})
 labelChoices($('#variants'))
}
function previewCardImport(form){
 const {cards,errors}=parseCardImport(form.elements.cardLines.value)
 const required=deckBox(game(),game().decks.find(d=>d.id===form.elements.deck.value))
 if(!form.elements.expansion.value||required&&form.elements.expansion.value!==required)
  errors.push('Выберите дополнение для этой колоды.')
 const rows=cards.map(card=>`<li><strong>${e(card.name)} · × ${card.count}</strong><div>${e(card.effectText)}</div></li>`).join('')
 form.querySelector('#import-preview').innerHTML=(errors.length?report(errors):'')+(rows?'<ol>'+rows+'</ol>':'')
 form.querySelector('[type=submit]').disabled=!cards.length||!!errors.length
}
function bulkCards(id){
 const g=game(),selected=g.decks.find(d=>d.id===id)||g.decks[0]
 if(!selected)throw Error('Сначала добавьте колоду')
 const returnTo=Boolean(dialog.querySelector?.('#variants'))
 modal('Массовый импорт',`<p>Одна карта на строку. Укажите название, число копий и текст эффекта через |. Если число копий пропущено, будет добавлена одна карта.</p>
 ${select('Колода','deck',g.decks.map(deck=>opt(deck.id,deck.name,deck.id===selected.id)).join(''))}
 ${select('Дополнение','expansion',g.expansions.map(box=>opt(box.id,box.name,box.id===(deckBox(g,selected)||'base'))).join(''))}
 <label>Карты<textarea name="cardLines" rows="7" placeholder="Засада | 2 | Переместите отряд." required></textarea></label>
 <h3>Предпросмотр</h3><div id="import-preview" aria-live="polite"></div>
 <button type="submit" class="primary bg-btn-action" disabled>Добавить карты</button>`,fd=>{
  const {cards,errors}=parseCardImport(fd.get('cardLines'))
  if(errors.length||!cards.length)throw Error(errors.join('. ')||'Добавьте хотя бы одну карту')
  return change(db=>appendCardImport(raw(db,g.id),fd.get('deck'),fd.get('expansion'),cards,uid),null,'Карты добавлены · '+cards.length,returnTo)
 },{guardEdits:true,returnTo})
 updateImportExpansion(dialog.querySelector('form'),g)
}
function updateImportExpansion(form,g){
 const input=form.elements.expansion
 const required=deckBox(g,g.decks.find(d=>d.id===form.elements.deck.value))
 for(const box of input.options)box.disabled=Boolean(required&&box.value!==required)
 if(required)input.value=required
 previewCardImport(form)
}
const transferFields=g=>{
 if(!g.decks.length)throw Error('Сначала добавьте колоду')
 return select('Колода','deck',g.decks.map(d=>opt(d.id,d.name)).join(''))+
  select('Дополнение','expansion',g.expansions.map(box=>opt(box.id,box.name)).join(''))
}
function transferModal(title,content,save){
 const g=game()
 modal(title,`<div class="card-transfer">${transferFields(g)}${content}</div>`,save,{guardEdits:true})
 updateImportExpansion(dialog.querySelector('form'),g)
}
function openBulkPhotos(){
 const g=game()
 transferModal('Пакетное фото','<label>Фотографии<input type="file" name="photos" multiple accept="image/*" required></label><p id="photo-progress" role="status"></p>'+submit('Обработать фотографии'),async (fd,form)=>{
  const files=fd.getAll('photos').filter(file=>file.size),button=form.querySelector('[type=submit]'),status=form.querySelector('#photo-progress')
  if(!files.length||files.length>250)throw Error('Выберите от 1 до 250 фотографий')
  const deck=fd.get('deck'),expansion=fd.get('expansion'),prepared=[]
  button.disabled=true
  try{
   for(const [index,file] of files.entries()){
    status.textContent='Обработано '+index+' из '+files.length
    let image
    try{image=await compress(file)}catch(err){throw Error(file.name+' · '+err.message)}
    if(!form.isConnected)return
    prepared.push({name:file.name.replace(/\.[^.]+$/,'').trim()||'Карта '+(index+1),image})
   }
   modal('Проверка фотографий',`<p role="status">Обработано ${prepared.length} из ${prepared.length}</p><div class="stack">
   ${prepared.map((row,i)=>`<div class="photo-import-row"><img alt="" src="${e(row.image)}">${field('Название карты '+(i+1),'name'+i,row.name,'text','required maxlength="120"')}</div>`).join('')}</div>${submit('Добавить карты')}`,names=>{
    const rows=prepared.map((row,i)=>({name:names.get('name'+i),photo:uid(),image:row.image}))
    return change(db=>{
     const catalog=rows.map(({image,...row})=>row)
     appendCatalogCards(raw(db,g.id),deck,expansion,catalog,uid)
     for(const row of rows)db.photos[row.photo]=row.image
    },null,'Добавлено фотографий · '+rows.length)
   },{guardEdits:true,returnTo:true})
  }finally{button.disabled=false}
 })
}
document.addEventListener('input',ev=>{
 if(ev.target.name==='cardLines')previewCardImport(ev.target.form)
})
document.addEventListener('change',guard(async ev=>{
 if(!['camera','gallery'].includes(ev.target.id)||!ev.target.files.length)return
 const node=$('#preview'),task=imageTask=compress(ev.target.files[0])
 node.textContent='Обрабатываем снимок…'
 try{const data=await task;if(task===imageTask)node.innerHTML='<img class="scan" alt="Фото карты" src="'+data+'">'+btn('removePhoto','Убрать фото','trash')}
 catch(err){if(task===imageTask){imageTask=null;node.textContent=err.message}}
}))
document.addEventListener('change',ev=>{
 const {name,form}=ev.target
 if(!['deck','expansion'].includes(name)||!form||!ev.target.closest('dialog'))return
 const g=game()
 if(form.querySelector('.card-transfer')){if(name==='deck')updateImportExpansion(form,g);return}
 if(form.elements.cardLines){
  if(name==='deck')updateImportExpansion(form,g)
  else previewCardImport(form)
  return
 }
 if(name!=='deck')return
 const deck=g.decks.find(d=>d.id===ev.target.value)
 const required=deckBox(g,deck)
 if(required)ev.target.form.elements.expansion.value=required
})
function upsert(g,key,item){
 const rows=g[key]??[],j=rows.findIndex(x=>x.id===item.id)
 if(j<0)rows.push(item);else rows[j]=item
 g[key]=rows
}
function actor(id){
 const g=game(),r=g.roster.find(x=>x.id===id)
 if(!r&&g.allowFanCharacters!==true)return
 if(g.showCharacterSource===false)return modal('Роль',field('Название роли','name',r.name,'text','required')+submit('Сохранить'),fd=>{
  const name=fd.get('name').trim()
  if(!name)throw Error('Укажите название роли')
  return change(db=>upsert(raw(db,g.id),'roster',{...r,name}),null,'Роль сохранена')
 })
 modal(r?'Персонаж':'Фановый персонаж',field('Имя','name',r?.name,'text','required')+field('Источник или коробка','source',r?.source||'Фановый набор','text','required')+submit('Сохранить'),fd=>{
  const name=fd.get('name').trim(),source=fd.get('source').trim()
  if(!name||!source)throw Error('Заполните имя и источник')
  return change(db=>{const target=raw(db,g.id);upsert(target,'roster',{...r,id:id||uid(),name,source});if(g.showExpansions!==false&&!target.expansions.some(x=>x.name===source))upsert(target,'expansions',{id:uid(),name:source})},null,'Персонаж сохранён')
 })
}
function fileForm(single){
 modal(single?'Добавить игру':'Восстановить базу','<label>Файл JSON<input type="file" name="file" required accept=".json,application/json"></label>'+submit('Проверить файл'),async fd=>{
  const r=parse(await fd.get('file').text())
  if(r.errors.length)throw Error(r.errors[0])
  const data=r.value
  if(single){
   const result=validate(data)
   if(!result.game||ctx.games.some(g=>g.id===data.id))throw Error('Проверьте название и уникальность id игры')
   if(Array.isArray(data.cards))data.cards=data.cards.map(normalizeCard)
   if(Object.hasOwn(data,'tableCounters')){
    delete data.tableCounters
    if(result.game.counters)data.counters=result.game.counters
   }
   return modal('Добавить игру?',e(data.name)+report(result.errors)+submit('Добавить доступные данные')+btn('close','Отмена'),()=>change(db=>db.games.push(data),'admin/'+data.id),{returnTo:true})
  }
  verify(data)
  upgradeCatalog(data,ctx.defaults)
  const errors=verify(data)
  modal('Заменить всю базу?',`<p>В файле игр · ${data.games.length}, матчей · ${data.matches.length}, фото · ${Object.keys(data.photos).length}. Текущие данные этого браузера будут заменены.</p>${report(errors)}${submit('Заменить базу')}${btn('close','Отмена')}`,()=>change(db=>{for(const k of Object.keys(db))delete db[k];for(const k of ['version','games','profiles','sessions','trackers','matches','photos','drafts','collections','catalogReferences'])if(Object.hasOwn(data,k))db[k]=data[k]},'','Данные восстановлены'),{returnTo:true})
 },{guardEdits:true})
}
on({
 openGameCards:id=>{last=id;section='cards';search='';go('admin/'+id)},
 physicalCards:()=>{
  const g=game()
  transferModal('Добавить номера карт',`<div class="fields">${field('Первый номер','from',1,'number','required min="1" max="100000"')}${field('Последний номер','to',40,'number','required min="1" max="100000"')}</div>${field('Префикс названия','prefix','Карта №','text','required maxlength="100"')}${submit('Создать карты')}`,fd=>{
   const rows=physicalCardRows(Number(fd.get('from')),Number(fd.get('to')),fd.get('prefix'))
   return change(db=>appendCatalogCards(raw(db,g.id),fd.get('deck'),fd.get('expansion'),rows,uid),null,'Добавлено номеров · '+rows.length)
  })
 },
 batchPhotos:openBulkPhotos,
 profiles:()=>{
  const {profiles,matches,drafts,trackers,sessions}=ctx.db
  const rows=[...matches,...Object.values(drafts),...Object.values(trackers),...Object.values(sessions)]
  const names=[...new Set([...profiles,...rows.flatMap(row=>(row.widgets?.seats||(Array.isArray(row.players)?row.players:row.seats||[])).filter(p=>!p.bot).map(p=>p.name))].filter(n=>n.trim()))].sort((a,b)=>a.localeCompare(b,'ru'))
  const options=opt('','Выберите профиль')+names.map(n=>opt(n,n)).join('')
  modal('Профили игроков',names.length<2?'<p>Для объединения нужны два профиля.</p>':`<p>Имя целевого профиля будет использовано в журнале и черновиках.</p>
   ${select('Дубликат','source',options,'required')}${select('Целевой профиль','target',options,'required')}${submit('Объединить профили')}`,names.length<2?null:fd=>{
   const source=fd.get('source'),target=fd.get('target')
   if(source===target)throw Error('Выберите разные профили')
   return confirmAction('Объединить профили?','«'+source+'» будет записан как «'+target+'».','Объединить',()=>change(db=>mergeProfiles(db,source,target),null,'Профили объединены'))
  },{guardEdits:true})
 },
 section:k=>{if(k==='data')return go('data');section=k;search='';renderKeepingFocus()},card:editCard,bulkCards,actor,fan:()=>actor(''),
 editCollection:()=>{
  const g=game(),saved=collectionFor(ctx.db,g)
  const choices=extras({...g,expansions:collectionBoxes(g),showExpansions:true},saved||[])
  modal('Моя коллекция',`<p>${e(g.name)}. Эти коробки будут отмечены при настройке новой партии.</p>${choices}${submit('Сохранить коллекцию')}
  ${saved?btn('clearCollection','Сбросить коллекцию'):''}`,fd=>change(db=>setCollection(db,g,fd.getAll('extras')),null,'Коллекция сохранена'))
 },
 clearCollection:()=>change(db=>delete db.collections[game().id],null,'Коллекция сброшена'),
 camera:()=>$('#camera').click(),gallery:()=>$('#gallery').click(),removePhoto:()=>{markDialogDirty();removePhoto=true;imageTask=null;$('#preview').innerHTML='';$('#camera').value=$('#gallery').value=''},
 addChoice:()=>{const box=$('#variants');if(box.children.length>=3)return notify('Максимум три варианта');markDialogDirty();box.insertAdjacentHTML('beforeend',variant()+(box.children.length?'':variant()));labelChoices(box)},
 removeChoice:(_,b)=>{
  const box=$('#variants')
  if(box.children.length<=2)return confirmAction('Убрать варианты?','Для карты с выбором нужно не менее двух вариантов.','Убрать все варианты',()=>{
   ctx.actions.close();box.replaceChildren();markDialogDirty()
  })
  markDialogDirty();b.closest('fieldset').remove();labelChoices(box)
 },
 deleteItem:id=>{const g=game(),key=section==='cards'?'cards':'roster',item=g[key].find(x=>x.id===id);confirmAction('Удалить запись?',item.name+'. Завершённые матчи и открытые партии сохранятся.','Удалить',()=>change(db=>{const r=raw(db,g.id);r[key]=r[key].filter(x=>x.id!==id);cleanPhotos(db)}))},
 extra:key=>{const g=game(),box=g.expansions.find(x=>x.id===key);if(g.showExpansions===false||key==='base')return
  modal(box?'Переименовать дополнение':'Своё дополнение',field('Название','name',box?.name,'text','required')+submit(box?'Сохранить':'Добавить'),fd=>{
  const name=fd.get('name').trim(),id=box?.id||uid()
  if(!name||g.expansions.some(x=>x.id!==id&&x.name===name))throw Error('Укажите уникальное название')
  return change(db=>{upsert(raw(db,g.id),'expansions',{...box,id,name});if(!box&&ctx.page!=='admin'){const k=g.id+'-start';if(db.drafts[k])db.drafts[k].extras.push(id)}},null,box?'Дополнение переименовано':'Дополнение добавлено')
 })},
 removeDeck:id=>{
  const g=game(),deck=g.decks.find(d=>d.id===id);if(!deck)return
  confirmAction('Удалить колоду?',deck.name+' и её карты будут удалены из каталога. Активная партия использует прежний снимок колоды.','Удалить колоду',()=>change(db=>{
   removeCatalogDeck(raw(db,g.id),id);cleanPhotos(db)
  },null,'Колода удалена'))
 },
 removeExtra:id=>{
  const g=game(),box=g.expansions.find(x=>x.id===id);if(!box||id==='base')return
  confirmAction('Удалить дополнение?',box.name+' и связанные карты, колоды и правила будут удалены из каталога. Записи и активные партии сохранятся.','Удалить дополнение',()=>change(db=>{
   removeGameExpansion(db,g.id,id)
  },null,'Дополнение удалено'))
 },
 goal:()=>{const g=game();modal('Порог победы',field('Уровень','goal',g.goal,'number','required min="2"')+submit('Сохранить'),fd=>change(db=>raw(db,g.id).goal=+fd.get('goal')))},
 newDeck:id=>{
  const g=game(),d=g.decks.find(x=>x.id===id),pick=d?.scenario.pick
  modal('Колода',field('Название','name',d?.name,'text','required')+select('Когда тянуть','when',opt('round-end','Конец раунда')+
   opt('turn-end','Конец хода',d?.scenario.when==='turn-end')+(d&&!['round-end','turn-end'].includes(d.scenario.when)?opt(d.scenario.when,d.timing||d.scenario.when,true):''))+
   field('Карт за раз','count',d?.scenario.count||1,'number','required min="1" max="100"')+
   field('Карт на выбор, 0 — выключено','pick',pick?.draw||0,'number','min="0" max="100" step="1" required')+
   select('Остальные карты при выборе','restTo',opt('bottom','Под низ колоды',pick?.restTo==='bottom')+opt('discard','В сброс',pick?.restTo==='discard'))+submit('Сохранить'),fd=>{
    const when=fd.get('when'),draw=Number(fd.get('pick')),scenario={when,count:Number(fd.get('count'))}
    if(draw===1)throw Error('Для вытяжки на выбор укажите хотя бы две карты или 0')
    if(draw)scenario.pick={draw,keep:1,restTo:fd.get('restTo')}
    return change(db=>upsert(raw(db,g.id),'decks',{...d,id:id||uid(),name:fd.get('name'),timing:({'turn-end':'Конец хода','round-end':'Конец раунда'})[when]||d?.timing,scenario}))
   },{guardEdits:true})
 },
 validate:()=>{const r=validate(raw(ctx.db,game().id));modal('Проверка конфигурации','<p>'+e(game().name)+' · проверено карт '+game().cards.length+'</p>'+report(r.errors))},
 editJSON:()=>{const g=game();modal('Конфигурация игры','<label>JSON<textarea class="code" rows="18" name="raw" spellcheck="false">'+e(JSON.stringify(raw(ctx.db,g.id),null,2))+'</textarea></label><div id="issues" role="alert" tabindex="-1"></div>'+submit('Проверить и сохранить'),fd=>{
  const r=parse(fd.get('raw')),v=validate(r.value),errors=[...r.errors,...v.errors]
  if(r.value?.id!==g.id)errors.push('При редактировании нельзя менять id игры')
  if(errors.length){const output=$('#issues');output.innerHTML=report(errors);output.focus();return}
  return change(db=>{
   if(Array.isArray(r.value.cards))r.value.cards=r.value.cards.map(normalizeCard)
   if(Object.hasOwn(r.value,'tableCounters')){
    delete r.value.tableCounters
    if(v.game.counters)r.value.counters=v.game.counters
   }
   db.games[db.games.findIndex(x=>x.id===g.id)]=r.value
  },null,'Конфигурация сохранена')
 },{guardEdits:true})},
 export:()=>download(backup()),exportGame:()=>download(json(raw(ctx.db,game().id),game().id+'.json')),
 share:async()=>{const file=backup();if(navigator.canShare?.({files:[file]})){try{await navigator.share({files:[file],title:'Игростол'})}catch(err){if(err.name!=='AbortError')throw err}}else{download(file);notify('Браузер не поддерживает отправку файла. Поделитесь скачанным JSON вручную.')}},import:()=>fileForm(false),importGame:()=>fileForm(true)
})

// Recipes only affect new games. Each output row owns its pile, discard and undo state.
export const planets=['Кантоника / Орд-Мантелл','Лотал / Мон-Каламари','Кессель','Татуин / Нал-Хатта','Рилот / Набу','Кольцо Кафрена / Такодана']
export const colors=['Синяя','Зелёная','Красная']
export const beasts=['Алая птица','Белый тигр','Чёрная черепаха','Лазурный дракон']
export const gameGroups={
 'white-death-demo':[...beasts,'Ходоки','Лазуны'],
 'outer-rim':[...planets,'ИИ 90','ИИ 91/92'],
 'maximum-apocalypse':colors,
 'defenders-of-the-wild':Array.from({length:13},(_,i)=>String(i+1)),
 unfathomable:['Кошмары','Персональный миф'],
 'hogwarts-battle':['История 1','История 2','История 3','История 4','Урок 1','Урок 2','Урок 3','Урок 4']
}
const retired={
 'white-death-demo':['events'],
 'zombicide-undead-or-alive':['events','bounty'],
 thrones:['tides','objectives','iron-bank'],
 'outer-rim':['market','contact-yellow','contact-green','contact-orange','contact-blue','ambitions'],
 unfathomable:['spells','items','allies','feats','omens','boons-banes'],
 'maximum-apocalypse':['events','monsters'],
 'hogwarts-battle':['villains','locations'],
 pathologic:['day-events','plague'],munchkin:['portals']
}
export const offeredDecks=(game,decks)=>decks.filter(d=>!retired[game.id]?.includes(d.id))
const tagged=(card,label)=>card.deckGroup===label||(!card.deckGroup&&label.split(' / ').some(p=>card.tags?.includes(p)))
const extra=(id,name,symbol,source,accept,props={})=>({id,name,symbol,source,accept,scenario:{when:'manual',count:1},...props})
export function recipes(game,rules,{players,expansions=[],inputs={},mode}){
 const is=id=>game.id===id,has=id=>expansions.includes(id)
 const guide=[],base=offeredDecks(game,rules.decks),decks=[]
 const add=(id,props={})=>{
  const def=base.find(d=>d.id===id)
  if(def)decks.push({...def,...props})
 }
 let issue='',fixedPlayers=false
 const amount=(key,fallback=0)=>{
  const n=Number(inputs[key]??fallback)
  return Number.isInteger(n)&&n>=0&&n<=500?n:0
 }
 if(is('white-death-demo')||is('zombicide-undead-or-alive')){
  const winter=is('white-death-demo'),advanced=winter&&has('x1')&&inputs.advanced
  const pack=winter&&has('x5'),added=pack?amount('walkers')+amount('climbers'):0
  if(pack&&added>18)issue='В комплекте ходоков и лазунов всего 18 карт. Проверьте числа.'
  add('spawn',{name:advanced?'Зомби · Вечная империя':'Появление зомби',
   first:advanced?485:winter?429:1,size:(winter?56:37)+added,
   accept:c=>c.expansion==='x5'?pack&&Boolean(c.deckGroup==='Лазуны'?amount('climbers'):c.deckGroup==='Ходоки'&&amount('walkers')):c.expansion===(advanced?'x1':'base')})
  guide.push('Открывайте одну карту на зону по запросу. Строку опасности выбирайте по выжившему с наибольшим опытом.')
  if(winter){
   guide.push(advanced?'Замените базовую стопку на № 485–540. Цели открывайте по заданию кампании.':'Осада уже входит в 56 карт № 429–484. Хан и Некромант-осквернитель остаются перед игроками.')
   if(pack)guide.push('Подмешайте карты выбранных типов. В режиме номеров отметьте добавленные карты подряд после основного диапазона.')
   if(has('x2')){
    guide.push('Положите карту появления зверей в стопку по правилам набора. Один зверь за раз. В начале фазы зомби откройте его действие. После исчерпания смените зверя.')
    beasts.forEach((name,i)=>decks.push(extra('beast-'+i,name,'sword','abominations',c=>c.expansion==='x2'&&tagged(c,name),{finite:true,size:amount('beast'+i,3),timing:'Действие активного зверя'})))
   }
   if(has('x3'))guide.push('Раздайте карты отложенной атаки арбалетчикам.')
   if(has('x4'))guide.push('Добавьте выживших и умения Небесных рыцарей.')
  }else{
   guide.push('Наградное оружие остаётся в коробке до выдачи. Если отродье уже на поле, проверьте его активацию.')
   if(has('x1'))guide.push('Паровая эра · разложите цели по миссии и подготовьте снаряжение кампании.')
   if(has('x2'))guide.push('Смерть на коне · подготовьте лошадей и добавьте выбранное отродье.')
   if(has('x3'))guide.push('Мёртвый Запад · выберите доступные фигурки и их памятки.')
  }
  if(amount('bosses')>1)add('abominations',{size:amount('bosses'),accept:c=>!winter||c.expansion!=='x2',timing:'По символу отродья'})
 }else if(is('thrones')){
  const feast=has('x3')&&!inputs.alternate,dance=has('x2')&&!inputs.alternate
  if(inputs.alternate&&!(has('x1')&&has('x2')&&has('x3')))issue='Для альтернативных домов выберите все три коробки.'
  else if(feast&&dance)issue='Выберите один сценарий — «Пир» или «Танец».'
  else if((feast||dance)&&has('x1'))issue='Для сценария снимите «Мать драконов» или выберите альтернативные карты домов.'
  else if(feast&&players!==4||dance&&players!==6)issue=feast?'«Пир стервятников» рассчитан на 4 игроков.':'«Танец с драконами» рассчитан на 6 игроков.'
  fixedPlayers=feast||dance
  if(feast)guide.push('Замените Вестерос I десятью картами «Пира». Обычные и особые цели раздайте за столом.')
  if(dance)guide.push('Танец с драконами · разложите шесть домов и стартовые войска по сценарию.')
  if(inputs.alternate)guide.push('Возьмите дома из «Танца», Арренов из «Пира» и альтернативных Таргариенов.')
  guide.push('В базе пропустите фазу Вестероса в первом раунде. Затем открывайте I, II и III по порядку. Указание о перемешивании относится к своей стопке.')
  for(const id of ['w0','w1','w2','w3'])add(id,{size:10,accept:c=>c.expansion===(id==='w0'&&feast?'x3':id==='w3'?'x1':'base')})
  if(rules.enabled.includes('targaryen'))guide.push('После III откройте IV. Для Эссоса подготовьте 12 займов и первую карту под ценой 7.')
  if(rules.enabled.includes('tides'))guide.push('Перевес раздайте взакрытую. До раскрытия владелец меча может сменить карту.')
  add('wildlings',{size:9,returnTo:'bottom',privatePeek:true})
  guide.push('Разведку ворона проводите втайне. После ставок и разрешения угрозы верните одичалых вниз.')
 }else if(is('outer-rim')){
  const plus=has('x1')
  guide.push('Стопки встреч разделены по участкам карты. Разыграйте текст своей планеты. Рынок оставьте в шести открытых рядах. Раскрыв жетон, найдите номер в банке данных.')
  add('nav-encounter',{size:plus?amount('nav'):10})
  planets.forEach((name,i)=>decks.push(extra('planet-'+i,name,'star','planet-encounter',c=>tagged(c,name),{size:plus?amount('planet'+i):10,timing:'Контакт на планете'})))
  if(plus){
   add('core-worlds',{size:amount('core')})
   guide.push('Ядро · одна общая стопка. Подготовьте оранжевые жетоны, услуги и выбранный лист амбиций. Карты банка разложите по номерам.')
  }
  if(players===1){
   const hunter=inputs.bot==='90'
   add('ai-deck',{size:plus?6:10,returnTo:'bottom',accept:c=>!plus||c.deckGroup===(hunter?'ИИ 90':'ИИ 91/92')})
   guide.push(plus?(hunter?'ИИ № 90 · пять карт охотника и личная карта соперника.':'ИИ № 91/92 · базовые 1, 2, 6, 7 и 9 плюс личная карта соперника.'):'ИИ · десять карт, сыгранную возвращайте вниз.')
  }
 }else if(is('unfathomable')){
  const plus=has('x1')
  add('myth',{size:plus?amount('myths'):70,accept:c=>!plus||c.deckGroup!=='Персональный миф'})
  add('waypoints',{size:plus?30:20,privatePick:true,returnTo:'hold',finite:true})
  add('damage',{size:plus?11:9,returnTo:'hold'})
  guide.push('В конце хода откройте миф. Путевые точки смотрит только капитан. Оставьте выбранную перед игроками. Повреждение действует до ремонта.')
  if(plus){
   decks.push(extra('nightmares','Кошмары','skull','boons-banes',c=>c.expansion==='x1'&&c.deckGroup==='Кошмары',{size:4,timing:'По эффекту'}))
   guide.push('Отложите персональные мифы. Включите личные испытания по правилам коробки. Подготовьте союзников, замените гранату и звания, обновите хаос и навыки.')
  }
 }else if(is('maximum-apocalypse')){
  guide.push('Соберите находки по списку миссии. Ищите только в стопке цвета тайла. Пустая стопка не пополняется.')
  if(inputs.mission)guide.unshift('Миссия · '+inputs.mission)
  if(has('x5'))guide.push('Пустоши · отдельно подготовьте день и ночь, карты воздействия и находки по миссии.')
  if(has('x8'))guide.push('Сборник уже включает союзников, Судный день, клоунов и гремлинов. Возьмите каждый модуль один раз.')
  colors.forEach((name,i)=>decks.push(extra('find-'+i,name+' · находки','layers','scavenge',c=>tagged(c,name)||mode==='demo'&&game.cards.filter(x=>x.deck==='scavenge'&&x.sample).indexOf(c)%3===i,{finite:true,size:amount('find'+i),timing:'Поиск'})))
 }else if(is('defenders-of-the-wild')){
  const difficulty=Math.min(6,amount('difficulty'))
  add('machines',{pairs:true,difficulty,size:13})
  guide.push('Замените '+difficulty+' обычных карт усиленными с тем же действием. В игре всегда семь карт. После хода каждого игрока откройте одну. После седьмой перемешайте сброс.')
 }else if(is('hogwarts-battle')){
  const year=expansions.filter(x=>game.progression.expansions.includes(x)).length||1
  const stage=inputs.stage||'База',story=stage.startsWith('История'),lesson=stage.startsWith('Урок')
  if(story&&!has('x1')||lesson&&!has('x2'))issue='Отметьте коробку для выбранной истории или урока.'
  if((story||lesson)&&year!==7)issue='Для историй и уроков выберите седьмой год.'
  const first=year===1&&stage==='База'
  add('dark-arts',{size:first?10:amount('dark'),accept:c=>!['x1','x2'].includes(c.expansion)||
   (c.expansion==='x1'?story:lesson)&&c.deckGroup?.split(' ')[0]===stage.split(' ')[0]&&Number(c.deckGroup.split(' ')[1])<=Number(stage.split(' ')[1])})
  guide.push('Год '+year+' · '+stage+'. Положите локации по порядку. Открывайте события по одному в количестве, указанном на текущей локации. Злодеи остаются на поле.')
  if(stage==='История 1')guide.push('Три локации и три испытания по порядку. Добавьте восемь событий. Возьмите четыре существа, двух существ-злодеев и пять случайных злодеев. Волан-де-Морт части 5 идёт вниз.')
  if(stage==='Урок 1')guide.push('Три локации стороной на '+players+' игроков, три испытания и пять новых событий. Три новых злодея, Драко, Крэбб и Гойл, Люциус, Амбридж и четыре случайных противника. Волан-де-Морт части 5 идёт вниз.')
  if(story||lesson)guide.push('Проверьте замены и состав противников по листу выбранной части. Испытания не перемешивайте.')
 }else if(is('pathologic')){
  add('missions',{size:15,finite:true,returnTo:'hold',holdLimit:4,name:'Миссии кварталов'})
  guide.push('Первый Врач открывает две миссии по очереди. Максимум четыре активные. Положите на миссию ресурс по символу вытянувшего Врача. Штаммы и Обречённые остаются у Чумы.')
 }else decks.push(...base)
 // Custom decks and old exports may have additional user-defined ids.
 if(game.deckRecipeIds)for(const d of base)if(!game.deckRecipeIds.includes(d.id)&&!decks.some(x=>x.id===d.id))decks.push(d)
 return {decks,guide,issue,fixedPlayers}
}

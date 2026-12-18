import {btn,ctx,e,gameTools,modal,on} from './common.js'
import {gameName,matchLayout} from './design.js'
import {deckNavigation} from './deck-table.js'
import {matchHeaderDate} from './journal.js'
import {widgetHeaderActions,widgetHeaderStatus} from './table-widgets.js'
import {hasTableWidgets} from '../engine/widget-config.js'
import {modes,motionMode,setMotionMode} from './motion.js'

function controls(game){
 const hasDecks=game.modules.includes('decks')
 if(game.resultMode!=='dungeon-campaign'&&hasDecks&&
  (ctx.page==='decks'||ctx.page==='game'&&game.modules.length===1))return deckNavigation(game)
 const widgets=!hasDecks&&hasTableWidgets(game)
 const report=ctx.page==='journal'||ctx.page==='stats'
 const session=ctx.db.trackers[game.id]
 const actions=game.resultMode==='legend-journal'?btn('legendGuide','Памятка','book'):widgets?widgetHeaderActions(game,session,report):''
 const scoreTracker=game.modules.includes('score-tracker')
 const battle=game.id!=='munchkin'&&scoreTracker&&!game.roleDeal&&session?.battles&&ctx.actions.pickFighter
 const finish=!report&&session&&(widgets?session.widgets&&'finishWidgetTable':scoreTracker&&'finish')
 return {
  date:widgets?'':matchHeaderDate(game),
  status:widgets?widgetHeaderStatus(game,session,report):'',
  actions,
  party:actions+(battle?btn('pickFighter','Бой','star'):''),
  manage:btn('go','Настроить игру','settings','','admin/'+game.id),
  lifecycle:finish?btn(finish,'Завершить партию','trophy'):''
 }
}

function gameLinks(game){
 const campaign=game.resultMode==='dungeon-campaign'
 const section=['journal','stats'].includes(ctx.page)||campaign&&ctx.page==='decks'?ctx.page:'game'
 const layout=matchLayout(game)
 const title=game.resultMode==='legend-journal'?'Летопись':game.resultMode==='cyclades-journal'?'Запись партии':layout==='marble-auction'?'Аукцион':
  game.modules.includes('decks')||layout==='storybook'?'Стол':game.modules.includes('score-tracker')?'Трекер':'Матч'
 const views=campaign?[['game','Кампания','book'],['decks','Исследование','chest']]:[['game',title,'layers']]
 return [...views,['journal','Журнал','book'],['stats','Статистика','chart']].map(([page,label,icon])=>
  btn('go',label,icon,'',page+'/'+game.id,page===section?'aria-current="page"':'')).join('')
}

export function gameBar(game){
 const {status,actions,date=''}=controls(game)
 return `${btn('go','','back','icon game-navigation-home','','aria-label="Мои игры" title="Мои игры" data-home')}<strong class="game-navigation-title">${e(gameName(game))}</strong>
 ${status?`<div class="game-navigation-status">${status}</div>`:''}
 ${date}
 ${actions?`<div class="game-navigation-actions">${actions}</div>`:''}
 <div class="game-navigation-tools" aria-label="Утилиты игры">${gameTools()}</div>
 ${btn('gameSettings','','more','icon game-navigation-settings','','aria-label="Параметры игры" title="Параметры игры" aria-haspopup="dialog"')}`
}

const group=(title,buttons)=>buttons?`<section class="game-menu-group" aria-label="${title}">
 <h3>${title}</h3><div class="game-menu-buttons">${buttons}</div></section>`:''

document.addEventListener('change',ev=>{
 if(ev.target.matches?.('[data-motion-mode]'))setMotionMode(ev.target.value)
})
on({gameSettings:()=>{
 const game=ctx.game,{party,reference,manage,lifecycle,hint}=controls(game)
 const motion=`<label class="motion-choice">Анимации<select data-motion-mode>${Object.entries(modes).map(([id,label])=>
  `<option value="${id}" ${motionMode()===id?'selected':''}>${label}</option>`).join('')}</select>
  <small>Умеренные — только отклик на действия. Настройка общая для всех игр.</small>
  <small class="motion-system">Система ограничивает движение.</small></label>`
 const tools=(reference||'')+gameTools()+(document.fullscreenEnabled?btn('full','Полный экран','expand'):'')+motion
 modal('Параметры игры',`<div class="game-menu" data-game-menu>
  ${group('Разделы игры',gameLinks(game))}
  ${group('Команды партии',party)}
  ${group('Утилиты',tools)}
  ${group('Управление',(manage||'')+btn('siteMenu','Разделы Игростола','grid'))}
  ${lifecycle?`<div class="game-menu-buttons game-menu-lifecycle" role="group" aria-label="Начало и завершение партии">${lifecycle}</div>`:''}
  ${hint?`<p class="game-menu-hint">${hint}</p>`:''}
 </div>`,null,{returnTo:true})
}})

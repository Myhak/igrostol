import {animateEntrance,isPointerActivation} from './motion.js'

// Compare the printed readings across a render, including bulk changes (reset, undo, new location).
const readings={
 logbook:'.deck-table__counter output',
 botanical:'.widget-counter output',
 broadsheet:'.widget-counter output',
 'midnight-cinema':'.cinema-ticket output,.cinema-ticket h2 small',
 storybook:'.storybook-rules output',
 poster:'.poster-total',
 contract:'.contract-total output'
}
export function watchReadings(style){
 const selector=readings[style]
 if(!Object.hasOwn(readings,style)||!isPointerActivation())return ()=>{}
 const nodes=()=>Array.from(document.querySelectorAll?.(selector)||[])
 const before=nodes().map(node=>node.textContent)
 return ()=>{
  nodes().forEach((node,index)=>{
   if(before[index]===undefined||node.textContent===before[index])return
   if(style==='storybook')animateEntrance(node.closest('.widget-counter'),'leaf')
   else if(style==='midnight-cinema')animateEntrance(node,node.matches('small')?'film':'fright')
   else if(style==='contract'){
    animateEntrance(node,'gilt')
    animateEntrance(node.parentElement.querySelector('.signature path'),'write')
   }else if(style==='poster'){
    animateEntrance(node,'imprint')
    animateEntrance(node.parentElement.querySelector('.paw-trail'),'tracks')
   }else{
    animateEntrance(node,'reading')
    if(style==='broadsheet')animateEntrance(document.querySelector('.counter-markers'),'shadow')
    if(style==='botanical')animateEntrance(document.querySelector('.machine-wheel'),'turn')
   }
  })
 }
}

export function printMotion(style,fromPointer){
 const apply=(selector,kind)=>animateEntrance(document.querySelector(selector),kind,fromPointer)
 switch(style){
  case 'frost':
   apply('.rime','shed')
   apply('.snow-dust','drift')
   break
  case 'western':
   apply('.torn-copy','tear')
   apply('.deck-print','pin')
   break
  case 'survival':
   apply('.deck-print','unfold')
   apply('.deck-table__stamp','imprint')
   break
  case 'quarantine':
   apply('.deck-table__content h1','ink')
   apply('.pulse-trace path','write')
   break
  case 'logbook':
   apply('.deck-print','leaf')
   apply('.compass','bearing')
   break
  case 'botanical':
   apply('.machine-wheel','turn')
   apply('.fern','sprout')
   break
  case 'broadsheet':
   apply('.deck-table__content h1','ink')
   apply('.deck-table__engraving','print')
   apply('.quill','quill')
   break
 }
}

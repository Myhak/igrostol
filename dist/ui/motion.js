const preference=globalThis.matchMedia?.('(prefers-reduced-motion: no-preference)')
const running=new Map()
const easing='cubic-bezier(0.22, 1, 0.36, 1)'
const entrances={
 heading:{duration:180,from:{opacity:.78,translate:'0 4px'},to:{opacity:1,translate:'0 0'}},
 dialog:{duration:220,from:{opacity:.8,translate:'0 7px',filter:'blur(1px)'},to:{opacity:1,translate:'0 0',filter:'blur(0px)'}},
 card:{duration:210,from:{opacity:.74,translate:'0 6px'},to:{opacity:1,translate:'0 0'}},
 feedback:{duration:150,from:{opacity:.75,translate:'0 3px'},to:{opacity:1,translate:'0 0'}}
}

let pointerActivation=false

function stopMotion(){
 for(const animation of running.values())animation.cancel()
 running.clear()
}

document.addEventListener('click',event=>{pointerActivation=event.detail>0},true)
document.addEventListener('keydown',()=>{
 pointerActivation=false
 stopMotion()
},true)
preference?.addEventListener?.('change',()=>{if(!preference.matches)stopMotion()})

export const isPointerActivation=()=>pointerActivation

export function animateEntrance(element,kind,fromPointer=pointerActivation){
 if(!fromPointer||!pointerActivation||!preference?.matches||!element?.animate)return
 const {duration,from,to}=entrances[kind]
 running.get(element)?.cancel()
 const animation=element.animate([from,to],{duration,easing})
 running.set(element,animation)
 animation.onfinish=animation.oncancel=()=>{
  if(running.get(element)===animation)running.delete(element)
 }
}

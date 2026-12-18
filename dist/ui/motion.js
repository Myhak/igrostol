const preference=globalThis.matchMedia?.('(prefers-reduced-motion: no-preference)')
const running=new Map()
const easing='cubic-bezier(.36,.06,.36,1)'
const fracture=side=>({
 duration:780,
 frames:[
  {opacity:1,scale:1.04},
  {opacity:1,translate:'0 0',offset:.27},
  {opacity:1,translate:side*8+'px 0',rotate:side*9+'deg',offset:.67},
  {opacity:0,translate:side*25+'px 16px',rotate:side*24+'deg'}
 ]
})
const key='igrostol-motion'
export const modes={full:'Полные',moderate:'Умеренные',off:'Выключены'}
let mode='full'
try{
 const saved=globalThis.localStorage?.getItem(key)
 if(Object.hasOwn(modes,saved))mode=saved
}catch{ /* Storage can be blocked in a private browser. */ }
document.documentElement.setAttribute('data-motion',mode)
export const motionMode=()=>mode
export function setMotionMode(value){
 if(!Object.hasOwn(modes,value))return
 stopMotion()
 mode=value
 document.documentElement.setAttribute('data-motion',mode)
 try{globalThis.localStorage?.setItem(key,value)}catch{ /* Keep the choice in this tab. */ }
}
const entrances={
 bookTurn:{duration:760,frames:[{transform:'rotateY(-38deg)',opacity:.46},{transform:'rotateY(0)',opacity:1}]},
 openBook:{duration:920,frames:[{clipPath:'inset(0 46%)',opacity:.45},{clipPath:'inset(0 13%)',offset:.42},{clipPath:'inset(-5%)',opacity:1}]},
 shed:{duration:940,frames:[{opacity:0,translate:'0 -8px'},{opacity:1,offset:.12},{opacity:.88,offset:.45},{opacity:0,translate:'9px 95px'}]},
 drift:{duration:1100,frames:[{opacity:0,translate:'-12% 0'},{opacity:.88,offset:.3},{opacity:0,translate:'28% 28px'}]},
 tear:{duration:730,frames:[{opacity:1,rotate:'0deg',translate:'0 0'},{opacity:1,rotate:'-7deg',offset:.27},{opacity:0,rotate:'-16deg',translate:'-23% 60%'}]},
 pin:{duration:760,frames:[{scale:.93,rotate:'4deg'},{scale:1.02,rotate:'-1deg',offset:.73},{scale:1,rotate:'0deg'}]},
 unfold:{duration:760,frames:[{clipPath:'inset(-5% 34%)',scale:'.96 1'},{clipPath:'inset(-5% 17%)',offset:.5},{clipPath:'inset(-18%)',scale:1}]},
 ink:{duration:780,frames:[{opacity:.28,filter:'blur(3px)'},{opacity:1,filter:'blur(0px)'}]},
 leaf:{duration:680,frames:[{transform:'perspective(700px) rotateY(-26deg)',opacity:.6},{transform:'perspective(700px) rotateY(0)',opacity:1}]},
 bearing:{duration:880,frames:[{rotate:'-35deg'},{rotate:'18deg'},{rotate:'-7deg'},{rotate:'0deg'}]},
 turn:{duration:780,from:{rotate:'-105deg'},to:{rotate:'0deg'}},
 sprout:{duration:820,from:{scale:'.45 .3',rotate:'18deg'},to:{scale:1,rotate:'0deg'}},
 quill:{duration:860,frames:[{translate:'-12px 0',rotate:'-4deg'},{rotate:'12deg'},{rotate:'-9deg'},{rotate:'5deg'},{translate:'0 0',rotate:'0deg'}]},
 reading:{duration:560,frames:[{opacity:.6,translate:'0 -5px'},{scale:1.14},{scale:1,translate:'0 0',opacity:1}]},
 shadow:{duration:760,frames:[{filter:'none'},{filter:'drop-shadow(0 0 7px #c389ff)'},{filter:'none'}]},
 film:{duration:690,frames:[{translate:'0 -9px',opacity:.28},{translate:'0 5px',filter:'blur(2px)'},{translate:'0 -2px'},{translate:'0 0',opacity:1,filter:'none'}]},
 fright:{duration:610,frames:[{scale:1},{scale:1.16,rotate:'4deg',color:'#9b241a'},{scale:1,rotate:'0deg'}]},
 write:{duration:860,from:{strokeDashoffset:1},to:{strokeDashoffset:0}},
 gilt:{duration:950,frames:[{filter:'none'},{filter:'drop-shadow(0 0 7px #e2960a)',scale:1.12},{filter:'none',scale:1}]},
 imprint:{duration:690,frames:[{opacity:.32,scale:1.24,rotate:'-5deg'},{scale:.95,offset:.63},{opacity:1,scale:1,rotate:'0deg'}]},
 tracks:{duration:900,frames:[{clipPath:'inset(0 100% 0 0)'},{clipPath:'inset(0 0 0 0)'}]},
 banner:{duration:790,frames:[{clipPath:'inset(0 0 92%)'},{clipPath:'inset(0 0 0)',offset:.75},{clipPath:'inset(-10%)'}]},
 place:{duration:580,frames:[{translate:'0 -8px',rotate:'-10deg',scale:1.1},{translate:'0 2px',offset:.62},{translate:'0 0',rotate:'0deg',scale:1}]},
 scan:{duration:730,from:{opacity:.55,translate:'0 -6px'},to:{opacity:1,translate:'0 0'}},
 sweep:{duration:730,frames:[{top:'0%',opacity:0},{opacity:1,offset:.17},{top:'100%',opacity:0}]},
 reveal:{duration:790,frames:[{opacity:.25,clipPath:'inset(0 0 90%)'},{opacity:.5,clipPath:'inset(0 0 85%)',offset:.32},{opacity:1,clipPath:'inset(-8px)'}]},
 signal:{duration:760,frames:[{opacity:.18,translate:'0 -5px'},{opacity:.35,offset:.36},{opacity:1,translate:'0 0'}]},
 breakLeft:fracture(-1),
 breakRight:fracture(1),
 page:{duration:640,from:{opacity:.78,translate:'-7px 0',rotate:'-.6deg'},to:{opacity:1,translate:'0 0',rotate:'0deg'}},
 print:{duration:630,from:{opacity:.72,scale:.98},to:{opacity:1,scale:1}},
 seal:{duration:650,from:{opacity:.4,scale:1.28,rotate:'-6deg'},to:{opacity:1,scale:1,rotate:'0deg'}},
 fighter:{duration:680,from:{opacity:.65,translate:'-12px 0',scale:.97},to:{opacity:1,translate:'0 0',scale:1}},
 laurel:{duration:900,from:{opacity:.7,translate:'0 5px'},to:{opacity:1,translate:'0 0'}},
 crown:{duration:680,frames:[{translate:'0 0'},{translate:'0 -11px',rotate:'-12deg',filter:'drop-shadow(0 0 8px #fcba26) brightness(1.45)',offset:.43},{translate:'0 0',rotate:'0deg'}]},
 file:{duration:850,from:{opacity:.3,translate:'0 -24px',rotate:'-1deg'},to:{opacity:1,translate:'0 0',rotate:'0deg'}},
 heading:{duration:450,from:{opacity:.78,translate:'0 6px'},to:{opacity:1,translate:'0 0'}},
 dialog:{duration:390,from:{opacity:.68,translate:'0 10px'},to:{opacity:1,translate:'0 0'}},
 card:{duration:640,from:{opacity:.74,translate:'0 6px'},to:{opacity:1,translate:'0 0'}},
 feedback:{duration:370,from:{opacity:.65,translate:'0 5px'},to:{opacity:1,translate:'0 0'}}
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
 if(mode==='off'||!fromPointer||!pointerActivation||!preference?.matches||!element?.animate)return
 const {duration,from,to,frames}=entrances[kind]
 running.get(element)?.cancel()
 const animation=element.animate(frames||[from,to],{duration,easing})
 running.set(element,animation)
 animation.onfinish=animation.oncancel=()=>{
  if(running.get(element)===animation)running.delete(element)
 }
}

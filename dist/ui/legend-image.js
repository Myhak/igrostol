import {fmt,notify} from './common.js'

async function illustration(path){
 const img=new Image()
 img.src='./assets/'+path+'.svg'
 await img.decode()
 return img
}
export async function heroImage(entry,index,share){
 const p=entry.players[index]
 const [scene,crest]=await Promise.all([illustration('plates/legend'),illustration('legend/'+p.crest),document.fonts.ready])
 const canvas=document.createElement('canvas'),c=canvas.getContext('2d')
 canvas.width=1080;canvas.height=1480
 const gold='#efc57c',paper='#f7e9c9'
 c.fillStyle='#101e31';c.fillRect(0,0,1080,1480)
 c.drawImage(scene,22,22,1036,414)
 c.strokeStyle=gold;c.lineWidth=3
 for(const x of [13,22])c.strokeRect(x,x,1080-2*x,1480-2*x)
 c.drawImage(crest,443,335,194,194)
 function line(text,y,size,color=paper,x=540,align='center',width=950){
  c.textAlign=align;c.fillStyle=color
  c.font='bold '+size+'px '+(size>=52?'"Cormorant SC", serif':'"PT Sans", sans-serif')
  c.fillText(text,x,y,width)
 }
 line(p.hero||p.name,590,76,gold)
 line([p.hero&&p.name,p.origin,p.goal,p.destiny].filter(Boolean).join('  ·  '),643,36)
 line((p.win?'Победа   ✦   ':'')+'Очки судьбы   '+p.total,743,62,gold)
 entry.labels.slice(0,10).forEach((label,j)=>{
  const x=j<5?92:586,y=830+(j%5)*56
  line(label,y,33,paper,x,'left',320)
  line(p.points[j],y,36,gold,x+400,'right',80)
 })
 c.fillStyle=gold;c.fillRect(92,1096,896,2)
 const prose=(p.epilogue||[p.allies,p.foes].filter(Boolean).join(' · ')||'').trim()
 c.font='bold 34px "PT Sans", sans-serif'
 const lines=[]
 let row=''
 for(const char of prose.replace(/\s+/gu,' ')){
  if(c.measureText(row+char).width>896){
   const cut=row.lastIndexOf(' ')
   lines.push(cut>0?row.slice(0,cut):row)
   row=cut>0?row.slice(cut+1):''
  }
  row+=char
 }
 lines.push(row)
 lines.slice(0,4).forEach((s,j)=>line(j===3&&lines.length>4?s+'…':s,1160+46*j,34))
 line('Дорога приключений',1380,54,gold)
 line(entry.boxes.join(' · ')+'   ✦   '+fmt(entry.date),1430,30)
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
 if(!blob)throw Error('Не удалось создать изображение')
 const file=new File([blob],'legend-'+entry.date+'-'+(index+1)+'.png',{type:'image/png'})
 if(share&&navigator.canShare?.({files:[file]})){
  try{return await navigator.share({files:[file],title:p.hero||p.name})}
  catch(err){if(err.name==='AbortError')return}
 }
 const a=document.createElement('a')
 a.href=URL.createObjectURL(file);a.download=file.name;a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),60000)
 if(share)notify('Отправка недоступна в этом браузере. Карточка скачана.')
}

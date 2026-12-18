export async function compress(file){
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

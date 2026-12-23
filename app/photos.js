import {trackURL} from './ambience.js'
const $=id=>document.getElementById(id)
const editor=$('editor'),grid=$('grid'),input=$('files')
const LIMIT=30
async function shrink(file){
 const objectURL=URL.createObjectURL(file)
 try{
  const img=new Image();img.src=objectURL;await img.decode()
  if(!img.naturalWidth||!img.naturalHeight)throw Error('decode')
  const c=document.createElement('canvas')
  const factor=Math.min(1,1440/Math.max(img.naturalWidth,img.naturalHeight))
  c.width=Math.max(1,Math.round(img.naturalWidth*factor));c.height=Math.max(1,Math.round(img.naturalHeight*factor))
  const ctx=c.getContext('2d',{alpha:false});ctx.fillStyle='#fff5e5';ctx.fillRect(0,0,c.width,c.height)
  ctx.imageSmoothingQuality='high'
  ctx.drawImage(img,0,0,c.width,c.height)
  let url=c.toDataURL('image/jpeg',.87)
  if(url.length>650000)url=c.toDataURL('image/jpeg',.74)
  if(url.length<32)throw Error('encode')
  return {url,w:c.width,h:c.height}
 }finally{URL.revokeObjectURL(objectURL)}
}
function localStore(photos){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('twinkle-personal-tree',1)
  req.onblocked=req.onerror=()=>reject(req.error)
  req.onupgradeneeded=()=>req.result.createObjectStore('photos')
  req.onsuccess=()=>{
   const db=req.result
   const tx=db.transaction('photos',photos?'readwrite':'readonly'),s=tx.objectStore('photos')
   const r=photos?(photos.length?s.put(photos,'mine'):s.delete('mine')):s.get('mine')
   tx.oncomplete=()=>{db.close();resolve(r.result)}
   tx.onabort=tx.onerror=()=>{db.close();reject(tx.error)}
  }
 })
}
export function setupPhotos({onChange,toast,template,embedded}){
 let current=embedded,draft=[],busy=false,batch=0
 const remember=location.protocol==='https:'&&!embedded.length
 function show(){
  onChange(current)
  document.body.classList.toggle('personal',!!current.length)
  $('photos').classList.toggle('gold',!current.length)
  $('photos').querySelector('span').textContent=current.length?'管理照片':'添加照片'
  $('save').hidden=!current.length
 }
 show()
 if(remember)localStore().then(list=>{
  if(list?.length && !editor.open && !current.length && !batch){
   current=list.slice(0,LIMIT);show()
  }
 }).catch(()=>{})
 function render(){
  const n=draft.length
  $('count').textContent=n+' / '+LIMIT
  $('empty').hidden=n>0
  $('grid').hidden=!n
  $('clear').hidden=!n
  $('privacy').textContent=remember?'默认保存在本机，分享时才上传':'生成分享前，照片仅保存在本机'
  $('apply').hidden=!n&&!current.length
  $('apply').textContent=!n?'恢复首页圣诞树':current.length?'保存修改':'点亮圣诞树'
  $('more').hidden=!n||n>=LIMIT
  editor.querySelector('.dialogActions').hidden=!n&&!current.length
  grid.replaceChildren()
  draft.forEach((photo,i)=>{
   const cell=document.createElement('div');cell.className='tile'
   const img=new Image();img.src=photo.url;img.alt='照片 '+(i+1)
   const del=document.createElement('button');del.setAttribute('aria-label','移除照片 '+(i+1));del.innerHTML='<svg><use href="#i-close"/></svg>'
   del.onclick=()=>{if(!busy){draft.splice(i,1);render()}}
   cell.append(img,del);grid.append(cell)
  })
  if(n>0&&n<LIMIT){
   const add=document.createElement('button')
   add.className='tile add';add.innerHTML='<svg><use href="#i-plus"/></svg>';add.setAttribute('aria-label','增加照片')
   add.onclick=choose;grid.append(add)
  }
 }
 function open(){
  if(editor.open)return
  draft=current.slice();render();editor.showModal()
 }
 function choose(){if(!busy)input.click()}
 function loading(v){
  busy=v;editor.querySelectorAll('button:not(.close)').forEach(b=>b.disabled=v)
 }
 async function addFiles(files){
  if(busy||!files.length)return
  open()
  const id=++batch, list=Array.from(files)
  loading(true)
  let limit=0,bad=0,added=0
  for(let i=0;i<list.length;i++){
   if(draft.length>=LIMIT){limit=list.length-i;break}
   $('privacy').textContent='正在处理照片 '+(i+1)+' / '+Math.min(list.length,LIMIT)
   try{
    const photo=await shrink(list[i])
    if(id!==batch)return
    draft.push(photo);added++
   }catch{if(id!==batch)return;bad++}
  }
  render();loading(false)
  if(bad||limit)$('privacy').textContent=[bad?bad+' 张无法读取，请尝试 JPG 或 PNG':'',limit?'最多 30 张，已跳过 '+limit+' 张':''].filter(Boolean).join('。')
  if(added)grid.scrollTop=grid.scrollHeight
 }
 $('photos').onclick=open
 $('choose').onclick=$('more').onclick=choose
 input.onchange=()=>{const list=Array.from(input.files);input.value='';addFiles(list)}
 $('clear').onclick=()=>{draft=[];render()}
 editor.addEventListener('close',()=>{batch++;draft=[];grid.replaceChildren();loading(false)})
 $('apply').onclick=()=>{
  if(busy)return
  current=draft.slice();editor.close();show()
  if(remember)localStore(current).catch(()=>toast('无法保存在此浏览器中，可以下载 HTML 文件留存。'))
  if(current.length)toast('已点亮 '+current.length+' 张照片，点「分享」生成链接')
  else toast('已恢复首页圣诞树')
 }
 const canDrop=e=>Array.from(e.dataTransfer.types).includes('Files')
 window.addEventListener('dragover',e=>{
  if(!canDrop(e))return
  e.preventDefault()
  if(!document.querySelector('dialog[open]'))$('drop').hidden=false
 })
 window.addEventListener('dragleave',e=>{if(!e.relatedTarget)$('drop').hidden=true})
 window.addEventListener('drop',e=>{
  if(!canDrop(e))return
  e.preventDefault();$('drop').hidden=true
  if(!document.querySelector('dialog[open]')||editor.open)addFiles(e.dataTransfer.files)
 })
 $('save').onclick=()=>{$('howMany').textContent=current.length;$('exporter').showModal()}
 $('download').onclick=async()=>{
  const saveButton=$('download')
  const label=saveButton.innerHTML
  let track=$('soundtrack').getAttribute('src')||''
  const dialog=$('exporter')
  const controller=new AbortController()
  const cancel=()=>controller.abort()
  const timer=setTimeout(cancel,45000)
  dialog.addEventListener('close',cancel,{once:true})
  saveButton.disabled=true
  try{
   if(!track.startsWith('data:audio/')){
    saveButton.textContent='正在打包照片和音乐…'
    const res=await fetch(trackURL,{signal:controller.signal})
    if(!res.ok||!res.headers.get('Content-Type')?.includes('audio/'))throw Error()
    const sound=await res.blob()
    track=await new Promise((resolve,reject)=>{
     const r=new FileReader()
     r.onload=()=>resolve(r.result)
     r.onerror=reject
     r.readAsDataURL(sound)
    })
   }
  }catch{
   track=''
   if(dialog.open)toast('已保存照片，音乐将在联网后播放。')
  }finally{
   clearTimeout(timer)
   dialog.removeEventListener('close',cancel)
   saveButton.innerHTML=label
   saveButton.disabled=false
  }
  if(!dialog.open)return
  // Embed both orientations for a standalone, rotating offline album.
  let exportTemplate=template
  if(location.protocol!=='file:'){
   saveButton.disabled=true;saveButton.textContent='正在装入城堡和小伙伴…'
   try{
    const paths=[...new Set(template.match(/\/scenery\/[a-z]+\.webp/g)||[])]
    await Promise.all(paths.map(async path=>{
     const response=await fetch(path,{signal:window.AbortSignal?.timeout?.(45000)})
     if(!response.ok)throw Error()
     const blob=await response.blob()
     if(!blob.type.startsWith('image/'))throw Error()
     const data=await new Promise((resolve,reject)=>{
      const reader=new FileReader()
      reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob)
     })
     exportTemplate=exportTemplate.split(path).join(data)
    }))
   }catch{
    saveButton.textContent='未能下载场景，点此重试';saveButton.disabled=false;return
   }
   saveButton.innerHTML=label;saveButton.disabled=false
   if(!dialog.open)return
  }
  const embeddedTrack=track?exportTemplate.replace('<audio id="soundtrack" ',()=>'<audio id="soundtrack" src="'+track+'" '):exportTemplate
  const start='<script id="collection" type="application/json">'
  const i=embeddedTrack.indexOf(start)+start.length,j=embeddedTrack.indexOf('</script>',i)
  const json=JSON.stringify(current).replace(/</g,'\\u003c')
  const blob=new Blob([embeddedTrack.slice(0,i),json,embeddedTrack.slice(j)],{type:'text/html;charset=utf-8'})
  const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download='我的圣诞树.html'
  document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),60000)
  $('exporter').close()
 }
}

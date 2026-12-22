import qrcode from 'qrcode-generator'
import {packPhotos,upload,shareLink,openAlbum,revoke,base} from './album.js'
const $=id=>document.getElementById(id)
const dialog=$('sharing')
const shared=new URLSearchParams(location.search)
export const guest=shared.has('tree')
export async function loadGuest(display){
 document.body.classList.add('guest')
 $('photos').hidden=true
 $('startOwn').hidden=false
 $('startOwn').onclick=()=>location.assign(base+'/')
 $('retry').onclick=()=>location.reload()
 $('opening').hidden=false
 document.title='送给你的圣诞树 · Merry Christmas'
 try{
  const photos=await openAlbum(window.treeRequest)
  display(photos)
  document.body.classList.add('ready')
 }catch(e){
  $('linkError').hidden=false
  $('reason').textContent=/[\u4e00-\u9fff]/.test(e.message)?e.message:'网络连接失败，请重新加载。'
  if(window.treeRequest?.valid){
   const button=$('copyGuest'),input=$('guestUrl')
   button.hidden=false
   button.onclick=async()=>{
    const url=shareLink(window.treeRequest)
    try{
     await navigator.clipboard.writeText(url)
     button.textContent='链接已复制'
    }catch{
     input.value=url;input.hidden=false;input.focus();input.select()
     button.textContent='请长按下方链接复制'
    }
   }
  }
 }finally{
  if(window.treeRequest){
   clearTimeout(window.treeRequest.hint)
   delete window.treeRequest.result
  }
  $('opening').hidden=true
 }
}
const prefix='twinkle:share:'
const when=ms=>new Date(ms).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false})
function qrCode(link){
 const code=qrcode(0,'M')
 code.addData(link,'Byte');code.make()
 const count=code.getModuleCount(),c=document.createElement('canvas'),unit=13
 c.width=c.height=(count+8)*unit
 const ctx=c.getContext('2d')
 ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle='#250e1c'
 for(let i=0;i<count;i++)for(let j=0;j<count;j++){
  if(code.isDark(i,j))ctx.fillRect((j+4)*unit,(i+4)*unit,unit,unit)
 }
 return c.toDataURL('image/png')
}
export function setupSharing(){
 let list=[],selected=null,busy=false
 const records=new Map()
 function sync(){
  try{
   for(const k of Object.keys(localStorage).filter(k=>k.startsWith(prefix))){
    const r=JSON.parse(localStorage.getItem(k))
    if(r?.expires*1000<=Date.now()){localStorage.removeItem(k);records.delete(r.id)}
    else if(r&&k===prefix+r.id)records.set(r.id,r)
   }
  }catch{}
  for(const [id,r] of records)if(r.expires*1000<=Date.now())records.delete(id)
  $('share').hidden=!(list.length||records.size)
  $('share').querySelector('span').textContent=list.length?'分享':'分享记录'
 }
 function status(text=''){$('shareStatus').hidden=!text;$('shareStatus').textContent=text}
 function pending(value){
  busy=value
  dialog.querySelectorAll('button,select').forEach(b=>b.disabled=value)
 }
 function confirm(value){
  $('linkOptions').hidden=value;$('confirmBox').hidden=!value
  if(value)requestAnimationFrame(()=>$('confirmRevoke').scrollIntoView({block:'nearest'}))
 }
 function detail(record){
  selected=record;status()
  $('shareTitle').textContent='把圣诞树送给朋友'
  $('published').hidden=false;$('compose').hidden=$('history').hidden=true
  const url=shareLink(record)
  $('shareUrl').value=url;$('qrImage').src=qrCode(url)
  $('expires').textContent=record.count+' 张照片 · '+when(record.expires*1000)+' 到期'
  $('systemShare').hidden=!navigator.share
  confirm(false);dialog.scrollTop=0
 }
 function home(){
  selected=null;sync();status()
  $('shareTitle').textContent='分享圣诞树'
  $('published').hidden=true;$('compose').hidden=!list.length
  $('history').hidden=!records.size
  $('shareIntro').textContent='分享当前的 '+list.length+' 张照片，修改作品后，旧链接仍显示原来的照片。'
  $('sampleStack').replaceChildren(...list.slice(0,3).map(p=>{const img=new Image();img.src=p.url;return img}))
  $('records').replaceChildren()
  for(const r of [...records.values()].sort((a,b)=>b.created-a.created)){
   const btn=document.createElement('button')
   btn.textContent=when(r.created)+' · '+r.count+' 张照片'
   btn.insertAdjacentHTML('beforeend','<svg><use href="#i-arrow"/></svg>')
   btn.onclick=()=>detail(r);$('records').append(btn)
  }
  dialog.scrollTop=0
 }
 $('share').onclick=()=>{home();dialog.showModal()}
 $('backToList').onclick=home
 dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault()})
 $('publish').onclick=async()=>{
  if(busy||!list.length)return
  pending(true)
  let record=null
  try{
   const packet=await packPhotos(list,+$('lifetime').value,status)
   record=packet.record
   try{localStorage.setItem(prefix+record.id,JSON.stringify(record))}catch{}
   await upload(packet,status)
   records.set(record.id,record)
   detail(record)
   try{localStorage.setItem(prefix+record.id,JSON.stringify(record))}
   catch{status('浏览器无法保存分享记录，请在关闭网页前复制链接。')}
  }catch(e){
   if(record){
    try{
     await revoke(record)
     localStorage.removeItem(prefix+record.id)
    }catch{
     records.set(record.id,record)
    }
   }
   status(/[\u4e00-\u9fff]/.test(e.message)?e.message:'生成失败，请稍后重试。')
  }finally{pending(false)}
 }
 $('shareUrl').onclick=e=>e.target.select()
 $('copyLink').onclick=async()=>{
  try{await navigator.clipboard.writeText($('shareUrl').value);status('已复制，可粘贴给朋友。')}
  catch{
   $('shareUrl').focus();$('shareUrl').select()
   let done=false
   try{done=document.execCommand('copy')}catch{}
   status(done?'链接已复制。':'请长按已选中的链接进行复制。')
  }
 }
 $('saveQr').onclick=()=>{
  const link=document.createElement('a')
  link.href=$('qrImage').src;link.download='我的圣诞树二维码.png'
  document.body.append(link);link.click();link.remove()
  status('也可以长按二维码图片保存。')
 }
 $('systemShare').onclick=async()=>{
  try{await navigator.share({title:'送给你的圣诞树',url:$('shareUrl').value})}
  catch(e){if(e.name!=='AbortError')status('请复制完整链接发给朋友。')}
 }
 $('keep').onclick=()=>confirm(false)
 $('revoke').onclick=()=>{status();confirm(true)}
 $('confirmRevoke').onclick=async()=>{
  if(busy||!selected)return
  pending(true)
  try{
   await revoke(selected);records.delete(selected.id)
   try{localStorage.removeItem(prefix+selected.id)}catch{}
   home();status('分享已撤销，原链接和二维码已失效。')
  }catch{status('未能撤销，请检查网络后重试。')}
  finally{pending(false)}
 }
 window.addEventListener('storage',e=>{
  if(!e.key?.startsWith(prefix))return
  if(!e.newValue)records.delete(e.key.slice(prefix.length))
  sync()
 })
 return value=>{list=value;sync()}
}

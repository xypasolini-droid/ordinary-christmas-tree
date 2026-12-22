// Only the encrypted photo pack is sent to the worker. Decryption keys are URL fragments.
// The independent owner credential never appears in a share URL or in the QR code.
export const base=location.protocol==='file:'?LIVE_ORIGIN:location.origin
const to64=bytes=>{
 let out=''
 for(let i=0;i<bytes.length;i+=16384)out+=String.fromCharCode(...bytes.subarray(i,i+16384))
 return btoa(out)
}
const from64=s=>{
 const bin=atob(s.replace(/-/g,'+').replace(/_/g,'/'))
 const arr=new Uint8Array(bin.length)
 for(let i=0;i<bin.length;i++)arr[i]=bin.charCodeAt(i)
 return arr
}
const url64=bytes=>to64(bytes).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')
const random=n=>crypto.getRandomValues(new Uint8Array(n))
const toBytes=s=>new TextEncoder().encode(s)
const params=(iv,id)=>({name:'AES-GCM',iv,additionalData:toBytes('twinkle-v1/'+id)})
const keyFor=(bytes,usage)=>crypto.subtle.importKey('raw',bytes,{name:'AES-GCM'},false,[usage])
// People using the original public site can still share the more accessible URL.
const shareOrigin=base==='https://twinkle-christmas-tree.seatlink-lab-c2af1e.workers.dev'?LIVE_ORIGIN:base
export const shareLink=r=>shareOrigin+'/?tree='+r.id+'#'+r.key
const endpoint=id=>base+'/api/trees/'+id
const budget=3460000
async function jpeg(photo,max){
 const original=from64(photo.url.split(',')[1])
 if(original.length<=max)return original
 const img=new Image()
 img.src=photo.url;await img.decode()
 const c=document.createElement('canvas'),ctx=c.getContext('2d',{alpha:false})
 for(const [edge,q] of [[1280,.82],[1080,.76],[900,.7],[720,.65],[560,.58],[400,.55],[320,.48]]){
  const k=Math.min(1,edge/Math.max(img.naturalWidth,img.naturalHeight))
  c.width=Math.max(1,Math.round(img.naturalWidth*k));c.height=Math.max(1,Math.round(img.naturalHeight*k))
  ctx.imageSmoothingQuality='high';ctx.drawImage(img,0,0,c.width,c.height)
  const data=from64(c.toDataURL('image/jpeg',q).split(',')[1])
  if(data.length<=max)return data
 }
 throw Error('照片体积太大，请减少几张后重试。')
}
export async function packPhotos(photos,days,onProgress){
 if(!crypto.subtle)throw Error('请在支持加密的浏览器中打开在线版。')
 const id=url64(random(16)),owner=url64(random(32)),secret=random(32),iv=random(12)
 const perPhoto=Math.min(490000,Math.floor(budget/photos.length))
 const data=[]
 for(let i=0;i<photos.length;i++){
  onProgress('正在整理照片 '+(i+1)+' / '+photos.length)
  data.push(await jpeg(photos[i],perPhoto))
  if(i%3===2)await new Promise(r=>setTimeout(r,1))
 }
 const header=new Uint8Array(1+4*data.length)
 header[0]=data.length
 data.forEach((bytes,i)=>new DataView(header.buffer).setUint32(1+4*i,bytes.length))
 const plain=await new Blob([header,...data]).arrayBuffer()
 const encrypted=await crypto.subtle.encrypt(params(iv,id),await keyFor(secret,'encrypt'),plain)
 const bytes=new Uint8Array(iv.length+encrypted.byteLength)
 bytes.set(iv);bytes.set(new Uint8Array(encrypted),12)
 const record={id,owner,key:url64(secret),count:photos.length,created:Date.now(),expires:Math.floor(Date.now()/1000)+86400*days}
 return {record,body:to64(bytes),days}
}
export async function upload({record,body,days},progress){
 const xhr=new XMLHttpRequest()
 return new Promise((resolve,reject)=>{
  xhr.open('POST',endpoint(record.id)+'?days='+days)
  xhr.setRequestHeader('X-Tree-Owner',record.owner);xhr.setRequestHeader('Content-Type','application/octet-stream')
  xhr.timeout=120000
  xhr.upload.onprogress=e=>{if(e.lengthComputable)progress(e.loaded===e.total?'正在生成二维码…':'正在上传 '+Math.floor(100*e.loaded/e.total)+'%')}
  xhr.onerror=xhr.ontimeout=()=>reject(Error('未能确认分享结果，请检查网络后重试。'))
  xhr.onload=()=>{
   if(xhr.status===201){
    try{
     const result=JSON.parse(xhr.responseText)
     if(result.id===record.id&&Number.isSafeInteger(result.expires)){
      record.expires=result.expires;resolve(record);return
     }
    }catch{}
   }
   const msgs={429:'刚刚生成的分享较多，请等一分钟再试。',507:'分享空间已满，请先撤销不用的链接。',413:'图片较大，请减少照片后重试。'}
   reject(Error(msgs[xhr.status]||'暂时无法生成链接，请稍后再试。'))
  }
  xhr.send(body)
 })
}
export async function revoke(record){
 const res=await fetch(endpoint(record.id),{method:'DELETE',headers:{'X-Tree-Owner':record.owner},credentials:'omit'})
 if(!res.ok||!(await res.json()).removed)throw Error('撤销失败，请稍后再试。')
}
export async function openAlbum({id,key,valid,progress,result}){
 if(!valid)throw Error('链接可能在转发时被截断了。请重新识别原二维码，或复制完整链接，包括 # 后面的部分。')
 if(!result)throw Error('请复制完整链接，用 Safari 或 Chrome 浏览器打开。')
 const {payload,error}=await result
 if(error)throw Error(error)
 try{
  progress('正在打开照片…')
  const bytes=from64(payload)
  const raw=await crypto.subtle.decrypt(params(bytes.subarray(0,12),id),await keyFor(from64(key),'decrypt'),bytes.subarray(12))
  const view=new DataView(raw),count=view.getUint8(0)
  if(!count||count>30)throw Error()
  let offset=1+count*4
  const photos=[]
  for(let i=0;i<count;i++){
   const len=view.getUint32(1+4*i)
   if(len<10||len>500000||view.getUint16(offset)!==0xffd8)throw Error()
   const url='data:image/jpeg;base64,'+to64(new Uint8Array(raw,offset,len))
   offset+=len
   progress('正在点亮照片 '+(i+1)+' / '+count)
   const img=new Image()
   await new Promise((resolve,reject)=>{
    img.onload=resolve;img.onerror=reject;img.src=url
   })
   if(!img.naturalWidth||Math.max(img.naturalWidth,img.naturalHeight)>1440)throw Error()
   photos.push({url,w:img.naturalWidth,h:img.naturalHeight})
  }
  if(offset!==raw.byteLength)throw Error()
  return photos
 }catch{throw Error('无法打开这份作品，请向朋友索取完整链接或重新扫码。')}
}

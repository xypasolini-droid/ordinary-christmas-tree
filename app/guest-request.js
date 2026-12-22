// This small script runs before the animation bundle arrives. Nothing after
// the # is sent over the network. Allow extra tags added by messaging apps.
;(function(){
 const search=new URLSearchParams(location.search)
 if(!search.has('tree'))return
 const id=search.get('tree'),key=location.hash.slice(1).split(/[?#&]/)[0]
 const valid=/^[A-Za-z0-9_-]{22}$/.test(id)&&/^[A-Za-z0-9_-]{43}$/.test(key)
 const progress=text=>{
  const el=document.getElementById('openingText')
  if(el)el.textContent=text
 }
 const state=window.treeRequest={valid,id,key,progress}
 const message='网络连接中断。请切换 Wi-Fi 或移动网络后重试，也可以复制完整链接到手机浏览器打开。'
 function download(attempt){
  return new Promise(resolve=>{
   const req=new XMLHttpRequest()
   req.open('GET','/api/trees/'+id)
   let idle
   // Let slow transfers continue for as long as the browser receives data.
   const reset=()=>{
    clearTimeout(idle)
    idle=setTimeout(()=>req.abort(),35000)
   }
   req.onprogress=e=>{
    reset()
    if(e.loaded)progress('正在接收照片 · '+(e.loaded/1000000).toFixed(1)+' MB')
   }
   req.onloadend=()=>{
    clearTimeout(idle)
    if(req.status===200){
     try{
      const {payload}=JSON.parse(req.responseText)
      if(typeof payload==='string'&&payload.length>0)return resolve({payload})
     }catch{}
    }
    if(req.status===404)return resolve({error:'这份分享已过期、已撤销或不存在。请向朋友索取新的二维码。'})
    if(req.status>=400&&req.status<500)return resolve({error:'暂时无法读取分享，请稍后重新打开。'})
    if(attempt===0){
     progress('网络有点慢，正在重新连接…')
     setTimeout(()=>resolve(download(1)),700)
    }else resolve({error:message})
   }
   reset()
   req.send()
  })
 }
 if(valid&&window.crypto&&window.crypto.subtle&&location.protocol!=='file:'){
  state.result=download(0).catch(()=>({error:message}))
 }
})()

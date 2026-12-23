// Only static model assets are downloaded. Camera frames, photographs and
// landmarks stay on the device. Reuse the runtime between the three tasks.
const specs={
 hand:['hand_landmarker.task',7819105,'+8KjAIDDxVcJO13fwzRpgTLrNBBEzO4yLM+LzzYHzeE='],
 face:['face_landmarker.task',3758596,'ZBhOIpsmMQe8K4BMZiXbE0H/K7cxh0sLzC/mVE4Lyf8='],
 detector:['blaze_face_short_range.tflite',229746,'tFePNZQL9aGmVSFKHM5cqxPrpzwSl8144aBMI4CwFS8=']
}
const cache=new Map()
function shared(name,load){
 if(!cache.has(name)){
  cache.set(name,load().catch(err=>{cache.delete(name);throw err}))
 }
 return cache.get(name)
}
async function download(url,size,hash,report){
 let timer
 const controller=typeof AbortController==='function'?new AbortController():null
 function reset(){
  clearTimeout(timer)
  if(controller)timer=setTimeout(()=>controller.abort(),45000)
 }
 reset()
 try{
  const res=await fetch(url,{credentials:'omit',signal:controller?.signal,integrity:hash?'sha256-'+hash:''})
  if(!res.ok)throw Error('HTTP '+res.status)
  let bytes
  if(res.body?.getReader){
   const reader=res.body.getReader()
   bytes=new Uint8Array(size)
   let n=0
   for(;;){
    const {value,done}=await reader.read()
    if(done)break
    bytes.set(value,n);n+=value.length;reset();report(n/size)
   }
   if(n!==size)throw Error('Partial download')
  }else bytes=new Uint8Array(await res.arrayBuffer())
  if(bytes.length!==size)throw Error('Wrong model length')
  report(1)
  return bytes
 }finally{clearTimeout(timer)}
}
let init=Promise.resolve()
// All three MediaPipe factories use the same global ModuleFactory. Never
// overwrite it while another task is still initialising.
function guarded(sdk){
 const api={}
 for(const name of ['HandLandmarker','FaceLandmarker','FaceDetector']){
  api[name]=Object.assign(Object.create(sdk[name]),{createFromOptions(files,options){
   const run=init.then(()=>sdk[name].createFromOptions(files,options))
   init=run.catch(()=>{})
   return run
  }})
 }
 return api
}
export async function loadVision(kind,onProgress=()=>{}){
 const root=(window.__handsOrigin||location.origin)+'/hand-assets/'
 const [modelName,modelSize,hash]=specs[kind]
 let a=0,b=0
 const update=()=>onProgress(Math.min(96,Math.floor(56*a+40*b)))
 const runtime=shared('runtime',async()=>{
  const sdk=await import(root+'vision_bundle.mjs')
  const simd=await sdk.FilesetResolver.isSimdSupported()
  const file=simd?'vision_wasm_internal':'vision_wasm_nosimd_internal'
  const wasm=await download(root+file+'.wasm',simd?11453626:10647962,'',v=>{a=v;update()})
  if(new DataView(wasm.buffer).getUint32(0)!==0x0061736d)throw Error('Invalid WASM')
  const wasmBinaryPath=URL.createObjectURL(new Blob([wasm],{type:'application/wasm'}))
  return {sdk:guarded(sdk),files:{wasmLoaderPath:root+file+'.js',wasmBinaryPath}}
 }).then(value=>{a=1;update();return value})
 const model=shared(kind,()=>download(root+modelName,modelSize,hash,v=>{b=v;update()}))
 const [engine,bytes]=await Promise.all([runtime,model])
 onProgress(96)
 return {...engine,model:bytes}
}

import fs from 'node:fs'
import {createHash} from 'node:crypto'

const runtime='node_modules/@mediapipe/tasks-vision'
const destination='public/hand-assets'
const local='hand-assets/hand_landmarker.task'
const digest='fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1'
const urls=[
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
  'https://unpkg.com/ptmaker-vision-models@1.1.0/hand_landmarker.task'
]
const verified=bytes=>createHash('sha256').update(bytes).digest('hex')===digest

async function loadModel(){
  if(fs.existsSync(local)&&verified(fs.readFileSync(local)))return
  for (const url of urls) {
    try {
      const response=await fetch(url,{signal:AbortSignal.timeout(60000)})
      if(!response.ok)continue
      const bytes=Buffer.from(await response.arrayBuffer())
      if(!verified(bytes))continue
      fs.writeFileSync(local,bytes)
      return
    } catch {}
  }
  throw Error('无法下载已校验的手势模型。检查网络后重试，或按照 README 放入本地模型。')
}

await loadModel()
fs.mkdirSync(destination,{recursive:true})
for (const file of ['LICENSE','hand_landmarker.task'])fs.copyFileSync('hand-assets/'+file,destination+'/'+file)
fs.copyFileSync(runtime+'/vision_bundle.mjs',destination+'/vision_bundle.mjs')
for(const variant of ['internal','nosimd_internal']){
  for(const ext of ['js','wasm']){
    const name='vision_wasm_'+variant+'.'+ext
    fs.copyFileSync(runtime+'/wasm/'+name,destination+'/'+name)
  }
}

const models=[
 ['face_landmarker.task','face_landmarker/face_landmarker','64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff'],
 ['blaze_face_short_range.tflite','face_detector/blaze_face_short_range','b4578f35940bf5a1a655214a1cce5cab13eba73c1297cd78e1a04c2380b0152f']
]
for(const [file,dir,hash] of models){
 const path='hand-assets/'+file
 const matches=bytes=>createHash('sha256').update(bytes).digest('hex')===hash
 if(!fs.existsSync(path)||!matches(fs.readFileSync(path))){
  const res=await fetch('https://storage.googleapis.com/mediapipe-models/'+dir+'/float16/1/'+file,{signal:AbortSignal.timeout(120000)})
  if(!res.ok)throw Error('无法下载模型 '+file)
  const data=Buffer.from(await res.arrayBuffer())
  if(!matches(data))throw Error('模型校验失败 '+file)
  fs.writeFileSync(path,data)
 }
 fs.copyFileSync(path,destination+'/'+file)
}

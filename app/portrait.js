import {loadVision} from './vision.js'

// Run a local, single-frame detector only after a photo has been opened.
// Keep the model warm while people swipe between pictures.
let engine, release
function loadFaces(){
 clearTimeout(release)
 if(!engine)engine=loadVision('face').then(async({sdk,files,model})=>{
  const Face=sdk.FaceLandmarker
  const detector=await Face.createFromOptions(files,{
   baseOptions:{modelAssetBuffer:model,delegate:'CPU'},runningMode:'IMAGE',
   numFaces:6,minFaceDetectionConfidence:.48,minFacePresenceConfidence:.57
  })
  return {Face,detector}
 }).catch(e=>{engine=null;throw e})
 return engine
}
function releaseLater(){
 clearTimeout(release)
 release=setTimeout(()=>{
  const current=engine
  engine=null
  current?.then(({detector})=>detector.close()).catch(()=>{})
 },60000)
}
const pause=()=>new Promise(r=>requestAnimationFrame(r))
const length=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y)
const clamp=n=>Math.min(1,Math.max(0,n))
const smooth=x=>clamp(x)**2*(3-2*clamp(x))
async function findFaces(img,detector,active){
 const w=img.naturalWidth,h=img.naturalHeight
 const scan=document.createElement('canvas'),ctx=scan.getContext('2d')
 const found=[]
 function detect(x,y,width,height){
  const s=Math.min(1,864/Math.max(width,height))
  scan.width=Math.round(width*s);scan.height=Math.round(height*s)
  ctx.drawImage(img,x,y,width,height,0,0,scan.width,scan.height)
  for(const points of detector.detect(scan).faceLandmarks){
   if(points.length<468)continue
   const p=points.slice(0,468).map(v=>({x:x+v.x*width,y:y+v.y*height,z:v.z*width}))
   const size=length(p[152],p[10])
   if(size<38||length(p[33],p[263])<size*.24)continue
   if(p[1].x<0||p[1].x>w||p[1].y<0||p[1].y>h)continue
   if(found.some(f=>length(f[1],p[1])<Math.max(size,length(f[152],f[10]))*.38))continue
   found.push(p)
  }
 }
 detect(0,0,w,h)
 // Look for distant faces in overlapping crops. Yield between inferences,
 // never committing results to a photo the viewer has already left.
 if(Math.max(w,h)>420&&!found.some(f=>length(f[10],f[152])>.28*Math.max(w,h))){
  const size=Math.round(Math.max(w,h)*.59),cw=Math.min(w,size),ch=Math.min(h,size)
  for(const y of new Set([0,h-ch]))for(const x of new Set([0,w-cw])){
   await pause()
   if(!active()||found.length>=6)return found.slice(0,6)
   detect(x,y,cw,ch)
  }
 }
 scan.width=scan.height=1
 return found.slice(0,6)
}

// Bind eye folds, cheeks and lips to their actual landmarks. Coordinates
// throughout the rig are image pixels, including the recovered depth axis.
function rig(points,Face,slot){
 const indices=Face.FACE_LANDMARKS_TESSELATION.map(e=>e.start)
 const oval=Face.FACE_LANDMARKS_FACE_OVAL.map(e=>e.start)
 const p=points.slice(),left=p[33],right=p[263]
 const size=length(p[10],p[152]),span=length(left,right)
 const dx=(right.x-left.x)/span,dy=(right.y-left.y)/span
 const cx=(p[234].x+p[454].x)/2,cy=(p[10].y+p[152].y)/2
 const cz=(p[234].z+p[454].z)*.27+p[1].z*.46
 const gate=clamp((span/size-.2)*3)
 // Continue the mesh into the hairline, tapering to a fixed perimeter.
 let from=oval
 for(const s of [1.125,1.48]){
  const next=oval.map(index=>{
   const v=p[index]
   return p.push({x:cx+(v.x-cx)*s,y:cy+(v.y-cy)*s,z:v.z})-1
  })
  for(let i=0;i<oval.length;i++){
   const j=(i+1)%oval.length
   indices.push(from[i],from[j],next[i],next[i],from[j],next[j])
  }
  from=next
 }
 // On three-quarter views some far-side landmarks project onto the
 // visible cheek. Keep their texture aligned with the nearer skin as
 // the head turns, while retaining their own depth for occlusion.
 const nodes=p.map((v,i)=>{
  let depth=v.z
  for(const other of points){
   if(other.z>=depth)continue
   const a=other.x-v.x,b=other.y-v.y
   depth=Math.min(depth,other.z+Math.sqrt(a*a+b*b)*.94+size*.024)
  }
  const x=(v.x-cx)*dx+(v.y-cy)*dy,y=(v.y-cy)*dx-(v.x-cx)*dy
  const l=Math.exp(-((length(v,p[61])/(size*.112))**2))
  const r=Math.exp(-((length(v,p[291])/(size*.112))**2))
  const cheek=Math.exp(-((Math.min(length(v,p[205]),length(v,p[425]))/(size*.14))**2))
  const brow=Math.exp(-((Math.min(length(v,p[105]),length(v,p[334]))/(size*.095))**2))
  return {x,y,z:depth-cz,by:0,sx:(r-l)*.013*size,sy:-(.023*(l+r)+.008*cheek)*size,
          brow:-.018*brow*size,weight:i>=504?0:i>=468?.53:1}
 })
 // MediaPipe leaves openings along the eyelids and lips. Complete them
 // with strips textured from the original photo, including glasses/teeth.
 function connect(edges,blink){
  const n=edges.length/2
  const lower=edges.slice(0,n).map(e=>e.start),upper=edges.slice(n).map(e=>e.start)
  lower.push(edges[n-1].end);upper.push(edges[2*n-1].end)
  for(let i=0;i<n;i++){
   if(i>0)indices.push(lower[i],lower[i+1],upper[i])
   if(i<n-1)indices.push(upper[i],lower[i+1],upper[i+1])
   if(!blink||i===0)continue
   const a=nodes[upper[i]],b=nodes[lower[i]]
   const gap=b.y-a.y
   if(gap<=0)continue
   // The upper lid travels further; the lower lid rises only slightly.
   for(const node of nodes){
    const ref=node.y<(a.y+b.y)/2?a:b
    const dist=Math.hypot((node.x-ref.x)*1.8,node.y-ref.y)
    const amount=gap*(ref===a?.77:-.21)*Math.exp(-((dist/(size*.048))**2))
    if(Math.abs(amount)>Math.abs(node.by))node.by=amount
   }
  }
  if(blink)for(let i=1;i<n;i++){
   const a=nodes[upper[i]],b=nodes[lower[i]]
   const gap=Math.max(0,b.y-a.y)
   a.by=.781*gap;b.by=-.217*gap
  }
 }
 connect(Face.FACE_LANDMARKS_LEFT_EYE,true)
 connect(Face.FACE_LANDMARKS_RIGHT_EYE,true)
 connect(Face.FACE_LANDMARKS_LIPS.slice(20),false)
 const side=(slot%2===0?1:-1)*(p[1].x>cx?-1:1)
 function pose(seconds,data){
  const t=seconds-slot*.11
  const wave=(at,width)=>Math.exp(-(((t-at)/width)**2))
  const blinkAt=at=>smooth((t-at)/.086)*(1-smooth((t-at-.114)/.144))
  const blink=blinkAt(.50)+blinkAt(2.95)
  const ease=smooth(t/.48)*smooth((3.94-t)/.65)
  const smile=smooth((t-.32)/.94)*(1-smooth((t-2.36)/1.36))
  const pitch=(wave(.72,.31)*.076-wave(1.52,.58)*.042+wave(2.98,.31)*.033)*ease
  const yaw=(wave(1.3,.94)*.078-wave(2.87,.74)*.04)*side*ease*gate
  const tilt=(wave(1.61,.87)*.036-wave(3,.57)*.012)*side*ease
  const lift=(wave(1.17,.41)*.98+wave(2.4,.32)*.34)*ease
  const sin=Math.sin,cos=Math.cos
  const c1=cos(pitch),s1=sin(pitch),c2=cos(yaw),s2=sin(yaw),c3=cos(tilt),s3=sin(tilt)
  for(let i=0;i<nodes.length;i++){
   const v=nodes[i]
   const x=v.x+v.sx*smile,y=v.y+v.sy*smile+v.brow*lift+v.by*blink
   const py=y*c1-v.z*s1,pz=y*s1+v.z*c1
   const px=x*c2-pz*s2,z=x*s2+pz*c2
   const f=3.6*size/(3.6*size+z-v.z)
   const ox=((px*c3-py*s3)*f-v.x)*v.weight
   const oy=((px*s3+py*c3)*f-v.y)*v.weight
   const k=6*i
   data[k]=p[i].x+ox*dx-oy*dy
   data[k+1]=p[i].y+ox*dy+oy*dx
   data[k+2]=z-v.z+p[i].z
  }
 }
 const data=new Float32Array(nodes.length*6)
 nodes.forEach((node,i)=>{
  data[i*6+3]=p[i].x;data[i*6+4]=p[i].y;data[i*6+5]=node.weight===0?0:1
 })
 return {data,indices:new Uint16Array(indices),pose}
}

function renderer(canvas){
 const gl=canvas.getContext('webgl',{antialias:false,alpha:true,preserveDrawingBuffer:false})
 if(!gl)throw Error('WebGL unavailable')
 const program=gl.createProgram()
 function shader(type,source){
  const sh=gl.createShader(type)
  gl.shaderSource(sh,source);gl.compileShader(sh)
  if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error('Portrait shader unavailable')
  gl.attachShader(program,sh);gl.deleteShader(sh)
 }
 shader(gl.VERTEX_SHADER,`
  attribute vec3 position,source;
  uniform vec2 size;
  varying vec3 uv;
  void main(){
   uv=vec3(source.xy/size,source.z);
   gl_Position=vec4(position.xy/size*vec2(2.,-2.)+vec2(-1.,1.),position.z/4096.,1.);
  }`)
 shader(gl.FRAGMENT_SHADER,`
  precision mediump float;
  uniform sampler2D photo;
  varying vec3 uv;
  void main(){
   float a=smoothstep(0.,1.,uv.z);
   gl_FragColor=texture2D(photo,uv.xy)*a;
  }`)
 gl.linkProgram(program)
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('Portrait shader unavailable')
 gl.useProgram(program)
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer())
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer())
 for(const [name,offset] of [['position',0],['source',12]]){
  const attribute=gl.getAttribLocation(program,name)
  gl.enableVertexAttribArray(attribute)
  gl.vertexAttribPointer(attribute,3,gl.FLOAT,false,24,offset)
 }
 gl.enable(gl.DEPTH_TEST)
 gl.depthFunc(gl.LEQUAL)
 let texture
 function clear(){
  gl.deleteTexture(texture);texture=null
  gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
 }
 function prepare(img,faces){
  const w=img.naturalWidth,h=img.naturalHeight
  canvas.width=w;canvas.height=h
  gl.viewport(0,0,w,h)
  gl.uniform2f(gl.getUniformLocation(program,'size'),w,h)
  texture=gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D,texture)
  for(const mode of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,mode,gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img)
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,faces[0].indices,gl.STATIC_DRAW)
  return seconds=>{
   gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
   for(const face of faces){
    face.pose(seconds,face.data)
    gl.bufferData(gl.ARRAY_BUFFER,face.data,gl.DYNAMIC_DRAW)
    gl.drawElements(gl.TRIANGLES,face.indices.length,gl.UNSIGNED_SHORT,0)
   }
  }
 }
 return {prepare,clear}
}

export function createPortrait(picture,onState=()=>{}){
 const canvas=document.createElement('canvas')
 canvas.setAttribute('aria-hidden','true')
 canvas.className='living-portrait'
 canvas.style.cssText='position:absolute;pointer-events:none;display:block'
 let generation=0,frame=0,gpu,image,last='',faces=null
 function align(){
  if(!image||!canvas.isConnected)return
  const outer=getComputedStyle(picture),photo=getComputedStyle(image)
  Object.assign(canvas.style,{left:outer.paddingLeft,top:outer.paddingTop,width:photo.width,height:photo.height})
 }
 const resizer=new ResizeObserver(align)
 function reset(){
  generation++;cancelAnimationFrame(frame)
  resizer.disconnect();canvas.remove()
  if(gpu)gpu.clear()
  releaseLater()
 }
 function stop(){
  reset();image=null;last='';faces=null
  onState('idle',0)
 }
 async function play(img){
  reset()
  image=img
  const source=img.getAttribute('src'),token=generation
  if(last!==source)faces=null
  last=source
  const active=()=>generation===token&&img.getAttribute('src')===source
  function failure(){
   if(!active())return
   reset();onState('error',0)
  }
  try{
   if(!faces){
    onState('loading',0)
    await img.decode()
    if(!active())return
    const {Face,detector}=await loadFaces()
    if(!active())return
    const points=await findFaces(img,detector,active)
    if(!active())return
    faces=points.map((p,i)=>rig(p,Face,i))
    releaseLater()
   }
   if(!faces.length){onState('none',0);return}
   if(!gpu)gpu=renderer(canvas)
   const draw=gpu.prepare(img,faces)
   picture.append(canvas)
   align();resizer.observe(img)
   const start=performance.now(),end=3.98+(faces.length-1)*.11
   let previous=-100
   function tick(now){
    if(!active())return
    const t=(now-start)/1000
    if(t>end){
     reset();onState('done',faces.length);return
    }
    if(now-previous>=30){
     previous=now
     try{draw(t)}catch{failure();return}
    }
    frame=requestAnimationFrame(tick)
   }
   frame=requestAnimationFrame(tick)
   onState('playing',faces.length)
  }catch{failure()}
 }
 canvas.addEventListener('webglcontextlost',e=>{
  e.preventDefault();gpu=null
  if(canvas.isConnected){reset();onState('error',0)}
 })
 return {play,stop,replay(){if(image)return play(image)}}
}

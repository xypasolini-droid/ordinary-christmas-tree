// A back-facing miniature, built in the original costume's 660-unit coordinates.
// The existing artwork supplies the colour map. Bones, closed cross sections,
// depth testing and the moving hand socket are all in model space.
import * as THREE from 'three'
const {sin,cos,PI}=Math
const clamp=v=>Math.max(0,Math.min(v,1))
const bell=(t,mid,width)=>Math.exp(-(((t-mid)/width)**2))
const arch=(t,from,to)=>{
 const u=clamp((t-from)/(to-from))
 return 4*u*(1-u)
}

export function kittenPose(seconds,age,spell,heading,x,music,flurry){
 const t=seconds, a=age, cast=bell(a,.28,.18), follow=bell(a,.58,.23)
 const pet=spell==='pet', hearts=spell==='heart', snow=spell==='snow'
 const reach=spell==='pinch'||spell==='open', bow=spell==='wish'||spell==='close'
 const mood=pet?1:hearts?.79:spell==='open'?.35:0
 const jump=mood*arch(a,.17,.69)
 const lag=mood*arch(a,.255,.775)
 const settle=mood*bell(a,.85,.105)
 const spring=mood*(38*bell(a,.115,.072)+30*bell(a,.735,.079)-10*bell(a,.863,.09))
 const sway=sin(1.74*t)+.23*sin(3.28*t+.6)
 const beat=music*sin(6.2*t)
 const curious=bell(t%7.6,2.4,.71)-.84*bell(t%7.6,5.35,.72)
 const look=(heading-31)/58
 const twitch=delay=>{
  const u=(t+delay)%4.61
  return bell(u,1.58,.085)-.38*bell(u,1.71,.078)+.68*bell(u,1.86,.091)
 }
 return {
  jump,lift:jump*110,
  crouch:spring+beat*5+sin(2.72*t)*4.2+(bow?follow*18:0),
  lean:.036*sway+.052*x+.025*look+.055*beat+(reach?.1:bow?-.086:.055)*cast-.135*jump,
  yaw:.087*x+.079*look+.046*curious,
  tilt:.058*sin(t*1.63+.32)+.157*curious+.09*look+.105*cast-.11*follow+.105*beat-.16*jump,
  nod:.055*sin(t*2.53)+(snow?-.24:bow?.25:.07)*cast-.10*jump+flurry*.063*cos(t*2.7),
  earL:-.42*twitch(0)-.045*sin(t*3.65)-.29*lag+.13*follow+.21*settle,
  earR:.34*twitch(2.32)+.036*sin(t*3+.7)+.27*lag+.17*cast-.19*settle,
  arm:.11*sin(2.14*t)+.24*look-(snow?.46:pet?.49:.36)*cast+.26*follow-.26*jump+.083*beat,
  foot:.48*jump+.075*beat,
  wind:.48*flurry+.91*lag+.54*cast-.32*follow-.48*settle,
  wag:1+.35*music+.56*lag+.52*follow+.28*settle
 }
}

function model(art,canvas){
 const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'})
 if(!gl)return null
 const renderer=new THREE.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true})
 renderer.setClearColor(0,0)
 const camera=new THREE.OrthographicCamera(-132,792,198,-726,1,3600)
 camera.position.z=1600
 const scene=new THREE.Scene()
 scene.scale.y=-1
 const texture=new THREE.Texture(art)
 texture.colorSpace=THREE.SRGBColorSpace
 texture.needsUpdate=true
 const fabric=new THREE.MeshBasicMaterial({map:texture,side:THREE.DoubleSide,alphaTest:.33,vertexColors:true})
 function bone(parent,x,y,z=0){
  const group=new THREE.Group()
  group.userData.bind=new THREE.Vector3(x,y,z)
  group.position.copy(group.userData.bind)
  if(parent.userData.bind)group.position.sub(parent.userData.bind)
  group.userData.rest=group.position.clone()
  parent.add(group)
  return group
 }
 const root=bone(scene,326,649), body=bone(root,326,516)
 const head=bone(body,324,235,24), earL=bone(head,226,126,32), earR=bone(head,399,93,32)
 const arm=bone(body,439,305,-12), paw=bone(arm,565,220,-6)
 const bootL=bone(root,269,550),bootR=bone(root,375,550)
 const fringe=bone(body,236,277,128),scarf=bone(body,236,277,136),tail=bone(body,187,484,-56)
 // Join elliptical rings. Each section carries its own seam and radii.
 // Use a rounded profile for fur, flattened profiles for folded wool.
 function loft(joint,rows,z,rings=28){
  const pos=[],uv=[],colors=[],indices=[]
  const origin=joint.userData.bind
  for(let r=0;r<rows.length;r++){
   const [x1,y1,x2,y2,radius,dz=0]=rows[r]
   for(let i=0;i<rings;i++){
    const angle=2*PI*i/rings, u=.5+.5*sin(angle)
    const x=x1+(x2-x1)*u, y=y1+(y2-y1)*u
    pos.push(x-origin.x,y-origin.y,z+dz+radius*cos(angle)-origin.z)
    uv.push(x/660,1-y/660)
    const light=.76+.24*Math.max(0,cos(angle))
    colors.push(light,light,light)
    if(r){
     const a=(r-1)*rings+i,b=(r-1)*rings+(i+1)%rings
     indices.push(a,b,a+rings,b,b+rings,a+rings)
    }
   }
  }
  const g=new THREE.BufferGeometry()
  g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3))
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  g.setIndex(indices)
  const mesh=new THREE.Mesh(g,fabric)
  mesh.frustumCulled=false
  joint.add(mesh)
  return g
 }
 // Bell-shaped robe. The curved hem hangs just over the boot tops.
 loft(body,[
  [274,254,398,238,28],[228,265,445,250,67],[209,286,457,270,80],
  [203,312,460,310,96],[195,349,460,350,104],[186,383,476,389,113],
  [173,427,495,424,120],[164,471,514,465,129],[153,503,528,493,135],
  [148,532,517,521,126],[165,550,484,531,113],[213,563,443,552,76],[300,558,380,557,4]
 ],0,48)
 for(const [foot,x] of [[bootL,270],[bootR,379]]){
  loft(foot,[[x-44,542,x+43,542,25],[x-48,562,x+48,562,46],[x-40,590,x+40,590,39],
   [x-36,603,x+37,603,34],[x-43,639,x+44,639,44],[x-42,652,x+43,652,41],
   [x-31,657,x+36,657,4]],-16)
 }
 // The striped collar sits under the chin. Separate scarf ends swing
 // independently from a knot behind the left shoulder.
 loft(body,[[229,251,435,220,27],[211,268,441,230,50],[210,288,451,254,49],
  [253,290,419,273,30],[295,290,358,286,6]],67,36)
 loft(fringe,[[220,276,247,279,5],[201,307,226,324,7],[171,347,206,365,8],
  [155,398,194,412,8],[136,438,180,456,2]],131)
 loft(scarf,[[227,272,259,278,9],[207,310,251,323,14],[189,354,244,365,12],
  [173,411,238,424,11],[158,486,231,501,6]],153)
 // Head and ear joints. Ears overlap the skull at the base, so a flick
 // never opens a gap between the head and the inner rim.
 loft(head,[[330,50,373,42,3],[262,74,402,48,58],[219,104,436,70,93],
  [192,148,450,104,117],[186,183,463,135,124],[199,215,479,160,112],
  [218,237,466,195,92],[250,251,432,222,54],[291,247,386,235,5]],18,48)
 loft(earL,[[176,44,192,42,4],[170,61,220,48,14],[171,86,266,76,29],
  [180,135,261,111,38],[192,178,237,145,27],[205,183,225,163,4]],31)
 loft(earR,[[411,6,426,2,3],[389,18,435,14,12],[366,47,440,39,27],
  [356,79,449,94,37],[367,110,460,127,35],[397,134,440,144,8]],38)
 // Shoulder, embroidered sleeve and paw share the same axis as the wand.
 loft(arm,[[416,283,436,330,29],[452,264,469,363,53],[470,257,504,388,59],
  [490,244,529,367,64],[510,231,541,336,52],[520,227,547,288,29],
  [537,214,564,270,30],[556,203,578,254,24],[577,216,582,241,7]],-17)
 // Tail is a curved chain of rigid-length bones. Preserve arc length as
 // the wave travels out from the hips, then roll the tip out of plane.
 const path=[[192,490,17],[149,488,35],[110,477,39],[81,450,39],[80,419,41],
  [95,384,42],[110,350,40],[105,326,42],[85,313,37],[61,316,33],[42,329,25],[27,348,5]]
 const rings=20
 const sections=path.map(([x,y,r],j)=>{
  const before=path[Math.max(0,j-1)],after=path[Math.min(j+1,path.length-1)]
  const angle=Math.atan2(after[1]-before[1],after[0]-before[0])
  return [x+r*sin(angle),y-r*cos(angle),x-r*sin(angle),y+r*cos(angle),r]
 })
 const geo=loft(tail,sections,-72,rings)
 const vertices=geo.getAttribute('position')
 vertices.setUsage(THREE.DynamicDrawUsage)
 const segments=path.map(([x,y],j)=>{
  const [a,b]=path[Math.max(j-1,0)]
  return [Math.hypot(x-a,y-b),Math.atan2(y-b,x-a)]
 })
 const centers=path.map(()=>new THREE.Vector3())
 const axis=new THREE.Vector3(),normal=new THREE.Vector3(),binormal=new THREE.Vector3()
 const tangent=new THREE.Vector3()
 function wag(t,p){
  centers[0].set(4,6,-16)
  for(let j=1;j<path.length;j++){
   const [len,rest]=segments[j]
   const u=j/(path.length-1),phase=2.54*t-1.65*u
   const bend=rest+(.21+.24*u)*sin(phase)*p.wag+.21*u*sin(t*4.1-u*3)-p.wind*.23
   const twist=.33*sin(1.78*t-u*1.65)+.23*p.jump
   tangent.set(cos(bend)*cos(twist),sin(bend)*cos(twist),sin(twist))
   centers[j].copy(centers[j-1]).addScaledVector(tangent,len)
  }
  for(let j=0;j<path.length;j++){
   axis.subVectors(centers[Math.min(j+1,path.length-1)],centers[Math.max(0,j-1)]).normalize()
   normal.set(-axis.y,axis.x,0).normalize()
   binormal.crossVectors(axis,normal)
   const c=centers[j],r=path[j][2]
   for(let k=0;k<rings;k++){
    const angle=2*PI*k/rings
    tangent.copy(c).addScaledVector(normal,sin(angle)*r).addScaledVector(binormal,cos(angle)*r)
    vertices.setXYZ(j*rings+k,tangent.x,tangent.y,tangent.z)
   }
  }
  vertices.needsUpdate=true
 }
 const socket=new THREE.Vector3()
 let buffer=0
 function draw(p,t,w){
  const next=Math.min(870,Math.max(210,Math.round(w*1.4*Math.min(2.75,window.devicePixelRatio*1.6))))
  if(next!==buffer){buffer=next;renderer.setSize(buffer,buffer,false)}
  root.position.y=649-p.lift
  root.rotation.z=-p.jump*.079
  body.position.y=body.userData.rest.y+p.crouch
  body.rotation.set(0,p.yaw,p.lean)
  head.rotation.set(p.nod,p.yaw*.86,p.tilt)
  earL.rotation.set(.39*p.earL,.28*p.earL,p.earL)
  earR.rotation.set(.4*p.earR,.21*p.earR,p.earR)
  arm.rotation.set(.15*p.arm,.35*p.arm,p.arm)
  bootL.rotation.z=p.foot
  bootR.rotation.z=-p.foot*.76
  bootL.position.y=bootL.userData.rest.y-18*p.jump
  bootR.position.y=bootR.userData.rest.y-5*p.jump
  scarf.rotation.set(.12*sin(t*2.2),.07*sin(t*2.6),.074+.125*sin(t*2.65)+.30*p.wind-.44*p.lean)
  fringe.rotation.set(.16*sin(t*2.2-.33),.09*sin(t*2.6-.2),.058+.094*sin(t*2.65-.46)+.19*p.wind-.35*p.lean)
  wag(t,p)
  renderer.render(scene,camera)
  paw.getWorldPosition(socket)
  // Project the tail rim as well as the hand. The courtyard uses its
  // leftmost point to keep the whole silhouette in view on phones.
  let left=0
  for(let i=0;i<vertices.count;i++){
   tangent.fromBufferAttribute(vertices,i).applyMatrix4(tail.matrixWorld)
   left=Math.min(left,tangent.x)
  }
  return {x:socket.x/660,y:-socket.y/660,lift:p.jump,edge:left/660}
 }
 return {draw,dispose(){scene.traverse(o=>o.geometry?.dispose());texture.dispose();fabric.dispose();renderer.dispose()}}
}

export function createKitten(el){
 const img=el.querySelector('img'),canvas=el.querySelector('canvas')
 let puppet,failed=false
 function fallback(){
  failed=true
  el.classList.remove('animated')
  puppet?.dispose()
  puppet=null
 }
 canvas.addEventListener('webglcontextlost',fallback)
 return (time,t,kind,heading,x,music,snow,size,reduced)=>{
  if(!size||!img.naturalWidth)return
  if(reduced){
   if(puppet)el.classList.remove('animated')
   return
  }
  try{
   const seconds=time*.001
   const pose=kittenPose(seconds,t,kind,heading,x,music,snow)
   if(!puppet&&!failed)puppet=model(img,canvas)
   if(!puppet){
    failed=true
    return {x:.855,y:.334-pose.lift/660,lift:pose.jump,hop:pose.lift/660}
   }
   const grip=puppet.draw(pose,seconds,size)
   if(!el.classList.contains('animated'))el.classList.add('animated')
   return grip
  }catch(e){fallback();console.warn('Kitten rendering unavailable',e)}
 }
}

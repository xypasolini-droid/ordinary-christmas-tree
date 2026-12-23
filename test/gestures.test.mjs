import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {build} from 'esbuild'
const dir = path.resolve('app')
const compiled = await build({
 stdin:{
  contents:fs.readFileSync(path.join(dir,'hands.js'),'utf8')+'\nexport {trackHandGestures,trackViewpoint}',
  resolveDir:dir
 },
 bundle:true,platform:'browser',format:'esm',write:false
})
const {trackHandGestures,trackViewpoint} = await import('data:text/javascript;base64,'+Buffer.from(compiled.outputFiles[0].contents).toString('base64'))

function hand(sign,mirrored=false) {
 const xyz=(x,y,z=0)=>({x:mirrored?1-x:x,y,z})
 const p=[xyz(.5,.8),xyz(.44,.7),xyz(.39,.68),xyz(.35,.63),xyz(.27,.56)]
 for(const x of [.425,.475,.525,.575]) {
  p.push(xyz(x,.6))
  if (sign==='close' || sign==='heart' || (sign==='pinch' && p.length===6)) p.push(xyz(x,.535,-.02),xyz(x,.58,-.055),xyz(x,.62,-.08))
  else p.push(xyz(x,.50),xyz(x,.448),xyz(x,.39))
 }
 if (sign==='pinch'||sign==='close') p[4]=xyz(.40,.62,-.08)
 if (sign==='heart') {
  p[3]=xyz(.415,.53);p[4]=xyz(.45,.485)
  p[6]=xyz(.45,.52);p[7]=xyz(.427,.503);p[8]=xyz(.397,.49)
 }
 return p
}

test('finger heart requires a hold and fires once until released on either hand',()=>{
 for(const mirror of [false,true]){
  const events=[]
  const update=trackHandGestures(({type})=>{if(type!=='move')events.push(type)})
  let t=0
  const feed=(sign,n)=>{
   const landmarks=sign?[hand(sign,mirror)]:[]
   for(let j=0;j<n;j++)update({landmarks,worldLandmarks:landmarks},t+=50,1)
  }
  feed('heart',4)
  assert.deepEqual(events,[])
  feed('heart',52)
  assert.deepEqual(events,['heart'])
  feed('open',9);feed('pinch',8);feed('heart',12)
  feed(null,20);feed('close',15)
  assert.deepEqual(events,['heart','open','pinch','release','heart','lost','close'])
 }
})

test('viewpoint mirrors lateral movement, tracks distance and recenters after loss',()=>{
 let pos, t=0
 const follow=trackViewpoint(p=>{pos=p})
 const face=(x,w)=>({boundingBox:{width:w},keypoints:[{x:x-w/2560,y:.45},{x:x+w/2560,y:.45},{x,y:.5}]})
 function feed(faces,n=8){
  for(let i=0;i<n;i++)follow(faces,t+=100,640,480)
 }
 feed([face(.50,120)])
 assert(Math.abs(pos.x)<.01 && Math.abs(pos.z)<.01)
 feed([face(.7,80)])
 assert(pos.x<-.5 && pos.z<-.5)
 feed([face(.5,120)])
 feed([face(.3,180)])
 assert(pos.x>.5 && pos.z>.5)
 feed([face(.3,180),face(.75,210)])
 assert(pos.x>.5)
 feed([],26)
 assert.deepEqual(pos,{type:'parallax',x:0,z:0})
})

test('wand follows the mirrored index direction with a stationary fingertip',()=>{
 let tilt, x
 const track=trackHandGestures(p=>{tilt=p.tilt;x=p.x})
 const p=hand('open')
 const feed=(base,t)=>{
  p[5].x=base
  for(let j=0;j<12;j++)track({landmarks:[p]},t+j*50,4/3)
 }
 feed(.52,100)
 const first=x
 assert(tilt>24)
 feed(.33,700)
 assert(tilt< -24)
 assert.equal(first,x)
})

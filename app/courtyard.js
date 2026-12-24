import {createKitten} from './kitten.js'

// A single viewpoint drives the 3D fir, the castle and the kitten.
// The wand is hinged at the raised paw, with a separate trajectory per spell.
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(v,hi))
export function createCourtyard(tree){
 const find=id=>document.getElementById(id)
 const world=find('world'),castle=find('castle'),cat=find('wizard')
 const wand=find('wand'),canvas=find('magic'),ctx=canvas.getContext('2d')
 const animateCat=createKitten(cat),pet=find('pet'),music=find('music'),snow=find('snow')
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 let catLeft=0,catTop=0,width=0,height=0,x=0,z=0,targetX=0,targetZ=0,heading=31,target=31
 let prior=0,aimed=false,prevX,prevY,catSize=0,start=-5000,kind='open',sparks=[]
 let dancing=0,flurry=0,burst=false
 const waves={
  pet:[52,-12,72,22],
  heart:[-24,78,-14,38],snow:[44,-8,72,20],wish:[-12,63,4,34],
  open:[-27,76,40,25],close:[78,8,56,29],pinch:[32,86,10,40]
 }
 const colors={pet:'#ffcb73',heart:'#df9bff',snow:'#bbebff',wish:'#ffdb7e',open:'#ffd37a',close:'#ffbc85',pinch:'#fff4ba'}
 function resize(){
  width=world.clientWidth;height=world.clientHeight
  const dpr=Math.min(2,devicePixelRatio||1,Math.sqrt(2300000/(width*height)))
  canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr)
  ctx.setTransform(dpr,0,0,dpr,0,0)
  catSize=cat.offsetWidth;catLeft=cat.offsetLeft;catTop=cat.offsetTop
  prevX=prevY=undefined
 }
 new ResizeObserver(resize).observe(world);resize()
 function spell(event){
  kind=event;start=performance.now()
  wand.style.color=colors[kind]
  burst=kind==='pet'||kind==='heart'
 }
 pet.onclick=()=>{
  if(document.body.classList.contains('expanded'))return
  if(kind==='pet'&&performance.now()-start<780)return
  spell('pet')
 }
 function glitter(X,Y,n,color,power){
  const u=Math.min(1.55,Math.max(.62,catSize/175))
  for(let i=0;i<n;i++){
   const a=Math.random()*Math.PI*2,s=(.18+Math.random()**1.7)*power*u
   sparks.push({x:X,y:Y,vx:Math.cos(a)*s,vy:Math.sin(a)*s-13*u,r:(.55+Math.random()**3*2.25)*u,
    color,age:0,life:.24+Math.random()*.76,spin:Math.random()*6})
  }
  if(sparks.length>155)sparks.splice(0,sparks.length-155)
 }
 function tick(time){
  requestAnimationFrame(tick)
  if(document.hidden||time-prior<23)return
  const modal=!!document.querySelector('dialog[open]')
  if(modal&&time-prior<80)return
  const dt=Math.min(.075,(time-prior)*.001);prior=time
  const t=(time-start)/1000,active=t<1.02
  const smooth=1-Math.exp(-dt*10)
  x+=(targetX-x)*smooth;z+=(targetZ-z)*smooth
  const factor=reduced.matches?.36:1
  const offset=factor*x*Math.min(width*.032,height*.055)
  castle.style.transform='translate3d('+(-offset*.74)+'px,0,0) scale('+(1.062+z*.012*factor)+')'
  tree.view(x*factor,z*factor)
  let aim=target
  if(active){
   const seq=waves[kind],v=clamp(t*4,0,3)
   const j=Math.min(2,Math.floor(v))
   const angle=seq[j]+(seq[j+1]-seq[j])*(.5-.5*Math.cos((v-j)*Math.PI))
   aim+=(angle-aim)*clamp((1-t)*4,0,1)*factor
  }else if(!aimed&&!reduced.matches)aim+=Math.sin(time*.00152)*2.5
  heading+=(aim-heading)*(1-Math.exp(-dt*20))
  wand.style.transform='rotate('+heading.toFixed(2)+'deg)'
  if(!active)wand.style.color='#ffe5a3'
  dancing+=((music.getAttribute('aria-pressed')==='true'?1:0)-dancing)*smooth
  flurry+=((snow.getAttribute('aria-pressed')==='true'?1:0)-flurry)*smooth
  const hand=animateCat(time,t,kind,heading,x,dancing,flurry,catSize,reduced.matches)
  const scale=1+z*.068*factor,size=catSize*scale
  const leftEdge=catLeft+catSize*.5+((hand?.edge??0)-.5)*size
  const catOffset=Math.max(offset*1.79,2-leftEdge)
  cat.style.transform='translate3d('+catOffset+'px,0,0) scale('+scale+')'
  const gripX=hand?.x??.855, gripY=hand?.y??.334
  wand.style.left=(100*gripX).toFixed(3)+'%'
  wand.style.bottom=(100*(1-gripY)).toFixed(3)+'%'
  cat.style.setProperty('--shadow',String(1-.64*(hand?.lift||0)))
  cat.style.setProperty('--hop',(-100*(hand?.hop||0))+'%')
  if(!ctx||!catSize||reduced.matches)return
  if(modal){prevX=prevY=undefined;return}
  const angle=heading*Math.PI/180
  const X=catLeft+catOffset+catSize*.5+(gripX-.5+.426*Math.sin(angle))*size
  const Y=catTop+catSize-(1-gripY+.426*Math.cos(angle))*size
  if(burst&&t>.31){
   burst=false
   glitter(X,Y,28,colors[kind],178)
  }
  const travel=prevX!==undefined?Math.hypot(X-prevX,Y-prevY):0
  if(active||travel>.85||Math.random()<.25){
   const n=active?4:1
   for(let j=0;j<n;j++){
    const q=j/n
    glitter(X+((prevX??X)-X)*q,Y+((prevY??Y)-Y)*q,1,active?colors[kind]:'#ffe395',active?80:22)
   }
  }
  prevX=X;prevY=Y
  ctx.clearRect(0,0,width,height)
  ctx.globalCompositeOperation='lighter'
  for(let j=sparks.length-1;j>=0;j--){
   const s=sparks[j];s.age+=dt
   if(s.age>=s.life){sparks.splice(j,1);continue}
   s.vy+=dt*53;s.x+=s.vx*dt;s.y+=s.vy*dt
   const fade=1-s.age/s.life,r=s.r*fade
   ctx.fillStyle=s.color;ctx.globalAlpha=fade*.14
   ctx.beginPath();ctx.arc(s.x,s.y,r*2.3,0,Math.PI*2);ctx.fill()
   ctx.globalAlpha=fade
   ctx.fillRect(s.x-r*.33,s.y-r*1.6,r*.66,r*3.2)
   ctx.fillRect(s.x-r*1.4,s.y-r*.35,r*2.8,r*.7)
  }
 }
 requestAnimationFrame(tick)
 const point=(u,v,tilt=0)=>{aimed=true;target=clamp(31+(u-.5)*83+(v-.45)*42+tilt*.58,-19,86)}
 const rest=()=>{aimed=false;target=31}
 const view=(u,d)=>{targetX=clamp(u,-1,1);targetZ=clamp(d,-1,1)}
 const available=()=>find('hands').getAttribute('aria-pressed')!=='true'
 window.addEventListener('pointermove',e=>{
  if(!available()||document.querySelector('dialog[open]'))return
  if(e.pointerType==='touch'&&!e.buttons)return
  const u=e.clientX/width
  point(u,e.clientY/height)
  if(!reduced.matches)view((u-.5)*.82,0)
 },{passive:true})
 window.addEventListener('pointerup',e=>{if(e.pointerType==='touch'&&available()){view(0,0);rest()}})
 document.documentElement.addEventListener('pointerleave',()=>{if(available()){view(0,0);rest()}})
 return {view,point,rest,spell}
}

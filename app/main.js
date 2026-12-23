import './compat.js'
import {createHearts} from './hearts.js'
import {createPortrait} from './portrait.js'
import {createCourtyard} from './courtyard.js'
import {createSnow} from './snow.js'
import {setupWishes} from './wishes.js'
import {setupSharing,guest,loadGuest} from './sharing.js'
import {createTree} from './scene.js'
import {winter,setupMusic} from './ambience.js'
import {setupPhotos} from './photos.js'
import {startHands} from './hands.js'
import homepage from '../demo/cards.json'

window.__handsOrigin = location.protocol==='file:' ? LIVE_ORIGIN : location.origin
const $=id=>document.getElementById(id),body=document.body
const canvas=$('tree'),viewer=$('viewer'),picture=viewer.querySelector('.picture')
const tree=createTree(canvas)
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
winter($('sky'))
const snowfall=createSnow($('snowfall'))
const hearts=createHearts($('hearts'))
const court=createCourtyard(tree)
const portraitButton=$('portraitAction')
const portrait=createPortrait(picture,state=>{
 const captions={loading:'正在唤醒照片…',playing:'显示原图',done:'再动一次',error:'重试人像动画'}
 portraitButton.hidden=!captions[state]
 portraitButton.disabled=state==='loading'
 portraitButton.querySelector('span').textContent=captions[state]||''
 picture.dataset.motion=state
})
function replay(){
 if(picture.dataset.motion==='playing'){
  portrait.stop()
  picture.dataset.motion='paused'
  portraitButton.hidden=false
  portraitButton.querySelector('span').textContent='再动一次'
 }else if(picture.dataset.motion==='paused')portrait.play(picture.querySelector('img'))
 else portrait.replay()
}
portraitButton.onclick=replay
function rainHearts(){
 court.spell('heart')
 hearts.cast()
}
$('love').onclick=rainHearts
window.addEventListener('pagehide',()=>{hearts.stop();portrait.stop()})
let snowing=false
function toggleSnow(){
 court.spell('snow')
 snowing=!snowing
 snowfall.setEnabled(snowing)
 const button=$('snow')
 button.setAttribute('aria-pressed',String(snowing))
 button.title=snowing?'停雪':'让雪落下来'
 button.setAttribute('aria-label',button.title)
}
$('snow').onclick=toggleSnow
let chosen=-1,lastAim=0
let expanded=false,photos=[],index=-1,holding=false,anim,closing=false,hands=null,noticeTimer
const tip=$('toggle').querySelector('span')
const displayWish=setupWishes()
function openWish(){
 if(guest&&!body.classList.contains('ready'))return
 if(viewer.open)finishView()
 clearAim()
 $('pointer').hidden=true
 $('pointer').classList.remove('pointing')
 $('notice').hidden=true
 court.spell('wish')
 displayWish()
}
$('signature').onclick=openWish
function toast(text,duration=2700){
 clearTimeout(noticeTimer)
 $('notice').hidden=false;$('notice').textContent=text
 noticeTimer=setTimeout(()=>$('notice').hidden=true,duration)
}
function toggle(value,spell=true){
 if(value)$('notice').hidden=true
 else clearAim()
 if(spell&&expanded!==!!value)court.spell(value?'open':'close')
 expanded=!!value
 tree.setExpanded(expanded);body.classList.toggle('expanded',expanded)
 tip.textContent=hands?(expanded?'食指对准金框，捏合放大':'张掌展开 · 1 祝福 · V 飘雪 · 比心落爱心'):(expanded?'轻点照片查看，点空白处收起':'拖动旋转，轻点展开')
 $('toggle').setAttribute('aria-label',expanded?'收起照片':'展开照片')
}
function centerOf(i){
 const {x,y}=tree.point(i),b=canvas.getBoundingClientRect()
 return 'translate('+(b.left+b.width*x-innerWidth/2)+'px,'+(b.top+b.height*y-innerHeight/2)+'px) scale(.095) rotate(8deg)'
}
function finishView(){
 portrait.stop()
 anim?.cancel();anim=null;tree.highlight(-1);index=-1;closing=false;holding=false
 if(viewer.open)viewer.close()
}
function hide(){
 if(index<0||closing)return
 closing=true
 anim?.cancel()
 anim=picture.animate([{transform:'rotate(-1.5deg)'},{transform:centerOf(index),opacity:.45}],{duration:reduced.matches?1:250,easing:'cubic-bezier(.45,.02,.45,1)',fill:'forwards'})
 anim.onfinish=finishView
}
function show(i,hand=false){
 if(!photos[i])return
 clearAim()
 const first=!viewer.open
 if(!first&&index===i&&!closing)return
 anim?.cancel();closing=false;holding=hand
 index=i;tree.highlight(i)
 const img=picture.querySelector('img'),data=photos[i]
 img.src=data.url
 img.alt='照片 '+(index+1);img.style.aspectRatio=data.w+' / '+data.h
 $('slide').textContent=(index+1)+' / '+photos.length
 $('prev').hidden=$('next').hidden=photos.length<2
 if(first)viewer.showModal()
 if(photos!==homepage)portrait.play(img)
 else portrait.stop()
 anim=picture.animate([{transform:first?centerOf(i):'scale(.96) rotate(-2deg)',opacity:first?.56:.2},{transform:'rotate(-1.5deg)',opacity:1}],{duration:reduced.matches?1:first?335:180,easing:'cubic-bezier(.17,.78,.22,1)'})
}
const step=n=>show((index+n+photos.length)%photos.length)
$('next').onclick=()=>step(1);$('prev').onclick=()=>step(-1)
viewer.querySelector('.close').onclick=hide
viewer.addEventListener('cancel',e=>{e.preventDefault();hide()})
let swipe=0
viewer.addEventListener('touchstart',e=>swipe=e.touches[0].clientX,{passive:true})
viewer.addEventListener('touchend',e=>{
 const d=e.changedTouches[0].clientX-swipe
 if(Math.abs(d)>42&&photos.length>1){if(e.cancelable)e.preventDefault();step(d>0?-1:1)}
},{passive:false})
viewer.onclick=e=>{
 if(e.target.closest('button,a'))return
 if(picture.contains(e.target)&&['done','paused','playing','error'].includes(picture.dataset.motion)){replay();return}
 hide()
}
if(guest){
 loadGuest(list=>{photos=list;tree.setPhotos(list);toggle(false)})
}else{
const src=document.currentScript.textContent
const template=BASE_TEMPLATE.replace('/*CODE*/',()=>src)
const changed=setupSharing()
setupPhotos({
 template, embedded:JSON.parse($('collection').textContent),toast,
 onChange(list){
  if(viewer.open)finishView()
  changed(list)
  photos=list.length?list:homepage
  tree.setPhotos(photos);toggle(false)
 }
})
}
$('toggle').onclick=()=>toggle(!expanded)
let drag,tapAllowed=false
canvas.onpointerdown=e=>{
 if(!e.isPrimary||e.button!==0)return
 drag={id:e.pointerId,x:e.clientX,y:e.clientY,last:e.clientX,moved:false}
 canvas.setPointerCapture?.(e.pointerId)
}
function pick(e){
 const b=canvas.getBoundingClientRect()
 return tree.pick((e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height)
}
canvas.onpointermove=e=>{
 if(drag&&drag.id===e.pointerId){
  const dx=e.clientX-drag.last
  if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>5)drag.moved=true
  if(drag.moved)tree.rotate(dx*5/Math.min(canvas.clientWidth,820))
  drag.last=e.clientX
 }else if(!drag&&e.pointerType==='mouse'){
  canvas.style.cursor=expanded&&pick(e)>=0?'zoom-in':'grab'
 }
}
canvas.onpointercancel=canvas.onlostpointercapture=()=>{drag=null}
canvas.onpointerup=e=>{
 if(!drag||drag.id!==e.pointerId)return
 tapAllowed=!drag.moved;drag=null
}
canvas.onclick=e=>{
 if(!tapAllowed&&window.PointerEvent)return
 tapAllowed=false
 const which=expanded?pick(e):-1
 if(which>=0)show(which)
 else toggle(!expanded)
}
window.addEventListener('keydown',e=>{
 if(viewer.open){
  if(e.key==='ArrowRight')step(1)
  if(e.key==='ArrowLeft')step(-1)
  return
 }
 if(document.querySelector('dialog[open]'))return
 if(e.key==='Escape')toggle(false)
 if(e.key==='ArrowRight'||e.key==='ArrowLeft')tree.rotate(e.key==='ArrowRight'?.28:-.28)
 if((e.key==='Enter'||e.key===' ')&&!e.target.closest('button,a')){
  e.preventDefault()
  if(expanded)show(0);else toggle(true)
 }
})
for(const d of document.querySelectorAll('dialog:not(#viewer)')){
 d.querySelectorAll('.close').forEach(b=>b.onclick=()=>d.close())
 d.addEventListener('click',e=>{
  if(e.target!==d||d.querySelector('.close')?.disabled)return
  const b=d.getBoundingClientRect()
  if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)d.close()
 })
}
$('help').onclick=()=>$('guide').showModal()
setupMusic($('music'),$('soundtrack'),toast)
const full=$('full')
if(!document.fullscreenEnabled)full.hidden=true
full.onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{toast('当前浏览器无法全屏显示')}}
document.addEventListener('fullscreenchange',()=>{
 const on=!!document.fullscreenElement
 full.querySelector('use').setAttribute('href',on?'#i-exit':'#i-full')
 full.title=on?'退出全屏':'进入全屏';full.setAttribute('aria-label',full.title)
})
const pointer=$('pointer'),handBtn=$('hands'),label=handBtn.querySelector('span')
function clearAim(){
 chosen=-1;tree.clearAim()
 $('aimFrame').hidden=true;$('pointer').classList.remove('onTarget')
}
function onHand({type,x,y,z,gap,tilt,pointing,wishProgress,victory,snowProgress,heartReady,heartProgress}){
 if(type==='parallax'){court.view(x,z);return}
 if(type==='move')court.point(x,y,tilt)
 else if(type==='lost')court.rest()
 else if(type==='pinch')court.spell('pinch')
 if(type==='heart'){
  if(document.querySelector('dialog[open]:not(#wishCard):not(#viewer)'))return
  if($('wishCard').open)$('wishCard').close()
  if(viewer.open)finishView()
  $('notice').hidden=true;clearAim();pointer.hidden=true
  rainHearts()
  return
 }
 if(type==='snow'){
  if(!document.querySelector('dialog[open]:not(#wishCard):not(#viewer)')){
   if($('wishCard').open)$('wishCard').close()
   if(viewer.open)finishView()
   $('notice').hidden=true;clearAim();pointer.hidden=true
   toggleSnow()
  }
  return
 }
 if(type==='wish'){
  if(!document.querySelector('dialog[open]:not(#wishCard):not(#viewer)'))openWish()
  return
 }
 if(document.querySelector('dialog:not(#viewer)[open]')){pointer.hidden=true;clearAim();return}
 if(type==='lost'){pointer.hidden=true;pointer.classList.remove('pointing','snowReady','heartReady')}
 if(viewer.open&&!holding){clearAim();return}
 if(type==='move'){
  pointer.hidden=viewer.open
  if(viewer.open)return
  const b=canvas.getBoundingClientRect()
  // Fit the useful part of the mirrored camera frame to the cloud on both phone and desktop.
  const u=.5+(x-.5)*Math.min(1.15,1.53*b.height/b.width)
  const v=.5+(y-.4)*.97
  pointer.style.left=b.left+b.width*u+'px';pointer.style.top=b.top+b.height*v+'px'
  pointer.classList.toggle('pointing',!!(pointing||victory||heartReady))
  pointer.classList.toggle('heartReady',!!heartReady)
  pointer.classList.toggle('snowReady',!!victory)
  if(pointing||victory||heartReady){
   clearAim()
   pointer.style.setProperty('--wishAngle',Math.round(360*((heartReady?heartProgress:victory?snowProgress:wishProgress)||0))+'deg')
   return
  }
  if(!expanded)return
  const target=tree.aim(u,v,gap<.66)
  if(!target){if(performance.now()-lastAim>140)clearAim();return}
  lastAim=performance.now();chosen=target.index
  const box=$('aimFrame');box.hidden=false
  box.style.left=(b.left+target.x)+'px';box.style.top=(b.top+target.y)+'px'
  box.style.width=(target.width+12)+'px';box.style.height=(target.height+12)+'px'
  box.style.transform='translate(-50%,-50%) rotate('+target.tilt+'rad)'
  pointer.classList.add('onTarget')
 }else if(type==='open'||type==='close'){
  if(holding&&type==='close')hide()
  court.spell(type);toggle(type==='open',false)
 }else if(type==='lost'){if(holding)hide();toggle(false,false)}
 else if(type==='pinch'){
  if(!expanded){toggle(true,false);toast('先对准照片，看到金框后再捏合',1650);return}
  if(chosen>=0&&performance.now()-lastAim<240){
   const hit=chosen;clearAim();pointer.hidden=true;show(hit,true)
  }else toast('请松开两指，食指对准照片出现的金框后再捏合',1900)
 }else if(type==='release'&&holding)hide()
}
function stopHands(){
 court.view(0,0);court.rest()
 clearAim()
 pointer.classList.remove('pointing','snowReady','heartReady')
 hands?.stop();hands=null
 if(holding)hide()
 pointer.hidden=true;label.textContent='开启手势';handBtn.setAttribute('aria-pressed','false')
 toggle(expanded)
}
handBtn.onclick=async()=>{
 if(hands){stopHands();toast('手势已关闭');return}
 handBtn.disabled=true;label.textContent='加载中…'
 try{
  let shown=-1
  hands=await startHands({onAction:onHand,onProgress:n=>{
   if(n>shown){shown=n;label.textContent=n>=96?'初始化…':'加载 '+n+'%'}
  },onStatus:text=>{
   if(text.includes('请允许'))label.textContent='等待授权'
   if(text.includes('中断'))stopHands()
   toast(text,3800)
  }})
  label.textContent='关闭手势';handBtn.setAttribute('aria-pressed','true');toggle(expanded)
 }catch(e){toast(e.message,5000);stopHands()}
 finally{handBtn.disabled=false}
}
window.addEventListener('pagehide',stopHands)
document.addEventListener('visibilitychange',()=>{if(document.hidden&&hands)stopHands()})

export function winter(canvas){
 const ctx=canvas.getContext("2d"),motion=matchMedia('(prefers-reduced-motion: reduce)')
 let stars=[],W,H,t=0,prev=0
 const rnd=Math.random
 function resize(){
  let s=Math.min(1.6,devicePixelRatio||1)
  W=canvas.clientWidth;H=canvas.clientHeight
  canvas.width=W*s;canvas.height=H*s;ctx.setTransform(s,0,0,s,0,0)
  stars=Array.from({length:Math.min(980,Math.round(W*H/2070))},(_,i)=>{
   const x=rnd()*W,y=rnd()*H
   return {x,y,r:.3+rnd()**4*1.42,speed:rnd()*7+2,phase:rnd()*6.28,kind:i%26===0?'spark':i%17===0?'orb':'snow'}
  })
  paint()
 }
 function paint(){
  ctx.clearRect(0,0,W,H)
  for(const a of stars){
   let {x,y,r,speed,phase,kind}=a
   x+=Math.sin(t*.13+phase)*13
   y=((y+t*speed)%(H+40))-20
   let light=(.6+.4*Math.sin(t*.83*speed/6+phase))
   ctx.globalAlpha=light*.77+.06
   ctx.fillStyle=speed>5?'#ffd597':'#ffedd4'
   if(kind==='spark'||kind==='orb'){
    let sparkle=kind==='spark',b=(sparkle?12:22)*(r+.5)
    let g=ctx.createRadialGradient(x,y,0,x,y,b)
    g.addColorStop(0,sparkle?'#ffe5a399':'#fca76733')
    g.addColorStop(.22,sparkle?'#ffbc5f35':'#ffa55122')
    g.addColorStop(1,'#ff8d4800')
    ctx.fillStyle=g;ctx.fillRect(x-b,y-b,b*2,b*2)
    if(sparkle){
     let l=b*.55
     ctx.fillStyle='#fff0c9'
     ctx.beginPath();ctx.moveTo(x-l*.74,y);ctx.quadraticCurveTo(x,y,x,y-l);ctx.quadraticCurveTo(x,y,x+l*.74,y);ctx.quadraticCurveTo(x,y,x,y+l);ctx.quadraticCurveTo(x,y,x-l*.74,y);ctx.fill()
    }
   }else{
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill()
   }
  }
  ctx.globalAlpha=1
 }
 function loop(now){requestAnimationFrame(loop);if(document.hidden||motion.matches||now-prev<45)return;t+=Math.min(100,now-prev)*.001;prev=now;paint()}
 new ResizeObserver(resize).observe(canvas);resize();requestAnimationFrame(loop)
}

export const trackURL = (!BUNDLED_MP3 || location.protocol==='file:' ? LIVE_ORIGIN : location.origin) + '/music/christmas.mp3'
export function setupMusic(button,player,toast){
 const title='All I Want for Christmas Is You'
 const track=title+' · Mariah Carey'
 let cycle=0, announced=false
 function state(active,waiting=false){
  const label=(active?'暂停':'播放')+'《'+title+'》 · Mariah Carey'
  button.setAttribute('aria-pressed',String(active))
  button.setAttribute('aria-busy',String(waiting))
  button.querySelector('use').setAttribute('href',active?'#i-pause':'#i-music')
  button.title=label
  button.setAttribute('aria-label',label)
 }
 function failed(){
  cycle++
  player.pause()
  state(false)
  toast('音乐暂时无法播放，请再点一次音符重试')
 }
 player.volume=.62
 player.addEventListener('pause',()=>{if(player.paused)state(false)})
 player.addEventListener('playing',()=>{
  if(player.paused)return
  state(true)
  if(!announced){
   announced=true
   toast('♫  '+track,2300)
  }
  try {
   if('mediaSession' in navigator)navigator.mediaSession.metadata=new MediaMetadata({title,artist:'Mariah Carey',album:'Merry Christmas'})
  }catch{}
 })
 player.addEventListener('error',failed)
 player.addEventListener('waiting',()=>{if(!player.paused)state(true,true)})
 button.onclick=async()=>{
  const request=++cycle
  if(!player.paused){player.pause();state(false);return}
  if(!player.hasAttribute('src'))player.src=trackURL
  else if(player.error)player.load()
  state(true,true)
  try{await player.play()}catch(e){
   if(request===cycle&&e.name!=='AbortError')failed()
  }
 }
 state(false)
}

// A brilliant cut, viewed at different angles. Build the facets once per
// page instead of requesting another WebGL context on a phone.
const TAU=2*Math.PI, N=27, CELL=128
const {sin,cos,random}=Math
const clamp=x=>Math.min(1,Math.max(0,x))

function crystal(ctx,yaw,hue){
  const half=[[0,-.206],[.092,-.344],[.208,-.4],[.325,-.393],[.426,-.331],[.486,-.235],[.495,-.124],[.461,-.015],[.332,.153],[0,.489]]
  const contour=half.concat(half.slice(1,-1).reverse().map(([x,y])=>[-x,y]))
  const c=cos(yaw),s=sin(yaw)
  const project=(x,y,z)=>[x*c+z*s,y,z*c-x*s]
  const ring=(k,z)=>contour.map(([x,y])=>project(x*k,y*k,z))
  const side=ring(.99,-.04),belt=ring(1,.045),bevel=ring(.85,.126),table=ring(.65,.164)
  const facets=[]
  function face(a,b,d,offset){
    const ux=b[0]-a[0], uy=b[1]-a[1], uz=b[2]-a[2]
    const vx=d[0]-a[0], vy=d[1]-a[1], vz=d[2]-a[2]
    const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx
    if(z<=0)return
    const norm=Math.hypot(x,y,z)
    const key=clamp((-.44*x-.74*y+.50*z)/norm)
    const rim=clamp((.83*x-.26*y+.49*z)/norm)
    const fire=clamp((-.64*x+.64*y+.43*z)/norm)
    const l=38+key*34+key**8*23+25*rim**5+35*fire**6+offset
    facets.push({p:[a,b,d],z:(a[2]+b[2]+d[2])/3,fill:'hsl('+(hue+13*y/norm+8*key)+',96%,'+Math.min(99,l)+'%)'})
  }
  const center=project(0,.024,.244)
  for(let i=0;i<contour.length;i++){
    const j=(i+1)%contour.length
    for(const [outer,inner,k] of [[side,belt,1],[belt,bevel,12],[bevel,table,-5]]){
      face(outer[i],outer[j],inner[i],k)
      face(inner[i],outer[j],inner[j],k+(i%2?11:-9))
    }
    face(table[i],table[j],center,i%2?5:-4)
  }
  ctx.lineJoin='round'
  const path=points=>{
    ctx.beginPath()
    for(const [x,y] of points)ctx.lineTo(x,y)
    ctx.closePath()
  }
  path(belt)
  ctx.fillStyle='hsl('+hue+',90%,54%)'
  ctx.fill()
  for(const {p,fill} of facets.sort((a,b)=>a.z-b.z)){
    path(p)
    ctx.lineWidth=.013
    ctx.fillStyle=ctx.strokeStyle=fill
    ctx.stroke();ctx.fill()
  }
  path(bevel)
  ctx.lineWidth=.012;ctx.strokeStyle='#fff2ffa8';ctx.stroke()
  const p=bevel[yaw<0?3:bevel.length-3]
  ctx.fillStyle='#fff'
  ctx.beginPath();ctx.arc(p[0],p[1],.034,0,TAU);ctx.fill()
}
function textures(){
  const sprite=document.createElement('canvas')
  sprite.width=CELL*9;sprite.height=CELL*7
  const g=sprite.getContext('2d')
  for(let i=0;i<=2*N;i++){
    g.save()
    g.translate((i%9+.5)*CELL,(Math.floor(i/9)+.5)*CELL)
    g.scale(CELL/2.05,CELL/2.05)
    const halo=g.createRadialGradient(0,0,0,0,0,1)
    halo.addColorStop(0,'#f0ceffff');halo.addColorStop(.34,'#c087ff98')
    halo.addColorStop(.58,'#a354ff36');halo.addColorStop(1,'#9b64ff00')
    g.fillStyle=halo;g.fillRect(-1,-1,2,2)
    if(i===2*N){
      g.fillStyle='#fff5ff'
      g.beginPath();g.moveTo(0,-.94)
      for(let j=0;j<4;j++){
        g.bezierCurveTo(.04,-.07,.06,-.04,.94,0)
        g.rotate(TAU/4)
      }
      g.fill()
    }else crystal(g,((i%N)/(N-1)-.5)*2.32,i<N?263:279)
    g.restore()
  }
  return sprite
}
export function createHearts(canvas){
  const ctx=canvas.getContext('2d')
  const motion=matchMedia('(prefers-reduced-motion: reduce)')
  let sprites,items=[],frame=0,last=0,w=0,h=0,scale=1
  function resize(){
    w=canvas.clientWidth||innerWidth;h=canvas.clientHeight||innerHeight
    const dpr=Math.min(devicePixelRatio||1,1.8,Math.sqrt(2300000/(w*h)))
    scale=Math.min(1.2,Math.max(.69,Math.sqrt(w*h)/970))
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)
    ctx.setTransform(dpr,0,0,dpr,0,0)
  }
  function stamp(id,x,y,size,opacity){
    if(opacity<.017)return
    ctx.globalAlpha=Math.min(1,opacity)
    ctx.drawImage(sprites,(id%9)*CELL,Math.floor(id/9)*CELL,CELL,CELL,x-size/2,y-size/2,size,size)
  }
  function draw(now){
    if(now-last<30){frame=requestAnimationFrame(draw);return}
    last=now
    ctx.clearRect(0,0,w,h)
    let active=false
    for(const p of items){
      const t=(now-p.start)/p.life
      if(t>1.14)continue
      active=true
      if(t<0)continue
      const u=Math.min(1,t),wave=p.phase+u*7
      // Integrated constant gravity with linear drag, normalized at impact.
      const travel=.32*u+.68*(2*u-1+Math.exp(-2*u))/(1+Math.exp(-2))
      const x=w*p.x+(p.still?0:scale*(p.drift*u+p.swing*sin(wave)))
      const y=p.still?p.floor*h+u*12:p.floor*h*travel-32*(1-travel)
      const r=p.size*scale
      const edge=clamp(3.4*Math.abs(x/w-.5)+.6*Math.abs(y/h-.5))
      const alpha=p.opacity*(.33+.67*edge)
      const spark=2*N
      if(t>1){
        if(p.still)continue
        const v=(t-1)/.14
        for(let j=-1;j<=1;j++){
          const leap=(4*v*(1-v))*(j===0?1:.49)
          stamp(spark,x+j*r*1.14*v,y-r*leap,r*(.61-.27*v),alpha*(1-v))
        }
        continue
      }
      const a=alpha*(p.still?Math.sin(Math.PI*t):clamp(t*10))
      if(!p.still&&p.depth>.34){
        const speed=(.32+.68*2*(1-Math.exp(-2*u))/(1+Math.exp(-2)))*h*p.floor
        for(let j=1;j<=3;j++){
          const k=j+((5*t+p.depth)%1)
          stamp(spark,x+sin(wave*3+j)*k*2,y-k*(r*.24+speed*.016),r*(.46-.073*k),a*(1-k*.19))
        }
      }
      const yaw=p.still?.25:p.turn*sin(wave+p.phase)
      const id=p.tint+Math.round((.5+.5*yaw)*(N-1))
      ctx.save()
      ctx.translate(x,y)
      ctx.rotate(p.tilt+(p.still?0:.44*cos(wave)))
      stamp(id,0,0,r*2.05,a)
      const blink=p.still?0:Math.max(0,cos(wave*2+p.phase))**12
      stamp(spark,-r*.29,r*-.32,r*1.09,a*blink)
      ctx.restore()
    }
    ctx.globalAlpha=1
    if(active)frame=requestAnimationFrame(draw)
    else stop()
  }
  function stop(){
    cancelAnimationFrame(frame)
    frame=last=0
    items=[]
    window.removeEventListener('resize',resize)
    canvas.width=canvas.height=1
  }
  function cast(){
    if(!ctx)return
    if(!sprites)sprites=textures()
    if(!frame){resize();window.addEventListener('resize',resize)}
    const still=motion.matches
    const count=still?18:Math.round(Math.min(224,92+w*h/9200))
    const now=performance.now()
    items=items.filter(p=>now<p.start+p.life)
      .sort((a,b)=>a.start-b.start).slice(-Math.floor(count*.42))
    for(let i=0;i<count;i++){
      const depth=random(),phase=random()*TAU
      const x=(i+random())/count
      items.push({
        depth,phase,x,tint:random()<.53?0:N,still,
        size:10+(16+random()*15)*depth**1.5,opacity:.61+depth*.37,
        tilt:(random()-.5)*.54,turn:.36+random()*.63,
        drift:(random()-.5)*63,swing:8+random()*23,
        floor:still?.16+.63*random():.73+.15*depth+.05*random(),
        start:now+random()*(still?280:i%7===0?140:2810),
        life:still?1420:2740-970*depth+random()*525
      })
    }
    items.sort((a,b)=>a.depth-b.depth)
    if(!frame)frame=requestAnimationFrame(draw)
  }
  return {cast,stop}
}

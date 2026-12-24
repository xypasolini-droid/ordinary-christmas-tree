import * as THREE from 'three';

const TAU = Math.PI * 2, sin = Math.sin, cos = Math.cos;
const mix = (a,b,t) => a+(b-a)*t;
const clamp = (v,min,max) => Math.min(max,Math.max(min,v));
const mobile = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
const TILE = mobile ? 128 : 256, COLUMNS = 8, PHOTO = 32;
const white = '#fffce9', brass = '#e5ab5c';
const light = ['#fffaf0','#ffcb79','#ff9745','#ffd6bd','#ff7662'];

function paint(texture, n, draw) {
  const ctx = texture.getContext('2d');
  ctx.save();
  ctx.translate((n%COLUMNS+.5)*TILE,(Math.floor(n/COLUMNS)+.5)*TILE);
  ctx.scale(TILE/256,TILE/256);
  ctx.beginPath(); ctx.rect(-128,-128,256,256); ctx.clip();
  ctx.clearRect(-128,-128,256,256);
  draw(ctx);
  ctx.restore();
}
function stops(g, colors) {
  colors.forEach((c,i)=>g.addColorStop(i/(colors.length-1),c));
  return g;
}
function dot(g,x,y,r,fill) {
  g.beginPath(); g.arc(x,y,r,0,TAU); g.fillStyle=fill; g.fill();
}
function shape(g,pts,color,stroke,size) {
  g.beginPath();
  pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));
  g.closePath();
  if(color){g.fillStyle=color;g.fill()}
  if(stroke){g.lineWidth=size;g.strokeStyle=stroke;g.stroke()}
}
function fire(g,c=light[1],r=126) {
  const grad=g.createRadialGradient(0,0,0,0,0,r);
  [1,.64,.32,.14,.057,.021,.008,0].forEach((a,i)=>grad.addColorStop(i/7,c+Math.round(a*255).toString(16).padStart(2,'0')));
  dot(g,0,0,r,grad);
}
function spark(g,ratio=1){
  fire(g,light[1],91);
  g.scale(ratio,1);
  g.fillStyle=white;
  g.beginPath();
  g.moveTo(0,-126);
  for(let i=0;i<4;i++) {
    g.bezierCurveTo(4,-9,6,-5,126,0);
    g.rotate(Math.PI/2);
  }
  g.fill(); dot(g,0,0,10,'white');
}
function bauble(g,n) {
  const colors=[
    ['#fff5ba','#fffce4','#ffc858','#8e431c','#38110a','#e18f30','#ffdc7f','#fff2bc','#f0932c'],
    ['#ffffff','#fffdee','#fce8cb','#c99867','#723421','#e7ac7a','#ffedd2','#fff7e1','#e4bc8c'],
    ['#ffb795','#ff6444','#c7190c','#830608','#3a0306','#8b0006','#cc0a0a','#f14320','#ff9273'],
    ['#ffdfbc','#ffb087','#cb5632','#6d1c11','#31100b','#b44e27','#faa975','#ffe7ae','#dc673a']
  ][n];
  // A polished sphere, with a reflected horizon and a narrow gold crown.
  g.save();
  g.translate(0,7);
  g.fillStyle=stops(g.createLinearGradient(-18,0,18,0),['#914320','#fffed5','#c5802b','#ffdc71']);
  g.fillRect(-18,-126,36,25);
  g.lineWidth=3;g.strokeStyle=brass;g.beginPath();g.arc(0,-128,7,0,TAU);g.stroke();
  g.save();
  dot(g,0,0,112,stops(g.createLinearGradient(-20,-115,22,110),colors));
  g.clip();
  dot(g,0,0,115,stops(g.createRadialGradient(-14,-16,20,0,0,116),['#24090000','#24090018','#2200028c','#e565151a','#fff3aab0']));
  const glint=g.createRadialGradient(-54,-69,1,-54,-69,53);
  dot(g,-54,-69,53,stops(glint,['#ffffff','#fffcdbb5','#ffcd7300']));
  g.rotate(.35);
  g.fillStyle='#fffdeb';
  g.beginPath();g.ellipse(-68,-36,13,20,.35,0,TAU);g.fill();
  g.fillStyle='#fffbd68c';g.beginPath();g.ellipse(53,-73,30,6,.5,0,TAU);g.fill();
  dot(g,39,68,8,'#fff7cdcc');
  g.restore(); g.restore();
}
function jewel(g,n=0){
  const a=[[-6,-124],[83,-13],[4,124],[-82,-7]], b=[-18,-2];
  const colors=[['#fffbd3','#e79443','#983913','#ffd374'],['white','#ffe2c5','#ad623b','#ffe39e'],['#ffe6bb','#df2212','#7a0611','#ff632f']][n];
  for(let i=0;i<4;i++)shape(g,[a[i],a[(i+1)%4],b],colors[i]);
  shape(g,a,null,'#ffde87',5);
}
function star(g) {
  g.lineWidth=2.2;g.strokeStyle='#fff5c8';
  g.beginPath();g.arc(0,0,107,0,TAU);g.stroke();
  g.lineWidth=1;g.strokeStyle='#ffd887ba';
  g.beginPath();g.arc(0,0,117,-1.62,4.05);g.stroke();
  for(const a of [0.83,3.97]) dot(g,117*cos(a),117*sin(a),3.4,'#fffcca');
  const points = Array.from({length:10},(_,i)=>{
    const a=i*TAU/10,r=i%2?40:88;
    return [sin(a)*r,-cos(a)*r+5];
  });
  g.shadowColor='#ffb442'; g.shadowBlur=29;
  shape(g,points,'#fffbcf',white,2.5);
  g.shadowBlur=0;
  for(let i=0;i<10;i++){
    const hue=['#fffef3','#ffffef','#fff3b5','#fffcda','#ffcb70','#fff9cc','#ffc769','#fff7b7','#fffded','#ffeb9f'][i];
    shape(g,[[0,3],points[i],points[(i+1)%10]],hue);
  }
  fire(g,light[0],56);
}
// Spruce tips, photographed from different angles by the virtual camera.
// Draw individual needles once into the atlas, then arrange them in whorls.
function fir(g,mode){
 let seed=93+mode*451
 const random=()=>((seed=seed*16807%2147483647)/2147483647)
 const line=(x,y,u,v,w,col)=>{
  g.lineWidth=w;g.strokeStyle=col;g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke()
 }
 const shade=['#03151c','#0c2729','#133737','#16433e','#205350','#42655d','#869d91']
 g.lineCap='round'
 function stem(x,y,a,len,depth,light){
  const ex=x+cos(a)*len,ey=y+sin(a)*len
  line(x,y,ex,ey,depth*3+3,depth>0?'#11232a':'#0b2429')
  if(depth>0){
   for(let j=0;j<8;j++){
    const t=.06+.11*j
    for(const sign of [-1,1]){
     const angle=a+sign*(.44+random()*.57)
     stem(x+(ex-x)*t,y+(ey-y)*t,angle,len*(.34+random()*.14)*(1-.65*t),depth-1,light+random()*.9)
    }
   }
   return
  }
  for(let j=0;j<18;j++){
   const t=random(),u=x+(ex-x)*t,v=y+(ey-y)*t
   const b=a+(random()-.5)*2.58,d=(7+random()*10)*(1-.4*t)
   const tone=clamp(Math.floor(light+random()*3+(b<0?.85:0)),0,6)
   line(u,v,u+cos(b)*d,v+sin(b)*d,1.45+random()*1.2,shade[tone])
  }
 }
 g.scale(.94,1)
 stem(-108,-10,.12,212,2,mode===0?-.6:mode===1?.2:.88)
 if(mode===2){
  for(let i=0;i<55;i++){
   const x=random()*190-98,y=-32+random()*35+.09*x
   dot(g,x,y,random()*2.3,'#a6c0cead')
  }
 }
}
function atlas(){
  const map=document.createElement('canvas');
  map.width=map.height=TILE*COLUMNS;
  light.forEach((h,i)=>{
    paint(map,i,g=>dot(g,0,0,117,h));
    paint(map,i+5,g=>fire(g,h));
    paint(map,i+10,g=>{
      fire(g,h);dot(g,0,0,32,h);dot(g,0,0,20,i===4?'#ffdab1':white);
    });
  });
  for(let i=0;i<4;i++)paint(map,15+i,g=>bauble(g,i));
  for(let i=0;i<3;i++)paint(map,19+i,g=>jewel(g,i));
  paint(map,22,g=>spark(g,.64));paint(map,23,g=>spark(g));paint(map,24,star);
  paint(map,25,g=>{g.fillStyle='#fff9db';g.fillRect(-127,-127,254,254)});
  paint(map,26,g=>{g.fillStyle=stops(g.createLinearGradient(0,-127,0,127),['#ffb25900','#ffae4629','#fffbd0','#ffae4629','#ffb25900']);g.fillRect(-127,-127,254,254)});
  paint(map,27,g=>{fire(g,'#371109');});
  for(let i=0;i<3;i++)paint(map,28+i,g=>fir(g,i));
  paint(map,31,g=>{
    dot(g,0,0,120,stops(g.createRadialGradient(0,0,0,0,0,120),['#041016','#05151c','#0b2422ee','#0a232200']))
  });
  return map;
}

function photoTile(map,n,img,ratio) {
  paint(map,PHOTO+n,g=>{
    const d = Math.max(1,ratio), width=240, height=240;
    const x=10*d, y=10*d/ratio;
    g.translate(-120,-120);
    g.fillStyle=stops(g.createLinearGradient(-32,0,217,275),['#ffa954','#ffed9b','#ffffff','#ffc471','#9d4118','#ffde82','#ffe0a2']);
    g.fillRect(0,0,width,height);
    g.strokeStyle='#fff3b3';g.lineWidth=2;g.strokeRect(2,2,width-4,height-4);
    g.fillStyle='#572918';g.fillRect(x-2,y-2,width-2*x+4,height-2*y+4);
    const w=width-x*2,h=height-y*2, r=img.naturalWidth/img.naturalHeight;
    const rw=Math.min(1,ratio/r),rh=Math.min(1,r/ratio);
    g.drawImage(img,(1-rw)*img.naturalWidth/2,(1-rh)*img.naturalHeight/2,rw*img.naturalWidth,rh*img.naturalHeight,x,y,w,h);
  });
}

// The same projected quads are used for WebGL and canvas fallback. One texture
// atlas and a single instanced draw per frame keep the light trails affordable.
function makeRenderer(canvas,map){
  let gl;
  try {
    gl=canvas.getContext('webgl2',{alpha:true,antialias:false,premultipliedAlpha:true,depth:false,stencil:false});
    if(gl) return makeWebGL(canvas,map,gl);
  } catch {
    // Some embedded browsers throw instead of returning null.
  }
  return make2D(canvas,map,!!gl);
}
function make2D(target,map,hasGL){
  // A canvas that has acquired WebGL cannot be rebound as 2D. Leave the
  // original in place for layout and pointer events, draw just behind it.
  const canvas=hasGL ? document.createElement('canvas') : target;
  if(hasGL) {
    canvas.setAttribute('aria-hidden','true');
    canvas.style.cssText='position:absolute;pointer-events:none';
    target.parentNode.insertBefore(canvas,target);
    target.style.opacity='0';
    target.width=target.height=1;
  }
  const ctx=canvas.getContext('2d');
  let scale=1;
  return {fallback:true,resize(w,h,s){
    if(hasGL){
      canvas.style.top=target.offsetTop+'px';
      canvas.style.left=target.offsetLeft+'px';
      canvas.style.width=w+'px';
      canvas.style.height=h+'px';
    }
    canvas.width=Math.round(w*s);canvas.height=Math.round(h*s);scale=s;
  },draw(data,count){
    ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,canvas.width,canvas.height);
    for(let i=0;i<count*8;i+=8){
      const k=data[i+6];
      ctx.globalAlpha=data[i+7];
      ctx.setTransform(data[i+2]*scale,data[i+3]*scale,data[i+4]*scale,data[i+5]*scale,data[i]*scale,data[i+1]*scale);
      ctx.drawImage(map,k%8*TILE,(k>>3)*TILE,TILE,TILE,-.5,-.5,1,1);
    }
  },update(){},dispose(){
    if(hasGL){canvas.remove();target.style.opacity='';}
  }};
}
function makeWebGL(canvas,map,gl){
  const renderer=new THREE.WebGLRenderer({canvas,context:gl,alpha:true,antialias:false,premultipliedAlpha:true});
  renderer.setClearColor(0,0);
  const geometry=new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array([-.5,-.5,0, .5,-.5,0, .5,.5,0, -.5,.5,0]),3));
  geometry.setIndex([0,1,2,2,3,0]);
  const size=new THREE.Vector2();
  const tex=new THREE.CanvasTexture(map);
  tex.premultiplyAlpha=true;
  tex.flipY=false;
  tex.minFilter=THREE.LinearMipmapLinearFilter;
  const mat=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,depthTest:false,premultipliedAlpha:true,side:THREE.DoubleSide,forceSinglePass:true,
    uniforms:{uSize:{value:size},uMap:{value:tex}},
    vertexShader:`
      uniform vec2 uSize;
      attribute vec4 q;
      attribute vec4 t;
      varying vec2 vUV;
      varying float opacity;
      varying vec2 streak;
      void main() {
        vec2 p=q.xy+q.zw*position.x+t.xy*position.y;
        gl_Position=vec4((p/uSize-.5)*vec2(2.,-2.),0.,1.);
        vUV=(vec2(mod(t.z,8.),floor(t.z/8.))+.5+position.xy*.994)/8.;
        opacity=t.w;
        streak=vec2(t.z==25.?1.:0.,position.y);
      }`,
    fragmentShader:`
      uniform sampler2D uMap;
      varying vec2 vUV;
      varying float opacity;
      varying vec2 streak;
      void main() {
        if (streak.x > .5) {
          float d=abs(streak.y)*8.;
          float a=exp(-2.9*d*d);
          float b=.48*exp(-.26*d*d);
          gl_FragColor=mix(vec4(1.,.64,.19,1.)*b,vec4(1.,.996,.84,1.),a)*opacity;
        } else {
          gl_FragColor=texture2D(uMap,vUV,-.35)*opacity;
        }
      }`
  });
  const scene=new THREE.Scene(),cam=new THREE.OrthographicCamera(-1,1,1,-1,0,2);
  const mesh=new THREE.Mesh(geometry,mat);
  mesh.frustumCulled=false;
  scene.add(mesh);
  let buffer;
  return {fallback:false,resize(w,h,s){
    size.set(w,h);renderer.setPixelRatio(s);renderer.setSize(w,h,false)
  },draw(data,count){
    if(!buffer){
      buffer=new THREE.InstancedInterleavedBuffer(data,8);
      buffer.setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute('q',new THREE.InterleavedBufferAttribute(buffer,4,0));
      geometry.setAttribute('t',new THREE.InterleavedBufferAttribute(buffer,4,4));
    }
    geometry.instanceCount=count;
    buffer.needsUpdate=true;
    renderer.render(scene,cam);
  },update(){tex.needsUpdate=true},dispose(){geometry.dispose();tex.dispose();mat.dispose();renderer.dispose()}};
}

export function createTree(canvas){
  let seed=428475;
  function rand(){seed=(seed*16807)%2147483647;return seed/2147483647}
  const map=atlas();
  let renderer=makeRenderer(canvas,map), soft=renderer.fallback;
  const particles=[],ribbons=[],dust=[];
  const triangle = t => .034 + Math.pow(t,.93)*1.31 + .028*sin(t*TAU*5+.8);
  const sphere = t => Math.sqrt(Math.max(0,4*t*(1-t)));
  function orb(a,r,y){return [sin(a)*r,y,cos(a)*r]}
  function particle(kind,s,o,t,a,rad,halo=0,far=1,offset=0){
    const [x,y,z]=orb(a,rad,1.72-3.94*t+offset);
    const u=.8*rand()+.2*t, b=a+(rand()-.5)*1.45;
    const [X,Y,Z]=orb(b,3.34*far*sphere(u),1.76-3.8*u);
    particles.push({x,y,z,X,Y,Z,kind,s,o,halo,phase:rand()*TAU,rate:1+rand()*2.2});
  }
  // Densely lit core. Reveal patches of the interior between the coils.
  for(let i=0;i<(soft?1800:4190);i++){
    const t=Math.pow(rand(),.68), a=rand()*TAU;
    const r=(.18+.83*Math.pow(rand(),.4))*triangle(t);
    const weight=.55+.45*sin(t*32+a);
    const hue=rand()<.3?0:rand()<.46?1:rand()<.87?2:3;
    particle(hue,.006+rand()**4*.026,.28+rand()*.54,t,a,r,0,.34+.68*rand(),weight*.06);
  }
  for(let i=0;i<(soft?160:760);i++){
    const t=rand()**.74,a=rand()*TAU;
    const r=triangle(t)*(.65+.55*rand())+.036;
    const hue=rand()<.42?0:rand()<.7?1:rand()<.88?2:3;
    particle(hue,.009+rand()**3*.043,.42+rand()*.58,t,a,r,0,.8+rand()*.32,rand()*.12-.04);
  }
  // Loose groups of bulbs trace the branch tips, alternating soft ivory and gold.
  for(let i=0;i<(soft?545:920);i++){
    const t=.012+.975*rand()**.7;
    const a=(t*5.05+rand()*.29)*TAU;
    const hue=rand()<.32?0:rand()<.68?1:rand()<.94?2:4;
    particle(10+hue,.054+rand()**2*.151,.56+.44*rand(),t,a,triangle(t)*(.5+.56*rand()),rand()<.27?.25:0,.42+.6*rand(),.12*(rand()-.5));
  }
  // Glass ornaments and hanging cut crystals.
  for(let i=0;i<(soft?240:372);i++){
    const t=.024+rand()**.63*.96,a=rand()*TAU;
    const r=triangle(t)*(.6+.41*rand());
    const h=rand();
    const kind=h<.43?15:h<.69?16:h<.82?17:18;
    const s=(.027+rand()**2*.095)*(.66+.4*t);
    particle(kind,s,1,t,a,r,.13,.65+.37*rand());
  }
  for(let i=0;i<112;i++){
    const t=rand()**.6,a=rand()*TAU;
    particle(rand()<.46?19:rand()<.86?20:21,.027+rand()**1.5*.079,1,t,a,triangle(t)*(.79+.31*rand())+.03,0,.72+.36*rand());
  }
  for(let i=0;i<82;i++){
    const t=rand()**.74,a=rand()*TAU;
    particle(rand()<.5?22:23,.082+.18*rand()**2,.99,t,a,triangle(t)*(.68+.4*rand())+.04,.17,.6+.48*rand());
  }
  for(let i=0;i<86;i++){
    const t=rand()**.8,a=rand()*TAU;
    particle(rand()<.44?6:7,.2+.7*rand(),.09+.19*rand(),t,a,triangle(t)*(.08+.78*rand()),0,.18+.77*rand());
  }
  for(let i=0;i<(soft?128:350);i++){
    dust.push({a:rand()*TAU,t:rand(),r:rand()**2,s:.006+.026*rand()**3,k:rand()<.13?22:rand()<.5?0:1,v:.007+.024*rand(),phase:rand()*TAU});
  }
  for(const [turns,offset,ramp,weight,beaded] of [
    [4.34,.08,.19,1.26,false],[4.4,.23,.12,.65,false],
    [-3.28,.72,.11,.81,false],[2.23,.68,.215,.71,false],
    [-5.07,.35,.06,.86,true]
  ]){
    const path=[];
    const n=Math.floor((soft?54:113)*Math.abs(turns));
    for(let j=0;j<=n;j++){
      const t=j/n,b=t*TAU;
      const a=b*turns+offset*TAU+.25*sin(b*1.42);
      const r=.033+1.38*t**.91 + ramp*sin(Math.PI*t)**.67 + .046*sin(b*3+offset);
      const y=1.82-4*t+.052*sin(a*.72);
      const [x,,z]=orb(a,r,y);
      const [X,Y,Z]=orb(a+.52,(2.45+.36*sin(b*2+offset))*sphere(t),1.68-3.61*t+.24*sin(b*1.07+offset));
      path.push({x,y,z,X,Y,Z,t});
    }
    ribbons.push({path,weight,beaded,offset});
  }

  const tips=[]
  for(let row=0;row<25;row++){
   const v=(row+.4)/25, count=Math.floor(9+v*28)
   for(let i=0;i<count;i++){
    const a=(i+rand()*.35)*TAU/count+row*1.77
    const t=v+rand()*.022
    const radius=triangle(t)*(.65+rand()*.21)
    tips.push({a,t,radius,size:(.26+t*.39)*(.81+rand()*.38),type:28+Math.floor(rand()*2.45)})
   }
  }
  let viewX=0,viewZ=0
  let w=1,h=1,pixels=1,fit=1,cloudFit=1,unit=1;
  let cards=[],aimed=-1,hidden=-1,expand=false,progress=0,angle=0,clock=0,touch=0;
  let frame,lastTime=0,dead=false;
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  function resize(){
    w=canvas.clientWidth || 1;
    h=canvas.clientHeight || 1;
    pixels=Math.min(window.devicePixelRatio || 1, soft?1.4:mobile?1.85:2.3, Math.sqrt((mobile?2000000:4300000)/(w*h)));
    unit=h/5.73;
    fit=Math.min(1,w/h*1.68);
    cloudFit=Math.min(1,w/h*.72);
    try { renderer.resize(w,h,pixels); } catch (err) { fallback(err); }
  }
  function fallback(err) {
    if(soft) throw err;
    soft=true;
    try { renderer.dispose(); } catch {}
    renderer=make2D(canvas,map,true);
    resize();
  }
  function contextLost(){if(!dead && !soft) fallback();}
  if(!soft)canvas.addEventListener('webglcontextlost',contextLost);
  const observer=new ResizeObserver(resize);
  observer.observe(canvas);resize();

  // Back-to-front depth buckets allow light and the solid ornaments to occlude one another.
  const COUNT=17500,LAYERS=96;
  const data=new Float32Array(COUNT*8), sorted=new Float32Array(COUNT*8);
  const start=new Int32Array(LAYERS),end=new Int32Array(LAYERS),next=new Int32Array(COUNT);
  let count=0;
  function quad(x,y,ux,uy,vx,vy,k,o,z){
    if(o<.015 || count>=COUNT)return;
    const i=count*8;
    data[i]=x;data[i+1]=y;data[i+2]=ux;data[i+3]=uy;
    data[i+4]=vx;data[i+5]=vy;data[i+6]=k;data[i+7]=Math.min(o,1);
    const bucket=clamp(Math.floor(z*12+48),0,LAYERS-1);
    if(start[bucket]===-1)start[bucket]=count;
    else next[end[bucket]]=count;
    end[bucket]=count;
    next[count++]=-1;
  }
  function sprite(x,y,s,k,o,z,tilt=0){
    const c=cos(tilt)*s,b=sin(tilt)*s;
    quad(x,y,c,b,-b,c,k,o,z);
  }
  function render(){
    let n=0;
    for(let b=0;b<LAYERS;b++){
      for(let i=start[b];i>=0;i=next[i]){
        const j=i*8;
        for(let k=0;k<8;k++) sorted[n++]=data[j+k];
      }
    }
    try { renderer.draw(sorted,count); } catch (err) { fallback(err); }
  }

  // A tilted perspective camera keeps the lowest coils visible through the tree.
  const pitch=.095, tiltSin=sin(pitch), tiltCos=cos(pitch), distance=14.5;
  let cx,cy,px,py,pz,scale,sa,ca,alpha,phase,kx,kz,front=false;
  function project(x,y,z){
    const x1=(ca*x+sa*z)*kx, z1=(ca*z-sa*x)*kz;
    pz=tiltSin*y+tiltCos*z1;
    scale=unit*distance/(distance-pz-viewZ*.47);
    px=cx+scale*(x1+viewX*pz*.09);
    py=cy-scale*(tiltCos*y-tiltSin*z1);
  }

  function drawFir(){
    const opacity=1-clamp(alpha*1.45,0,1)
    if(opacity<.01)return
    for(let j=0;j<32;j++){
      const t=(j+.5)/32
      project(0,1.76-4.04*t,0)
      const s=triangle(t)*scale
      quad(px,py,Math.max(.14*scale,s*2.3*kx),0,0,(.18+.43*t)*scale,31,opacity,pz-.18)
    }
    for(const tip of tips){
      const {a,t,radius:r,type}=tip
      const dir=sin(a+angle),face=cos(a+angle)
      project(r*sin(a),1.78-3.92*t,r*cos(a))
      const d=scale*tip.size
      const u=d*dir*kx,v=d*(.36+.31*Math.abs(face))
      quad(px,py,u,v,-v*.84,u*.63,type,opacity*(.93+.07*face),pz-.04)
    }
  }
  function drawParticles(){
    for(const p of particles){
      const {x,y,z,X,Y,Z,phase:a,rate,kind,s,o,halo}=p;
      const e=alpha;
      const pulse=sin(clock*rate+a), sway=phase*.34*pulse;
      project(mix(x,X,e)+sway,mix(y,Y,e)+e*.043*pulse+phase*.12*sin(a),mix(z,Z,e)-sway);
      const lit=clamp(.79+.28*pz,.29,1), size=s*scale;
      let opacity=o*lit, diameter=Math.max(size,1/pixels), tilt=0;
      if(kind<5) opacity*=.8+.23*pulse;
      else if(kind<10)opacity*=.80+.25*pulse;
      else if(kind<15)opacity*=.86+.24*pulse;
      else if(kind<22){
        opacity=clamp(.83+.31*pz,.39,1);
        tilt=kind>=19?.33*sin(clock*.56+a):0;
      } else {
        const blink=((1+pulse)*.5)**6;
        opacity*=.09+.94*blink;
        diameter*=.42+blink*.76;
        tilt=.09*sin(clock*.6+a);
      }
      if(halo) sprite(px,py,diameter*(kind===22||kind===23?1.5:3),6,halo*opacity,pz-.024);
      sprite(px,py,diameter,kind,opacity,pz,tilt);
    }
    for(const p of dust){
      const t=(p.t+clock*p.v)%1;
      const a=p.a+clock*p.v*.72;
      const r=mix(triangle(1-t)+.13,3.15*sphere(t),alpha)+p.r*1.54;
      project(sin(a)*r,-2.55+5.15*t,cos(a)*r);
      const o=(.62+.35*sin(clock*1.9+p.phase))*Math.pow(sin(Math.PI*t),.61)*(.94-p.r*.5);
      sprite(px,py,Math.max(1/pixels,scale*p.s)*(p.k===22?3:1),p.k,o,pz);
    }
  }

  function drawRibbons(){
    for(const {path,weight,beaded,offset} of ribbons){
      let xp,yp,zp,last=0,idx=0;
      for(const {x,y,z,X,Y,Z,t} of path){
        project(mix(x,X,alpha),mix(y,Y,alpha),mix(z,Z,alpha));
        const fade=Math.min(1,(1-t)*13,t*13);
        const shade=fade*clamp(.52+.4*pz,.12,.99);
        const dx=px-xp,dy=py-yp,len=Math.sqrt(dx*dx+dy*dy);
        if(idx++ && len>.001){
          if(beaded){
            last+=len;
            if(last>Math.max(unit*.035,2.55)){
              sprite(px,py,unit*.053,idx%5===0?11:10,shade,pz);
              last=0;
            }
          }else{
            const x0=(px+xp)/2,y0=(py+yp)/2,z0=(pz+zp)/2;
            const line=Math.max(1.15/pixels,unit*.0103*weight);
            const ux=dx/len,uy=dy/len;
            const w=len+.24/pixels;
            if(soft){
              quad(x0,y0,w*ux,w*uy,-uy*line*6.2,ux*line*6.2,26,shade*.58,z0);
              quad(x0,y0,w*ux,w*uy,-uy*line,ux*line,25,shade*.93,z0);
            }else{
              quad(x0,y0,w*ux,w*uy,-uy*line*8,ux*line*8,25,shade,z0);
            }
            const tail=(t*2+offset-clock*.19%1+1)%1;
            if(tail<.09)sprite(px,py,unit*(.02+tail*.62),10,shade*tail*8.4,pz+.01);
          }
        }
        xp=px;yp=py;zp=pz;
      }
    }
  }
  function drawCards(){
    const n=cards.length;
    for(let i=0;i<n;i++){
      const card=cards[i];
      if(!card.ready)continue;
      const {t,a,ratio,lean}=card;
      const r=triangle(t)+.17;
      project(r*sin(a),1.72-3.94*t,r*cos(a));
      const face=cos(a+angle+viewX*.09);
      const orbit=i*2.39996323-angle*.66+1.2;
      const rho=n===1?0:Math.sqrt((i+.46)/n);
      const tx=cx+Math.min(w*.395,unit*3.19)*rho*cos(orbit);
      const ty=cy+unit*(.18+1.83*rho*sin(orbit)+.046*sin(.76*clock+i));
      const x=mix(px,tx,alpha), y=mix(py,ty,alpha);
      const z=mix(pz,3.55-rho*.43,alpha);
      const tilt=lean*(1-.31*alpha)+.14*sin(a+angle)*(1-alpha)+.018*sin(clock+i);
      const sc=mix((n>20?.4:n>10?.455:.515)*scale,Math.min(.91,2.9/Math.sqrt(n))*unit*Math.min(1,Math.sqrt(cloudFit*1.68))*(1+.082*cos(orbit+.8)),alpha);
      const width=sc*Math.min(ratio,1)*mix(.48+.52*Math.abs(face),1,alpha);
      const height=sc*Math.min(1/ratio,1);
      card.tilt=tilt;card.x=x;card.y=y;card.z=z;card.width=width;card.height=height;
      if(i===hidden)continue;
      const c=cos(tilt),s=sin(tilt);
      const brightness=mix(clamp(.79+.52*face,.46,1),1,alpha);
      sprite(x,y+sc*.05,sc*2.7,27,brightness*.84,z-.03);
      quad(x,y,width*c,width*s,-height*s,height*c,PHOTO+i,brightness,z);
      const gleam=((1+sin(clock*1.5+i*2.1))*.5)**8;
      if(gleam>.01)sprite(x-.452*(width*c-height*s),y-.452*(width*s+height*c),sc*.36,23,brightness*gleam,z+.03);
    }
  }
  function drawStar(){
    const top=cy-unit*(2.17+alpha*.032+.013*sin(clock*2));
    const size=unit*(1+.018*sin(2*clock));
    sprite(cx,top,size*2.25,7,.3,3.61);
    sprite(cx,top,size*1.32,6,.54,3.62);
    sprite(cx,top,size*.79,24,1,3.63);
    const a=clock*.34-.83;
    sprite(cx+.365*size*cos(a),top+.365*size*sin(a),unit*.13,23,.87,3.65);
  }
  function tick(time) {
    if(dead)return;
    frame=requestAnimationFrame(tick);
    if(document.hidden || (lastTime&&time-lastTime<((hidden>=0||document.querySelector('dialog[open]'))?78:(soft||mobile)?31:15)))return;
    if(!cards.length && document.body.classList.contains('guest') && !document.body.classList.contains('ready'))return;
    const dt=Math.max(0,Math.min(.065,(time-(lastTime||time))/1000));
    lastTime=time;
    const rest=motion.matches;
    if(!rest) {
      clock+=dt;
      if(hidden<0 && aimed<0 && time>touch) angle+=dt*mix(.175,.098,alpha||0);
    }
    progress=clamp(progress+dt*(expand?1:-1)*(rest?10:1.185),0,1);
    alpha=progress*progress*(3-2*progress);
    // Keep the wizard in front of opaque branches. Let the photos cross
    // in front once the foliage has faded, even on slower devices.
    if(front!==(alpha>.69)){
      front=alpha>.69;
      canvas.classList.toggle('inFront',front);
    }
    phase=4*alpha*(1-alpha);
    kx=mix(fit,cloudFit,alpha);kz=mix(1,.77,alpha);
    cx=w*.5+viewX*Math.min(w*.037,h*.065);cy=h*(.488+.012*alpha);
    const az=angle+.25*phase+viewX*.19;
    ca=cos(az);sa=sin(az);
    count=0;start.fill(-1);
    drawFir();
    drawParticles();
    drawRibbons();
    drawCards();
    drawStar();
    render();
  }
  function setPhotos(photos){
    hidden=aimed=-1;
    const n=Math.min(30,photos.length);
    const list=photos.slice(0,n).map(({url,w,h},i)=>{
      const t=.06+.905*((i+.52)/n)**.76;
      const a=i*2.39996323-angle;
      return {url,t,a,lean:.123*sin(i*8.31+.8),ratio:clamp(w/h || 1,.48,2.1),ready:false};
    });
    cards=list;
    // Limit concurrent full-resolution decodes. Drop superseded queues when
    // the album changes, and let the next image wait for the next frame.
    let cursor=0;
    function load(){
      if(dead || list!==cards || cursor>=n)return;
      const i=cursor++,card=list[i];
      const img=new Image();
      function advance(){
        img.onload=img.onerror=null;
        if(!dead && list===cards && cursor<n)requestAnimationFrame(load);
      }
      img.onload=()=>{
        advance();
        if(dead || list!==cards)return;
        photoTile(map,i,img,card.ratio);
        card.ready=true;
        renderer.update();
      };
      img.onerror=advance;
      img.src=card.url;
    }
    const parallel=Math.min(n,mobile?2:5);
    for(let i=0;i<parallel;i++)load();
  }
  function pick(x,y,nearest=false) {
    let best=-1,score=Infinity;
    for(let i=0;i<cards.length;i++) {
      const c=cards[i];
      if(!c.ready||c.x===undefined||i===hidden)continue;
      const dx=Math.abs(x*w-c.x),dy=Math.abs(y*h-c.y);
      if(!nearest&&(dx>Math.max(16,c.width*.56)||dy>Math.max(16,c.height*.56)))continue;
      const value=nearest?Math.hypot(dx,dy):.005*Math.hypot(dx,dy)-c.z;
      if(value<score){best=i;score=value}
    }
    return best;
  }
  tick(performance.now());
  return {
    setPhotos, pick,
    view(x,z){viewX=x;viewZ=z},
    clearAim(){aimed=-1},
    aim(x,y,lock=false){
      if(!expand||alpha<.75){aimed=-1;return null}
      const margin=Math.max(33,Math.min(81,Math.min(h,w)*.105))
      let best=-1,bestScore=Infinity
      for(let i=0;i<cards.length;i++){
        const c=cards[i]
        if(!c.ready||c.x===undefined||i===hidden)continue
        const dx=Math.abs(c.x-w*x),dy=Math.abs(c.y-h*y)
        const edge=Math.hypot(Math.max(0,dx-c.width/2),Math.max(0,dy-c.height/2))
        const prior=aimed===i
        if(edge>margin*(prior?1.26:1))continue
        if(lock&&prior){best=i;break}
        const score=edge+.3*Math.hypot(dx,dy)-(prior?margin*.245:0)
        if(score<bestScore){best=i;bestScore=score}
      }
      aimed=best
      if(best<0)return null
      const {x:px,y:py,width,height,tilt}=cards[best]
      return {index:best,x:px,y:py,width,height,tilt}
    },
    setExpanded(value){expand=!!value},
    rotate(radians){if(Number.isFinite(radians)){angle+=radians;touch=performance.now()+850}},
    point(i){const c=cards[i];return c&&Number.isFinite(c.x)?{x:c.x/w,y:c.y/h}:{x:.5,y:.5}},
    highlight(i){hidden=i},
    destroy(){dead=true;cancelAnimationFrame(frame);observer.disconnect();canvas.removeEventListener('webglcontextlost',contextLost);renderer.dispose();map.width=map.height=1;cards=[]}
  };
}

import cards from './reading.json'
// Each group of three opens with a voice speaking for herself. Alternate
// courage and comfort in random order, without repeating an author in a row.
function shuffle(arr){
 for(let i=arr.length-1;i>0;i--){
  const j=Math.floor(Math.random()*(i+1))
  ;[arr[i],arr[j]]=[arr[j],arr[i]]
 }
 return arr
}
const author=i=>cards[i]?.[2].split(/[《致]/)[0]
function makeDeck(previous) {
 const n=cards.length/3
 const groups=Array.from({length:3},(_,g)=>shuffle(Array.from({length:n},(_,i)=>i+g*n)))
 const next=[]
 for(let i=0;i<n;i++){
  for(const group of [0,...shuffle([1,2])]){
   const pool=groups[group]
   const pick=pool.findIndex(i=>author(i)!==author(previous))
   if(pick<0){
    const other=next.findIndex((item,j)=>Math.floor(item/n)===group&&author(item)!==author(previous)&&author(pool[0])!==author(next[j-1])&&author(pool[0])!==author(next[j+1])&&j>0)
    if(other>=0)[pool[0],next[other]]=[next[other],pool[0]]
   }
   previous=pool.splice(Math.max(0,pick),1)[0]
   next.push(previous)
  }
 }
 return next
}
export function setupWishes(){
 const el=id=>document.getElementById(id)
 const card=el('wishCard'),lines=el('wishText').children
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 let deck=[],last=-1,timer=0
 function draw(){
  if(!deck.length)deck=makeDeck(last)
  last=deck.shift()
  const [a,b,source,link]=cards[last]
  lines[0].textContent=a
  lines[1].textContent=b
  const credit=el('wishCredit')
  credit.textContent=source
  credit.setAttribute('aria-label',source+'，打开原文')
  credit.hidden=false
  credit.href=link
 }
 function sparkle(){
  const box=el('wishGlow')
  box.replaceChildren()
  if(reduced.matches)return
  for(let i=0;i<36;i++){
   const p=document.createElement('i')
   const theta=(i+Math.random()*.85)*Math.PI/18
   const size=4+13*Math.random()
   p.style.cssText='width:'+size+'px;height:'+size*1.4+'px'
   box.append(p)
   const scale=.92+Math.random()*.5
   const x=Math.cos(theta)*scale*card.offsetWidth*.62
   const y=Math.sin(theta)*scale*card.offsetWidth*.42
   p.animate([{transform:'translate(0,0) scale(.3)',opacity:0},{opacity:.95,offset:.29},{transform:'translate('+x+'px,'+y+'px) scale(.6)',opacity:0}],{duration:1450+Math.random()*1400,delay:Math.random()*360,easing:'cubic-bezier(.12,.69,.36,1)',fill:'both'})
  }
 }
 function display(){
  clearTimeout(timer)
  if(!card.open)card.showModal()
  draw()
  sparkle()
  if(!reduced.matches){
   const foil=card.querySelector('.foilSweep')
   foil.getAnimations().forEach(a=>a.cancel())
   foil.animate([{transform:'translateX(-105%)'},{transform:'translateX(106%)',offset:.48},{transform:'translateX(106%)'}],{duration:4100,iterations:Infinity,easing:'ease-in-out'})
   el('wishText').animate([{opacity:0,transform:'translateY(9px)'},{opacity:1,transform:'none'}],{duration:510,easing:'ease-out'})
   el('wishSign').animate([{opacity:0,transform:'translateY(4px) rotate(-6deg)'},{opacity:1,transform:'rotate(-6deg)'}],{duration:450,delay:290,fill:'backwards'})
  }
  if(el('hands').getAttribute('aria-pressed')==='true'){
   timer=setTimeout(()=>{if(card.open)card.close()},8000)
  }
 }
 card.addEventListener('close',()=>{clearTimeout(timer);card.querySelector('.foilSweep').getAnimations().forEach(a=>a.cancel());el('wishGlow').replaceChildren()})
 el('wishAgain').onclick=display
 return display
}

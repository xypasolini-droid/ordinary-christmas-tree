import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'

const packed=await build({
  stdin:{contents:"export {kittenPose} from './app/kitten.js'",resolveDir:process.cwd()},
  write:false,format:'esm',bundle:true,platform:'browser'
})
const {kittenPose}=await import('data:text/javascript;base64,'+Buffer.from(packed.outputFiles[0].contents).toString('base64'))
const pose=(seconds,age,spell,heading=31)=>kittenPose(seconds,age,spell,heading,0,0,0)

test('pet prepares, jumps, then settles on both feet with follow-through',()=>{
  assert(pose(0,.115,'pet').crouch>30)
  const apex=pose(0,.43,'pet')
  assert(apex.lift>100 && apex.foot>.4)
  const landed=pose(0,.69,'pet')
  assert.equal(landed.lift,0)
  assert(landed.crouch>15)
  assert(landed.wag>1)
  assert.deepEqual(pose(0,10,'pet'),pose(0,10,'heart'))
})

test('the ears move independently and the arm tracks the angle of the wand',()=>{
  const idle=pose(1.58,9,'open')
  assert(Math.abs(idle.earL-idle.earR)>.25)
  assert(pose(0,10,'open',80).arm-pose(0,10,'open',-10).arm>.25)
  assert(pose(0,.43,'heart').lift>60)
  assert(pose(0,.28,'snow').arm<-.3)
  assert(pose(0,.28,'wish').nod>0)
})

test('transitions stay finite throughout each gesture and the idle cycle',()=>{
  for(const spell of ['snow','pet','heart','wish','pinch','open','close']){
    for(let frame=0;frame<540;frame++){
      const t=frame/60
      const p=kittenPose(t,t,spell,31+50*Math.cos(t),Math.sin(t),1,1)
      assert(Object.values(p).every(Number.isFinite))
      assert(p.lift>=0 && p.lift<=110)
    }
  }
})

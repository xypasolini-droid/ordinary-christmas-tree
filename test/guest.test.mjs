import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import vm from 'node:vm'

const html=fs.readFileSync('public/guest.html','utf8')
const cards=JSON.parse(fs.readFileSync('demo/cards.json'))
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1]
const id='a'.repeat(22), key='B'.repeat(43)
const url='https://example.org/?tree='+id

function simulate(link,statuses=[200]){
 const calls=[],window={crypto:{subtle:{}}}
 class Request {
  open(method,path){calls.push([method,path])}
  send(){
   this.status=statuses.shift()
   this.responseText=JSON.stringify({payload:'example'})
   this.onprogress({loaded:1234})
   this.onloadend()
  }
 }
 vm.runInNewContext(script,{
  window,location:new URL(link),URLSearchParams,XMLHttpRequest:Request,
  document:{getElementById(){return null}},
  setTimeout:(callback,ms)=>{if(ms<1000)queueMicrotask(callback)},clearTimeout(){}
 })
 return {calls,state:window.treeRequest}
}
test('guest build excludes the default gallery',()=>{
 assert(Buffer.byteLength(html)<Buffer.byteLength(fs.readFileSync('public/index.html'))/2)
 for(const card of cards)assert(!html.includes(card.url))
})
test('no album request without the full fragment or on a regular homepage',()=>{
 for(const link of ['https://example.org/',url,url+'#short']){
  assert.deepEqual(simulate(link).calls,[])
 }
})
test('appended forwarding tags keep the fragment local',async()=>{
 for(const suffix of ['','#wechat_redirect','?from=groupmessage','&extra=1']){
  const {calls,state}=simulate(url+'#'+key+suffix)
  assert.equal((await state.result).payload,'example')
  assert.equal(state.key,key)
  assert.deepEqual(calls,[['GET','/api/trees/'+id]])
 }
})
test('retry a transient outage once, stop on missing or revoked albums',async()=>{
 for(const [statuses,attempts,ok] of [[[0,200],2,true],[[503,503],2,false],[[404],1,false]]){
  const {calls,state}=simulate(url+'#'+key,statuses)
  assert.equal(!!(await state.result).payload,ok)
  assert.equal(calls.length,attempts)
 }
})

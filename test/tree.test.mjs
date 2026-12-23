import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { musicResponse } from '../audio-range.mjs'
const file = p => readFileSync(p)
const html = file('public/index.html').toString()
const portable = file('portable.html').toString()
const bundled=existsSync('static/music/christmas.mp3')
const track = bundled ? file('static/music/christmas.mp3') : Buffer.alloc(4096,42)

const approvedArt={
  "cat": "4d5022a7f8639c5230d87a2a181ba954673e414276b6a62c26de1875cacfb032",
  "puppy": "2915f89c66cdd18a65ea19ebcbd325e662f4b76c68a8c274c6a6e5275b5ac0bc",
  "wide": "6f82773a5417b6b9335e8d07d78fa61f3a689d0979b8dfd7553da222eb68c924",
  "vertical": "609944a75ee9a6926a4a9c3648fabc560c357966aa88b64b4ce6537fd1105e2a"
}
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
test('only the two castle views, kitten and schnauzer ship as scene assets',()=>{
  const paths=readdirSync('public',{recursive:true}).filter(v=>/\.(?:webp|jpe?g|png|heic)$/i.test(v))
  assert.deepEqual(paths.sort(),Object.keys(approvedArt).map(name=>'scenery/'+name+'.webp').sort())
  for(const [name,digest] of Object.entries(approvedArt)){
    const path='scenery/'+name+'.webp'
    assert.equal(hash(file('public/'+path)),digest)
    assert(html.includes('/'+path))
    assert(!portable.includes('/'+path))
  }
  assert(!html.includes('data:image/webp;base64,'))
  const embedded=[...portable.matchAll(/data:image\/webp;base64,([A-Za-z0-9+/=]+)/g)]
  const hashes=embedded.map(([,data])=>hash(Buffer.from(data,'base64')))
  assert.deepEqual(hashes.sort(),[...Object.values(approvedArt),...Object.values(approvedArt)].sort())
})

test('the wand and effects are available on both sites and in local exports',()=>{
  for(const page of [html,portable,file('public/guest.html').toString()]){
    for(const id of ['castle','wizard','puppy','wand','magic','hearts','portraitAction','signature','wishCredit']){
      assert(page.includes('id="'+id+'"'),id)
    }
    assert(!page.includes('wishSign'))
  }
})

test('home contains only the approved nine winter illustrations', () => {
  const bytes = file('demo/cards.json')
  assert.equal(createHash('sha256').update(bytes).digest('hex'),'bb5a18377024c429c1e969d7d7bb36fdd9c509f5a0893100b8e4f9264ca3d2b2')
  const cards = JSON.parse(bytes)
  assert.equal(cards.length,9)
  assert(!existsSync('public/photos'))
  assert(!existsSync('homepage'))
  for (const page of [html,portable]) {
    assert.match(page,/<script id="collection" type="application\/json">\[\]<\/script>/)
    assert.doesNotMatch(page,/\/photos\/[^'"]+\.webp/)
    for (const card of cards) assert(page.includes(card.url))
  }
})

test('all 36 wishes have individual sources', () => {
  const cards = JSON.parse(file('app/reading.json'))
  assert.equal(cards.length,36)
  assert.equal(new Set(cards.map(([a,b])=>a+b)).size,36)
  for(const [first,second,source,link] of cards) {
    assert(first && second && source)
    assert.equal(new URL(link).protocol,'https:')
    assert(html.includes(first) && html.includes(second))
  }
})

test('audio is embedded only when a local recording is supplied', () => {
  if(!bundled){
    assert(!existsSync('public/music/christmas.mp3'))
    assert(portable.includes('/music/christmas.mp3'))
    assert(!portable.includes('src="data:audio/mpeg;base64,'))
    return
  }
  assert.deepEqual(track,file('public/music/christmas.mp3'))
  assert.match(html,/id="soundtrack" preload="none" loop/)
  assert(!html.includes('src="data:audio/mpeg;base64,'))
  assert(portable.includes('src="data:audio/mpeg;base64,' + track.toString('base64') + '"'))
})

test('mobile audio can start, seek and reject invalid ranges',async () => {
  const assets={fetch:async()=>new Response(track,{headers:{'Content-Length':String(track.length)}})}
  const get=range=>musicResponse(new Request('https://example.org/music/christmas.mp3',{headers:{Range:'bytes='+range}}), assets)
  for (const [range,start,end] of [['0-1',0,2],['789-1999',789,2000],['-64',track.length-64,track.length]]) {
    const r=await get(range)
    assert.equal(r.status,206)
    assert.equal(r.headers.get('content-range'),'bytes '+start+'-'+(end-1)+'/'+track.length)
    assert(Buffer.from(await r.arrayBuffer()).equals(track.subarray(start,end)))
  }
  assert.equal((await get(track.length+'-')).status,416)
})

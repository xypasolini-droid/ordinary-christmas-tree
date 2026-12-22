import {musicResponse} from './audio-range.mjs'
const MAX_LENGTH = 4800000
const PIECE = 850000
const clean = db => db.prepare('DELETE FROM trees WHERE expires <= unixepoch()').run()
async function ownerHash(value){
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))
 return btoa(String.fromCharCode(...new Uint8Array(digest)))
}
export default {
 async scheduled(_,env){await clean(env.DB)},
 async fetch(request,env){
  const url=new URL(request.url)
  const method=request.method, db=env.DB, origin=request.headers.get('origin')
  if(url.pathname==='/music/christmas.mp3')return musicResponse(request,env.ASSETS)
  const route=/^\/api\/trees\/([A-Za-z0-9_-]{22})$/.exec(url.pathname)
  const headers={'cache-control':'no-store, private','x-content-type-options':'nosniff','x-robots-tag':'noindex, nofollow','referrer-policy':'no-referrer'}
  const answer=(status,data)=>Response.json(data,{status,headers})
  const error=(status,code)=>answer(status,{error:code})
  if(!route)return error(404,'missing')
  if(origin && origin!==url.origin && origin!=='null')return error(403,'origin')
  if(origin==='null'){
   headers['access-control-allow-origin']='null'
   headers['access-control-allow-methods']='GET, POST, DELETE, OPTIONS'
   headers['access-control-allow-headers']='Content-Type, X-Tree-Owner'
   headers['vary']='Origin'
  }
  if(method==='OPTIONS')return new Response(null,{status:204,headers})
  const id=route[1]
  try{
   if(method==='GET'){
    const rows=await db.prepare('SELECT t.expires, f.part FROM trees t JOIN fragments f ON t.id=f.tree WHERE t.id=? AND t.expires>unixepoch() ORDER BY f.seq').bind(id).all()
    if(!rows.results.length)return error(404,'missing')
    return answer(200,{expires:rows.results[0].expires,payload:rows.results.map(x=>x.part).join('')})
   }
   if(method!=='POST'&&method!=='DELETE')return error(405,'method')
   const owner=request.headers.get('X-Tree-Owner')||''
   if(!/^[A-Za-z0-9_-]{43}$/.test(owner))return error(403,'denied')
   const hash=await ownerHash(owner)
   if(method==='DELETE'){
    const deleted=await db.prepare('DELETE FROM trees WHERE id=? AND owner_hash=?').bind(id,hash).run()
    if(!deleted.meta.changes){
     const exists=await db.prepare('SELECT 1 FROM trees WHERE id=?').bind(id).first()
     if(exists)return error(403,'denied')
    }
    return answer(200,{removed:true})
   }
   const days=Number(url.searchParams.get('days'))
   if(![1,7,30].includes(days))return error(400,'expiry')
   if(request.headers.get('content-type')!=='application/octet-stream')return error(415,'format')
   const len=Number(request.headers.get('content-length'))
   if(!len||len>MAX_LENGTH||len<80)return error(413,'size')
   if(!(await env.STORE_LIMIT.limit({key:request.headers.get('CF-Connecting-IP')||'local'})).success)return error(429,'slow')
   const body=await request.text()
   if(body.length!==len || len%4!==0 || /[^A-Za-z0-9+/=]/.test(body))return error(400,'payload')
   const expiry=Math.floor(Date.now()/1000)+days*86400
   const inserts=[db.prepare('INSERT INTO trees(id,owner_hash,expires,bytes) VALUES(?,?,?,?)').bind(id,hash,expiry,len)]
   for(let i=0;i<len;i+=PIECE){
    inserts.push(db.prepare('INSERT INTO fragments(tree,seq,part) VALUES(?,?,?)').bind(id,i/PIECE,body.slice(i,i+PIECE)))
   }
   await db.batch(inserts)
   return answer(201,{id,expires:expiry})
  }catch(e){
   if(/tree store full|database or disk is full/i.test(e.message))return error(507,'full')
   if(/UNIQUE constraint/i.test(e.message))return error(409,'used')
   return error(503,'service')
  }
 }
}

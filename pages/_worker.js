// Only the app and its assets live on Pages. The private album, owner
// checks, expiry and upload rate limits stay with the original Worker.
export default {
 async fetch(request,env) {
  const url=new URL(request.url)
  if(url.pathname.startsWith('/api/')||url.pathname.startsWith('/hand-assets/')||url.pathname==='/music/christmas.mp3'){
   return env.TREE.fetch(request)
  }
  if(url.pathname==='/'&&url.searchParams.has('tree')){
   const response=await env.ASSETS.fetch(new Request(new URL('/guest',url),request))
   const out=new Response(response.body,response)
   out.headers.set('Cache-Control','no-store')
   out.headers.set('X-Robots-Tag','noindex, nofollow')
   return out
  }
  return env.ASSETS.fetch(request)
 }
}

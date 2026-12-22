// Some media players request only the first two bytes before they start.
export async function musicResponse(request, assets) {
 const range = request.headers.get('Range')?.match(/^bytes=(\d*)-(\d*)$/i)
 if(request.method !== 'GET' || !range || !(range[1]||range[2])){
  const res=await assets.fetch(request)
  const out=new Response(res.body,res)
  out.headers.set('Accept-Ranges','bytes')
  return out
 }
 const source=await assets.fetch(new Request(request.url))
 if(source.status!==200)return source
 const headers=new Headers(source.headers)
 headers.set('Accept-Ranges','bytes')
 headers.set('Content-Type','audio/mpeg')
 if(request.headers.has('If-Range') && request.headers.get('If-Range')!==headers.get('ETag'))
  return new Response(source.body,{headers})
 let size=Number(headers.get('Content-Length')),file
 if(!size){file=await source.blob();size=file.size}
 const start=range[1]?Number(range[1]):Math.max(0,size-Number(range[2]))
 const end=range[1]&&range[2]?Math.min(size-1,Number(range[2])):size-1
 if(start>end||start>=size){
  if(!file)source.body.cancel().catch(()=>{})
  headers.set('Content-Range','bytes */'+size)
  headers.set('Content-Length','0')
  return new Response(null,{status:416,headers})
 }
 const length=end-start+1
 headers.set('Content-Range','bytes '+start+'-'+end+'/'+size)
 headers.set('Content-Length',String(length))
 const opts={status:206,headers}
 if(file)return new Response(file.slice(start,end+1,'audio/mpeg'),opts)
 if(length===size)return new Response(source.body,opts)
 const reader=source.body.getReader()
 const data=new Uint8Array(length)
 let offset=0
 try{
  while(offset<=end){
   const {value,done}=await reader.read()
   if(done)throw new Error('Incomplete audio asset')
   const from=Math.max(offset,start),to=Math.min(offset+value.length,end+1)
   if(from<to)data.set(value.subarray(from-offset,to-offset),from-start)
   offset+=value.length
  }
 }finally{reader.cancel().catch(()=>{})}
 return new Response(data,opts)
}

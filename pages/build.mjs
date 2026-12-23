import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
fs.rmSync('dist',{recursive:true,force:true})
fs.mkdirSync('dist',{recursive:true})
for(const asset of ['index.html','scenery','guest.html','wang-zhenyi.pdf','_headers']){
 fs.cpSync('../public/'+asset,'dist/'+asset,{recursive:true})
}
for(const name of ['_routes.json','_worker.js'])fs.copyFileSync(name,'dist/'+name)

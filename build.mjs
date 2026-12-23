import * as esbuild from 'esbuild'
import fs from 'node:fs'
const track='static/music/christmas.mp3'
const bundled=fs.existsSync(track)
const read=file=>fs.readFileSync(file,'utf8')
const style=(read('app/style.css')+read('app/courtyard.css')).replace('__SIGNFONT__',fs.readFileSync('fonts/signed.woff').toString('base64')).replace('__METAL__',read('demo/noise.txt')).replace('__NOISE__',read('demo/noise.txt')).replace('__FONT__',fs.readFileSync('fonts/package/files/great-vibes-latin-400-normal.woff2').toString('base64'))
const licenses=[read('node_modules/@fontsource/ma-shan-zheng/LICENSE'),read('fonts/package/LICENSE'),read('node_modules/three/LICENSE'),'QR Code Generator for JavaScript. Copyright (c) 2009 Kazuhiko Arase. MIT License. '+'Permission is hereby'+read('node_modules/three/LICENSE').split('Permission is hereby')[1]].join('\n').replaceAll('--','–')
const request=(await esbuild.transform(read('app/guest-request.js'),{minify:true,target:'es2018',charset:'utf8'})).code
const art=['wide','vertical','cat']
const scenePath=name=>'/scenery/'+name+'.webp'
const sceneTemplate=art.reduce((html,name)=>html.replace('__'+name.toUpperCase()+'__',scenePath(name)),read('app/template.html'))
const template=sceneTemplate.replace('/*REQUEST*/',()=>request).replace('/*STYLE*/',()=>style).replace('</head>',()=>'<!--\n'+licenses+'\n-->\n</head>')
async function render(guest){
const result=await esbuild.build({entryPoints:['app/main.js'],platform:'browser',bundle:true,format:'iife',charset:'utf8',legalComments:'inline',write:false,minify:true,target:'es2018',
 plugins:guest?[{name:'skip-homepage',setup(build){
   build.onLoad({filter:/cards[.]json$/},()=>({contents:'[]',loader:'json'}))
 }}]:[],define:{BUNDLED_MP3:JSON.stringify(bundled),BASE_TEMPLATE:JSON.stringify(guest?'':template),LIVE_ORIGIN:JSON.stringify(process.env.SITE || 'https://xiaoyi-tree.pages.dev')}})
const code=result.outputFiles[0].text.replaceAll(/<\/script/gi,'<\\/script')
const page=template.replace('/*CODE*/',()=>code)
return guest?page.replace('</head>', '<script>if(!window.treeRequest)location.replace("/")</script></head>'):page
}
const html=await render(false)
fs.mkdirSync('public/music',{recursive:true})
if(bundled)fs.copyFileSync(track,'public/music/christmas.mp3')
else fs.rmSync('public/music/christmas.mp3',{force:true})
fs.copyFileSync('static/wang-zhenyi.pdf','public/wang-zhenyi.pdf')
fs.writeFileSync('public/index.html',html)
fs.writeFileSync('public/guest.html',await render(true))
await import('./prepare-hands.mjs')
fs.copyFileSync('headers','public/_headers')
console.log('HTML size in bytes', Buffer.byteLength(html))
fs.mkdirSync('public/scenery',{recursive:true})
// A rebuild can reuse the previous version's output directory.
fs.rmSync('public/scenery/puppy.webp',{force:true})
let portable=html
for(const name of art){
 const file='demo/academy/'+name+'.webp'
 fs.copyFileSync(file,'public'+scenePath(name))
 portable=portable.replaceAll(scenePath(name),'data:image/webp;base64,'+fs.readFileSync(file).toString('base64'))
}
if(bundled){
const soundtrack=fs.readFileSync('public/music/christmas.mp3').toString('base64')
portable=portable.replace('<audio id="soundtrack" ',()=>'<audio id="soundtrack" src="data:audio/mpeg;base64,'+soundtrack+'" ')
}
fs.writeFileSync('portable.html',portable)

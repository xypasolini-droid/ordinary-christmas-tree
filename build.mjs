import * as esbuild from 'esbuild'
import fs from 'node:fs'
const track='static/music/christmas.mp3'
const bundled=fs.existsSync(track)
const read=file=>fs.readFileSync(file,'utf8')
const style=read('app/style.css').replace('__SIGNFONT__',fs.readFileSync('fonts/signed.woff').toString('base64')).replace('__METAL__',read('demo/noise.txt')).replace('__NOISE__',read('demo/noise.txt')).replace('__FONT__',fs.readFileSync('fonts/package/files/great-vibes-latin-400-normal.woff2').toString('base64'))
const licenses=[read('node_modules/@fontsource/ma-shan-zheng/LICENSE'),read('fonts/package/LICENSE'),read('node_modules/three/LICENSE'),'QR Code Generator for JavaScript. Copyright (c) 2009 Kazuhiko Arase. MIT License. '+'Permission is hereby'+read('node_modules/three/LICENSE').split('Permission is hereby')[1]].join('\n').replaceAll('--','–')
const template=read('app/template.html').replace('/*STYLE*/',()=>style).replace('</head>',()=>'<!--\n'+licenses+'\n-->\n</head>')
const result=await esbuild.build({entryPoints:['app/main.js'],platform:'browser',bundle:true,format:'iife',charset:'utf8',legalComments:'inline',write:false,minify:true,target:'es2020',define:{BUNDLED_MP3:JSON.stringify(bundled),BASE_TEMPLATE:JSON.stringify(template),LIVE_ORIGIN:JSON.stringify(process.env.SITE || 'https://twinkle-christmas-tree.seatlink-lab-c2af1e.workers.dev')}})
const code=result.outputFiles[0].text.replaceAll(/<\/script/gi,'<\\/script')
const html=template.replace('/*CODE*/',()=>code)
fs.mkdirSync('public/music',{recursive:true})
if(bundled)fs.copyFileSync(track,'public/music/christmas.mp3')
else fs.rmSync('public/music/christmas.mp3',{force:true})
fs.copyFileSync('static/wang-zhenyi.pdf','public/wang-zhenyi.pdf')
fs.writeFileSync('public/index.html',html)
await import('./prepare-hands.mjs')
fs.copyFileSync('headers','public/_headers')
console.log('HTML size in bytes', Buffer.byteLength(html))
let portable=html
if(bundled){
const soundtrack=fs.readFileSync('public/music/christmas.mp3').toString('base64')
portable=portable.replace('<audio id="soundtrack" ',()=>'<audio id="soundtrack" src="data:audio/mpeg;base64,'+soundtrack+'" ')
}
fs.writeFileSync('portable.html',portable)

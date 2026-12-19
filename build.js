import fs from 'node:fs'
const read=f=>fs.readFileSync(f,'utf8')
const font=f=>fs.readFileSync('node_modules/@fontsource'+f).toString('base64')
const page=read('index.html').replace('JONIIMAGE',fs.readFileSync('joni.jpg').toString('base64')).replace('ANTONFONT',font('/anton/files/anton-latin-400-normal.woff2')).replace('DMFONT',font('-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2')).replace('/*QR*/',()=>read('node_modules/qrcode-generator/dist/qrcode.js')).replace('/*APP*/',()=>read('app.js'))
fs.mkdirSync('dist/server',{recursive:true})
fs.writeFileSync('dist/server/index.js','const PAGE='+JSON.stringify(page)+';\n'+read('questions.js').replace('export default','const questions=')+';\n'+read('worker.js').split('\n').slice(1).join('\n'))

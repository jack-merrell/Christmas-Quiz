import fs from 'node:fs'
import questions,{previousET,previousTV,previousTravel,previousComedy,previousFilm} from './questions.js'
import beforeCopyEdit from './questions-1100.js'
import legacy from './legacy-questions.js'

const read=f=>fs.readFileSync(f,'utf8')
const base64=f=>fs.readFileSync(f).toString('base64')
const font=f=>base64('node_modules/@fontsource'+f)
const photos=Object.fromEntries([...questions,previousET,previousTV,previousTravel,previousComedy,previousFilm].filter(row=>row[7]).map(row=>[row[7],base64(row[7]==='joe'?'joe.jpg':'photos/'+row[7]+'.jpg')]))
for(let i=1;i<=5;i++)photos['athlete'+i]=base64('photos/athlete'+i+'.jpg')
photos.press=base64('photos/press.jpg')
photos.legacy=base64('joni.jpg')
const page=read('index.html')
  .replace('JACKSTICKER',base64('jack.webp'))
  .replace('ANTONFONT',font('/anton/files/anton-latin-400-normal.woff2'))
  .replace('DMFONT',font('-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2'))
  .replace('/*QR*/',()=>read('node_modules/qrcode-generator/dist/qrcode.js'))
  .replace('/*APP*/',()=>read('music.js')+'\n'+read('finale.js')+'\n'+read('app.js').replace('<!--EARRINGS_MAP-->',()=>read('earrings-map.svg')).replace('PUDDINGIMAGE',base64('puddings.png')).replace('BOATIMAGE',base64('boat.png')))

fs.mkdirSync('dist/server',{recursive:true})
const constants={PREVIEW:base64('quiz-preview.png'),KANE:base64('harry-muted.mp4'),KANE_SOUND:base64('harry.mp4'),CREDITS:read('athlete-credits.html'),previousET,previousTV,previousTravel,previousComedy,previousFilm,OWL:base64('owl.mp4'),HINT:base64('race-Hint.mp4'),FINISH:base64('race-Answer.mp4'),FAVICON:base64('favicon.ico'),VIDEO:base64('joe.mp4'),TRACK:base64('music.mp3'),PAGE:page,PHOTOS:photos,currentQuestions:questions,beforeCopyEdit,legacyQuestions:legacy}
const prefix=Object.entries(constants).map(([name,value])=>'const '+name+'='+JSON.stringify(value)+';').join('\n')
fs.writeFileSync('dist/server/index.js',prefix+'\n'+read('worker.js'))

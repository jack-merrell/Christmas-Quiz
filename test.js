import {handle,db} from './dev.js'
import assert from 'node:assert/strict'
import qs from './questions.js'
import fs from 'node:fs'
const [h,p,q]=Array.from({length:3},()=>crypto.randomUUID())
let code
async function call(id,action,step=-1,a=0,hostName){
const r=await handle(new Request('http://local/api',{method:'POST',headers:{'Content-Type':'application/json','x-step':step},body:JSON.stringify({id,code,action,step,a,hostName,name:id===p?'A':'B'})}))
return r.json()
}
code=(await call(h,'create')).code
await call(p,'join');await call(q,'join')
assert.equal((await call(p,'next')).step,-1)
for(const id of [h,p]){
const audio=await handle(new Request('http://local/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'audio',id,code})}))
assert.equal(audio.headers.get('content-type'),'audio/mpeg')
assert.ok(Buffer.from(await audio.arrayBuffer()).equals(fs.readFileSync('music.mp3')))
}
assert.ok(Number.isFinite(await (await handle(new Request('http://local/clock'))).json()))
assert.equal(qs.length,20)
assert.equal(qs[3][0],'Poetry')
assert.equal(qs[3][2],2)
assert.deepEqual(qs[3].slice(3,7),['Bramble-Bush','Crumpet-Tree','Bong-Tree','Mulberry-Tree'])
assert.equal(qs[1][3+qs[1][2]],'At least 4 inches')
for(const file of ['joe.mp4','owl.mp4']){
const clip=await handle(new Request('http://local/'+file))
assert.ok(Buffer.from(await clip.arrayBuffer()).equals(fs.readFileSync(file)))
const range=await handle(new Request('http://local/'+file,{headers:{Range:'bytes=0-1'}}))
assert.equal(range.status,206)
assert.equal((await range.arrayBuffer()).byteLength,2)
}
assert.equal(qs[13][0],'Freeze Frame')
assert.equal(qs[13][2],2)
assert.equal(qs[13][5],'It crashed into a wall')
const hint=await handle(new Request('http://local/race.mp4'))
assert.ok(Buffer.from(await hint.arrayBuffer()).equals(fs.readFileSync('race-Hint.mp4')))
async function finishClip(id){
  return handle(new Request('http://local/api',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({code,id,action:'finishClip'})}))
}
const earrings=qs.findIndex(([,title])=>title.includes('Zendaya') && title.includes('earrings'))
assert.ok(earrings>=0)
assert.deepEqual(qs[earrings].slice(2,7),[1,'Greece','Iran','Egypt','Turkey'])
const realNow=Date.now
let state=await call(h,'next')
for(const [i,[,title,c]] of qs.entries()){
const {step}=state
assert.equal(state.total,qs.length)
assert.equal(state.number,i+1)
assert.equal(state.title,title)
assert.equal(Boolean(state.tapMap),i===earrings)
if(i===1){
assert.deepEqual(state.options,['2 inches','3 inches','4 inches','5 inches','6 inches'])
assert.equal(state.answered,0)
for(const a of [0,1,2,3,4])assert.equal((await call(p,'pick',step,a)).choice,a)
for(const a of [-1,2.5,5])assert.equal((await call(p,'pick',step,a)).choice,4)
}else if(i===9){
  assert.match(title,/Josh Kerr/)
  assert.deepEqual(state.options,[])
  assert.equal(state.fact,undefined)
  assert.equal(state.earned,undefined)
  assert.equal(state.range.min+c,22266)
  assert.equal(state.range.tolerance,200)
  for(const a of [0,6000,2265])assert.equal((await call(p,'pick',step,a)).choice,a)
  for(const a of [-1,6001,2266.5])assert.equal((await call(p,'pick',step,a)).choice,2265)
}else assert.deepEqual(state.options,qs[i].slice(3,7))
if(i===12){
  assert.deepEqual(state.ranking,qs[i][11])
  assert.equal(state.initial,12345)
  assert.deepEqual(state.ranking,[...state.ranking].sort())
  assert.equal(state.answered,0)
  assert.equal(state.points,undefined)
  assert.equal((await call(p,'pick',step,11234)).choice,null)
 }else if(i===19){
  assert.equal(state.category,'Fake News')
  assert.equal(state.fact,undefined)
  assert.match(state.options[3],/German supermarket/)
}else{
assert.equal(state.photo,qs[i][7])
assert.ok(state.alt)
const photo=await handle(new Request('http://local/photos/'+state.photo+'.jpg'))
assert.equal(photo.headers.get('content-type'),'image/jpeg')
assert.equal(Buffer.from(await photo.arrayBuffer()).readUInt16BE(0),0xffd8)
}
assert.equal(state.correct,undefined)
assert.equal(state.reveal,false)
assert.equal(state.fact,undefined)
if(i===13||i===15)assert.equal((await finishClip(p)).status,400)
if(i===5){
assert.match(title,/Devil Woman/)
assert.ok(state.musicStart>Date.now())
assert.equal((await call(q,'read')).musicStart,state.musicStart)
assert.equal(state.opensAt,state.musicStart+8000)
Date.now=()=>state.opensAt-1
assert.equal((await call(p,'pick',step,c)).answered,0)
assert.equal((await call(h,'next',step)).step,step)
const opens=state.opensAt
Date.now=()=>opens
}else assert.equal(state.musicStart,null)
assert.equal((await call(p,'next',step)).step,step)
const s=await call(p,'pick',step,c)
assert.equal(s.correct,undefined)
assert.equal(s.musicStart,state.musicStart)
assert.equal(s.scores,undefined)
assert.equal((await call(p,'pick',step,(i===12?12345:(c+1)%4))).choice,(i===12?12345:(c+1)%4))
assert.equal((await call(h,'read')).answered,1)
assert.equal((await call(p,'pick',step,c)).choice,c)
await call(q,'pick',step,c)
await call(q,'pick',step,i===1?4:(i===12?12345:(c+1)%4))
assert.equal((await call(h,'read')).answered,2)
state=await call(h,'next',step)
if(i===5)Date.now=realNow
const late=await call(p,'pick',step,(i===12?12345:(c+1)%4))
if(!state.reveal)assert.equal(late.choice,null)
if(i===9){
  const vote=state.step
  assert.equal(state.poll,true)
  assert.deepEqual(state.players,['A','B'])
  assert.equal(state.answered,0)
  assert.equal((await call(p,'next',vote)).step,vote)
  assert.equal((await call(p,'pick',vote,2)).answered,0)
  assert.equal((await call(p,'pick',vote,0)).choice,0)
  assert.equal((await call(p,'pick',vote,1)).choice,1)
  await call(q,'pick',vote,1)
  for(const id of [p,h]){
    const open=await call(id,'read')
    assert.equal(open.answered,2)
    assert.equal(open.leaders,undefined)
    assert.equal(open.votes,undefined)
    assert.equal(open.scores,undefined)
  }
  const result=await call(h,'next',vote)
  assert.deepEqual(result.leaders,['A'])
  assert.deepEqual(result.votes,[0,2])
  assert.equal(result.scores,undefined)
  assert.equal(result.reveal,true)
  assert.deepEqual((await call(p,'pick',vote,0)).votes,[0,2])
  assert.deepEqual((await call(p,'pick',result.step,0)).votes,[0,2])
  state=await call(h,'next',result.step)
  assert.equal(state.number,11)
  assert.equal(state.answered,0)
}
assert.equal((await call(h,'next',step)).step,state.step)
}
for(const [i,[,title,c]] of qs.entries()){
assert.equal(state.total,qs.length)
assert.equal(state.number,i+1)
assert.equal(state.title,title)
assert.equal(Boolean(state.tapMap),i===earrings)
assert.equal(state.reveal,true)
assert.equal(state.musicStart,null)
if(i===12){
  assert.equal((await call(p,'read')).points,5)
  assert.equal((await call(q,'read')).points,0)
 }else if(i===19){
  assert.equal(c,3)
  assert.match(state.fact,/34 laps/)
}else assert.equal(state.photo,qs[i][7])
assert.equal(state.correct,c)
assert.equal(state.fact,qs[i][10]??undefined)
assert.equal((await call(p,'read')).fact,state.fact)
if(i===13||i===15){
  for(const who of [h,p]){
    const finish=await finishClip(who)
    assert.equal(finish.headers.get('content-type'),'video/mp4')
    assert.ok(Buffer.from(await finish.arrayBuffer()).equals(fs.readFileSync(i===15?'harry.mp4':'race-Answer.mp4')))
  }
}else assert.equal((await finishClip(h)).status,400)
assert.equal(state.scores,undefined)
assert.equal((await call(p,'read')).choice,c)
const wrong=await call(q,'pick',state.step,c)
assert.equal(wrong.choice,i===1?4:(i===12?12345:(c+1)%4))
assert.equal(wrong.scores,undefined)
if(i===9){
  assert.match(state.fact,/Project 222/)
  assert.equal((await call(p,'read')).earned,true)
  assert.equal(wrong.earned,false)
}
assert.equal((await call(q,'next',state.step)).step,state.step)
state=await call(h,'next',state.step)
}
assert.deepEqual((await call(q,'read')).scores.map(p=>p.score),[24,0])
assert.equal(state.total,qs.length)
console.log(`Passed ${qs.length} questions, ${qs.length} reveals and final scores`)

// A solo host and a single guest with a non-playing host both skip the vote.
for(const solo of [h,p]){
  code=(await call(h,'create')).code
  if(solo===p)await call(p,'join')
  state=await call(h,'next',-1,0,solo===h?'Jack':undefined)
  for(const reveal of [false,true]){
    for(const [i,row] of qs.entries()){
      assert.equal(state.number,i+1)
      assert.equal(state.reveal,reveal)
      assert.equal(state.title,row[1])
      if(state.opensAt)Date.now=()=>state.opensAt
      if(!reveal)await call(solo,'pick',state.step,row[2])
      else assert.equal((await call(solo,'read')).choice,row[2])
      state=await call(h,'next',state.step)
      Date.now=realNow
    }
  }
  assert.deepEqual(state.scores,[{name:solo===h?'Jack':'A',score:24}])
}
console.log('Passed solo skip, review and scoring for playing host and single guest')

// Ties and late joins preserve the original vote indices.
code=(await call(h,'create')).code
await call(q,'join')
state=await call(h,'next',-1,0,'Jack')
for(let i=0;i<10;i++){
  if(state.opensAt)Date.now=()=>state.opensAt
  state=await call(h,'next',state.step)
  Date.now=realNow
}
assert.equal(state.poll,true)
await call(q,'pick',state.step,0)
await call(p,'join')
const tied=await call(h,'next',state.step)
assert.deepEqual(tied.players,['B','Jack','A'])
assert.deepEqual(tied.votes,[1,0,0])
assert.deepEqual(tied.leaders,['B','Jack','A'])
console.log('Passed halfway voting, tie, late join, reveal and resume')

// Simulate two different clocks and a mobile browser requiring a gesture.
const {runInNewContext}=await import('node:vm')
for(const host of [true,false]){
  const button={}
  let permitted=host,plays=0
  const sandbox={
    document:{querySelector:()=>button,addEventListener(){}},
    window:{addEventListener(){}},setInterval(){},
    performance:{now:()=>host?5000:2000},
    Audio:class{
      src='blob:music';duration=217;readyState=4;paused=true;currentTime=0
      addEventListener(){}
      async play(){if(!permitted)throw Error();this.paused=false;plays++}
      pause(){this.paused=true}
    },
    allow(){permitted=true},assert,host,button
  }
  await runInNewContext(fs.readFileSync('music.js','utf8')+`
  let state={host,number:1,code:'123456'}
  clockRoom=state.code
  offset=host?1000:4000
  ;(async()=>{
    unlockMusic()
    await Promise.resolve()
    assert.ok(player.paused)
    state={...state,musicStart:8500,number:6}
    syncMusic()
    await Promise.resolve();await Promise.resolve()
    if(!host){
      assert.equal(button.hidden,false)
      allow()
      unlockMusic()
    }
    assert.equal(player.currentTime,.5)
    assert.ok(!player.paused)
    syncMusic()
    stopMusic()
    state.musicStart=4000
    syncMusic()
    assert.equal(player.currentTime,5)
    state.musicStart=null
    syncMusic()
    assert.ok(player.paused)
  })()`,sandbox)
  assert.equal(plays,host?3:2)
}
console.log('Passed shared host/player timing, blocked playback, late join and stop')

// A shared deadline reveals the same question without restarting the track.
const app=fs.readFileSync('app.js','utf8')
for(const host of [true,false]){
  const main={querySelector:()=>null}
  const cue={host,players:['A'],number:6,total:20,step:410,musicStart:8500,opensAt:16500,
    title:qs[5][1],category:'Music',options:qs[5].slice(3,7)}
  let clock=host?5000:2000,finish
  runInNewContext(app.slice(app.indexOf('function panel'),app.indexOf('function joinForm'))+
    'let halfwayTimer;'+app.slice(app.indexOf('let finishURL'),app.indexOf('const room=new URLSearch'))+';render()',{
    main,state:cue,document:{body:{classList:{toggle(){}}}},performance:{now:()=>clock},
    offset:6000-clock,clearTimeout(){},setTimeout(fn,delay){assert.equal(delay,10500);finish=fn}
  })
  assert.match(main.innerHTML,/music-note/)
  assert.doesNotMatch(main.innerHTML,/Devil Woman|Grand Theft Auto|Next question/)
  clock+=10500
  finish()
  assert.match(main.innerHTML,/Devil Woman/)
  assert.match(main.innerHTML,/Grand Theft Auto VI/)
}
console.log('Passed music intro for host and player')

// A playing host keeps control, including after reopening the room.
code=(await call(h,'create')).code
await call(p,'join')
for(const bad of ['a','  ','x'.repeat(23)]){
  assert.ok((await call(h,'next',-1,0,bad)).error)
  assert.equal((await call(h,'read')).step,-1)
}
state=await call(h,'next',-1,0,' Jack ')
assert.deepEqual(state.players,['A','Jack'])
assert.equal((await call(h,'read')).name,'Jack')
for(const [i,row] of qs.entries()){
  assert.equal(state.number,i+1)
  assert.equal(state.host,true)
  assert.equal(state.correct,undefined)
  assert.equal(state.scores,undefined)
  if(state.opensAt)Date.now=()=>state.opensAt
  await call(h,'pick',state.step,(row[2]+1)%4)
  const saved=await call(h,'pick',state.step,row[2])
  assert.equal(saved.choice,row[2])
  assert.equal(saved.answered,1)
  assert.equal((await call(p,'read')).choice,null)
  state=await call(h,'next',state.step)
  Date.now=realNow
  if(i===9){
    assert.equal(state.poll,true)
    await call(h,'pick',state.step,1)
    state=await call(h,'next',state.step)
    assert.deepEqual(state.votes,[0,1])
    assert.deepEqual(state.leaders,['Jack'])
    state=await call(h,'next',state.step)
  }
}
for(const row of qs){
  assert.equal(state.choice,row[2])
  assert.equal(state.reveal,true)
  state=await call(h,'next',state.step)
}
assert.deepEqual(state.scores,[{name:'Jack',score:24},{name:'A',score:0}])
code=(await call(h,'create')).code
assert.equal((await call(h,'next')).step,-1)
assert.equal((await call(h,'next',-1,0,'Jack')).number,1)
console.log('Passed host play, nickname validation, voting, reveals, scores and solo start')

// Verify lobby opt-in and controls on the host screen.
for(const playing of [false,true]){
  const main={querySelector:()=>null}
  const nodes={'#hostHint':{},'#playAlong':{checked:playing},'#hostName':{value:'Jack'},'#startGame':{},'#startGame button':{}}
  const sandbox={main,document:{body:{classList:{toggle(){}}},querySelector:key=>nodes[key]},
    state:{step:-1,host:true,players:['A']},performance:{now:()=>0},offset:0,clearTimeout(){},
    location:{href:'http://local'},qrcode:()=>({addData(){},make(){},createSvgTag(){return ''}}),
    act(action,data){assert.equal(action,'next');assert.equal(data.hostName,playing?'Jack':undefined)}}
  runInNewContext(app.slice(app.indexOf('function escapeName'),app.indexOf('function joinForm'))+
    app.slice(app.indexOf('function heightControl'),app.indexOf('const room=new URLSearch'))+';render()',sandbox)
  assert.equal(nodes['#hostName'].hidden,!playing)
  assert.equal(nodes['#hostHint'].hidden,!playing)
  nodes['#startGame'].onsubmit({target:{elements:{avatar:{value:'2'}}},preventDefault(){}})
  for(const mode of ['choice','slider','poll']){
    sandbox.state={step:400,host:true,name:playing?'Jack':undefined,players:['A'],title:'Test',options:['A'],
      poll:mode==='poll',range:mode==='slider'?{min:2,max:6,unit:'inches'}:null}
    runInNewContext('render()',sandbox)
    assert.equal(main.innerHTML.includes('disabled'),!playing)
    assert.match(main.innerHTML,/advance\(\)/)
  }
}
console.log('Passed host-only and playing host controls')

// Simulate an already running room just before the map release.
code=(await call(h,'create')).code
await call(p,'join')
db.prepare('UPDATE rooms SET step=500 WHERE code=?').run(code)
state=await call(h,'read')
while(state.photo!==qs[earrings][7]){
  assert.equal(state.tapMap,undefined)
  assert.ok(!state.scores)
  if(state.opensAt)Date.now=()=>state.opensAt
  state=await call(h,'next',state.step)
  Date.now=realNow
}
assert.equal(state.tapMap,undefined)
assert.equal((await call(p,'pick',state.step,2)).choice,2)
assert.equal((await call(h,'next',state.step)).number,earrings+2)
console.log('Passed map isolation and pre-update room compatibility')


// The vote and final scores must agree at both inclusive hundredth boundaries.
for(const [a,b] of [[2066,2065],[2466,2467]]){
  code=(await call(h,'create')).code
  await call(p,'join')
  await call(q,'join')
  db.prepare('UPDATE rooms SET step=818 WHERE code=?').run(code)
  await call(p,'pick',818,a)
  await call(q,'pick',818,b)
  assert.equal((await call(h,'next',818)).poll,true)
  assert.deepEqual((await call(h,'next',820)).leaders,['A'])
  db.prepare('UPDATE rooms SET step=852 WHERE code=?').run(code)
  assert.equal((await call(p,'read')).earned,true)
  assert.equal((await call(q,'read')).earned,false)
  db.prepare('UPDATE rooms SET step=842 WHERE code=?').run(code)
  assert.deepEqual((await call(h,'read')).scores,[{name:'A',score:1},{name:'B',score:0}])
}
db.prepare('UPDATE rooms SET step=618 WHERE code=?').run(code)
assert.match((await call(h,'read')).title,/Ramayana/)
await call(p,'pick',618,1)
db.prepare('UPDATE rooms SET step=652 WHERE code=?').run(code)
assert.equal((await call(p,'read')).correct,1)
db.prepare('UPDATE rooms SET step=642 WHERE code=?').run(code)
assert.equal((await call(h,'read')).scores[0].score,1)
console.log('Passed mile boundaries, halfway standings and pre-mile room scoring')

code=(await call(h,'create')).code
await call(p,'join')
db.prepare('UPDATE rooms SET step=926 WHERE code=?').run(code)
assert.equal((await call(p,'pick',926,34152)).choice,34152)
db.prepare('UPDATE rooms SET step=955 WHERE code=?').run(code)
assert.equal((await call(p,'read')).points,3)
db.prepare('UPDATE rooms SET step=942 WHERE code=?').run(code)
state=await call(h,'read')
assert.equal(state.maxScore,24)
assert.equal(state.scores[0].score,3)
db.prepare('UPDATE rooms SET step=826 WHERE code=?').run(code)
assert.equal((await call(h,'read')).category,'Travel')

db.prepare('UPDATE rooms SET step=940 WHERE code=?').run(code)
assert.equal((await call(h,'read')).category,'Comedy')
db.prepare('UPDATE rooms SET step=1032 WHERE code=?').run(code)
assert.match((await call(h,'read')).title,/Spielberg/)
assert.ok(Buffer.from(await (await handle(new Request('http://local/kane.mp4'))).arrayBuffer()).equals(fs.readFileSync('harry-muted.mp4')))

code=(await call(h,'create')).code
async function withAvatar(id,action,avatar){
  const r=await handle(new Request('http://local/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,code,action,avatar,name:'Mum',hostName:'Jack',step:-1})}))
  return r.json()
}
await withAvatar(p,'join','5')
assert.deepEqual((await withAvatar(h,'next','7')).avatars,[5,7])
db.prepare('UPDATE rooms SET step=1120 WHERE code=?').run(code)
assert.deepEqual((await call(p,'pick',1120,1)).avatars,[5,7])
state=await call(h,'next',1120)
assert.deepEqual(state.votes,[0,1])
assert.deepEqual(state.leaders,['Mum','Jack'])
assert.equal(state.scores,undefined)
db.prepare('UPDATE rooms SET step=1142 WHERE code=?').run(code)
state=await call(h,'read')
assert.deepEqual(state.avatars,[5,7])
assert.deepEqual(state.scores.map(p=>p.score),[0,0])

code=(await call(h,'create')).code
async function lobbyAction(id,action,avatar){
  const r=await handle(new Request('http://local/api',{method:'POST',headers:{'Content-Type':'application/json','x-avatars':'16','x-countdown':'1'},body:JSON.stringify({id,code,action,avatar,name:'Mum',step:-1})}))
  return r.json()
}
await lobbyAction(p,'join',0)
assert.deepEqual((await lobbyAction(p,'avatar',15)).avatars,[15])
assert.deepEqual((await lobbyAction(h,'read')).avatars,[15])
assert.ok((await lobbyAction(p,'avatar',16)).error)
const opening=await lobbyAction(h,'next')
assert.ok(opening.countdown && !opening.musicStart)
assert.equal((await lobbyAction(p,'avatar',1)).avatars[0],15)
Date.now=()=>opening.opensAt-1
assert.equal((await call(p,'pick',opening.step,2)).choice,null)
assert.equal((await call(h,'next',opening.step)).step,opening.step)
Date.now=()=>opening.opensAt
assert.equal((await call(p,'pick',opening.step,2)).choice,2)
assert.equal((await call(h,'next',opening.step)).opensAt,0)
Date.now=realNow
console.log('Passed lobby avatar changes and countdown locks')

code=(await call(h,'create')).code
await call(p,'join')
await call(q,'join')
db.prepare('UPDATE rooms SET step=1162 WHERE code=?').run(code)
const final=await call(h,'next',1162)
assert.ok(final.podiumAt>final.serverTime)
assert.equal(final.musicStart,null)
assert.equal(final.opensAt,0)
assert.equal((await call(p,'read')).podiumAt,final.podiumAt)
assert.equal((await call(q,'read')).podiumAt,final.podiumAt)
const rankScores=runInNewContext(fs.readFileSync('finale.js','utf8')+';standings')
const ranked=rankScores({scores:[{name:'C',score:5},{name:'A',score:5},{name:'B',score:1}],players:['A','B','C'],avatars:[15,0,6]})
assert.deepEqual(Array.from(ranked,p=>[p.place,p.icon]),[[1,6],[1,15],[3,0]])
console.log('Passed podium timing, tied places and avatar order')

// Two swapped athletes leave three exact matches, worth three points.
code=(await call(h,'create')).code
await call(p,'join')
db.prepare('UPDATE rooms SET step=1226 WHERE code=?').run(code)
assert.equal((await call(p,'pick',1226,43125)).choice,43125)
db.prepare('UPDATE rooms SET step=1255 WHERE code=?').run(code)
assert.equal((await call(p,'read')).points,3)
db.prepare('UPDATE rooms SET step=1143 WHERE code=?').run(code)
const oldReveal=await call(p,'read')
assert.match(oldReveal.title,/School of American Ballet/)
assert.equal(oldReveal.fact,undefined)
console.log('Passed partial ranking credit and original wording for ongoing games')

for(const [query,expected] of [['',''],['?room=123456&extra=1','?room=123456'],['?room=bad','']]){
  const html=await (await handle(new Request('https://merrellchristmasquiz.online/'+query))).text()
  const head=html.split('</head>')[0]
  assert.ok(head.includes('property="og:url" content="https://merrellchristmasquiz.online/'+expected+'"'))
  assert.ok(head.includes('property="og:image" content="https://merrellchristmasquiz.online/quiz-preview.png"'))
  assert.ok(head.includes('name="twitter:card" content="summary_large_image"'))
  assert.ok(head.includes('property="og:description" content="Who remembers anything about 2026?"'))
}
const preview=await handle(new Request('http://local/quiz-preview.png'))
assert.equal(preview.headers.get('content-type'),'image/png')
const png=Buffer.from(await preview.arrayBuffer())
assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[1200,630])
console.log('Passed homepage and invite link previews')

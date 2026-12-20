import {handle} from './dev.js'
import assert from 'node:assert/strict'
import qs from './questions.js'
import fs from 'node:fs'
const [h,p,q]=Array.from({length:3},()=>crypto.randomUUID())
let code
async function call(id,action,step=-1,a=0){
const r=await handle(new Request('http://local/api',{method:'POST',headers:{'Content-Type':'application/json','x-step':step},body:JSON.stringify({id,code,action,step,a,name:id===p?'A':'B'})}))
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
assert.deepEqual(qs[3].slice(3,7),['Bramble-Bush','Crumpet-Tree','Bong-Tree','Dong-Tree'])
assert.equal(qs[1][3+qs[1][2]],'At least 4 inches')
const clip=await handle(new Request('http://local/joe.mp4'))
assert.ok(Buffer.from(await clip.arrayBuffer()).equals(fs.readFileSync('joe.mp4')))
const range=await handle(new Request('http://local/joe.mp4',{headers:{Range:'bytes=0-1'}}))
assert.equal(range.status,206)
assert.equal((await range.arrayBuffer()).byteLength,2)
let state=await call(h,'next')
for(const [i,[,title,c]] of qs.entries()){
const {step}=state
assert.equal(state.total,qs.length)
assert.equal(state.number,i+1)
assert.equal(state.title,title)
if(i===1){
assert.deepEqual(state.options,['2 inches','3 inches','4 inches','5 inches','6 inches'])
assert.equal(state.answered,0)
for(const a of [0,1,2,3,4])assert.equal((await call(p,'pick',step,a)).choice,a)
for(const a of [-1,2.5,5])assert.equal((await call(p,'pick',step,a)).choice,4)
}else assert.deepEqual(state.options,qs[i].slice(3,7))
assert.equal(state.photo,qs[i][7])
assert.ok(state.alt)
const photo=await handle(new Request('http://local/photos/'+state.photo+'.jpg'))
assert.equal(photo.headers.get('content-type'),'image/jpeg')
assert.equal(Buffer.from(await photo.arrayBuffer()).readUInt16BE(0),0xffd8)
assert.equal(state.correct,undefined)
assert.equal(state.reveal,false)
if(i===5){
assert.match(title,/Devil Woman/)
assert.ok(state.musicStart>Date.now())
assert.equal((await call(q,'read')).musicStart,state.musicStart)
}else assert.equal(state.musicStart,null)
assert.equal((await call(p,'next',step)).step,step)
const s=await call(p,'pick',step,c)
assert.equal(s.correct,undefined)
assert.equal(s.musicStart,state.musicStart)
assert.equal(s.scores,undefined)
assert.equal((await call(p,'pick',step,(c+1)%4)).choice,(c+1)%4)
assert.equal((await call(h,'read')).answered,1)
assert.equal((await call(p,'pick',step,c)).choice,c)
await call(q,'pick',step,c)
await call(q,'pick',step,i===1?4:(c+1)%4)
assert.equal((await call(h,'read')).answered,2)
state=await call(h,'next',step)
const late=await call(p,'pick',step,(c+1)%4)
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
assert.equal(state.reveal,true)
assert.equal(state.musicStart,null)
assert.equal(state.photo,qs[i][7])
assert.equal(state.correct,c)
assert.equal(state.scores,undefined)
assert.equal((await call(p,'read')).choice,c)
const wrong=await call(q,'pick',state.step,c)
assert.equal(wrong.choice,i===1?4:(c+1)%4)
assert.equal(wrong.scores,undefined)
assert.equal((await call(q,'next',state.step)).step,state.step)
state=await call(h,'next',state.step)
}
assert.deepEqual((await call(q,'read')).scores.map(p=>p.score),[qs.length,0])
assert.equal(state.total,qs.length)
console.log(`Passed ${qs.length} questions, ${qs.length} reveals and final scores`)

// Ties and late joins preserve the original vote indices.
code=(await call(h,'create')).code
await call(q,'join')
state=await call(h,'next')
for(let i=0;i<10;i++)state=await call(h,'next',state.step)
await call(q,'pick',state.step,0)
await call(p,'join')
const tied=await call(h,'next',state.step)
assert.deepEqual(tied.players,['B','A'])
assert.deepEqual(tied.votes,[1,0])
assert.deepEqual(tied.leaders,['B','A'])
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
    state={...state,musicStart:8500,number:5}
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

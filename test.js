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
let state=await call(h,'next')
for(const [i,[,title,c]] of qs.entries()){
const {step}=state
assert.equal(state.total,qs.length)
assert.equal(state.number,i+1)
assert.equal(state.title,title)
assert.deepEqual(state.options,qs[i].slice(3,7))
assert.equal(state.photo,qs[i][7])
assert.ok(state.alt)
const photo=await handle(new Request('http://local/photos/'+state.photo+'.jpg'))
assert.equal(photo.headers.get('content-type'),'image/jpeg')
assert.equal(Buffer.from(await photo.arrayBuffer()).readUInt16BE(0),0xffd8)
assert.equal(state.correct,undefined)
assert.equal(state.reveal,false)
if(i===3){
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
await call(q,'pick',step,(c+1)%4)
assert.equal((await call(h,'read')).answered,2)
state=await call(h,'next',step)
const late=await call(p,'pick',step,(c+1)%4)
if(!state.reveal)assert.equal(late.choice,null)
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
assert.equal(wrong.choice,(c+1)%4)
assert.equal(wrong.scores,undefined)
assert.equal((await call(q,'next',state.step)).step,state.step)
state=await call(h,'next',state.step)
}
assert.deepEqual((await call(q,'read')).scores.map(p=>p.score),[qs.length,0])
assert.equal(state.total,qs.length)
console.log(`Passed ${qs.length} questions, ${qs.length} reveals and final scores`)

// Exercise the actual scheduling code with a controllable audio clock.
const {runInNewContext}=await import('node:vm')
const starts=[]
let stops=0
const button={}
const sandbox={
  document:{querySelector:()=>button,addEventListener(){}},
  window:{addEventListener(){}},setInterval(){},
  performance:{now:()=>5000},starts,
  fakeContext:{currentTime:10,state:'running',outputLatency:.05,
    createBufferSource:()=>({connect(){},disconnect(){},stop(){stops++},start(...a){starts.push(a)}})}
}
runInNewContext(fs.readFileSync('music.js','utf8')+`
let state={musicStart:8500}
offset=1000
audioContext=fakeContext
track={duration:214}
scheduleMusic()
scheduleMusic()
state.musicStart=null
scheduleMusic()
state.musicStart=4000
scheduleMusic()
audioContext.state='suspended'
scheduleMusic()
`,sandbox)
assert.deepEqual(starts,[[12.45,0],[10,2.05]])
assert.equal(stops,1)
assert.equal(button.hidden,false)
console.log('Passed music scheduling, cancellation, catch-up and tap fallback')

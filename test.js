import {handle} from './dev.js'
import assert from 'node:assert/strict'
import qs from './questions.js'
const [h,p,q]=Array.from({length:3},()=>crypto.randomUUID())
let code
async function call(id,action,step=-1,a=0){
const r=await handle(new Request('http://local/api',{method:'POST',headers:{'Content-Type':'application/json','x-step':step},body:JSON.stringify({id,code,action,step,a,name:id===p?'A':'B'})}))
return r.json()
}
code=(await call(h,'create')).code
await call(p,'join');await call(q,'join')
assert.equal((await call(p,'next')).step,-1)
await call(h,'next')
for(let i=0;i<20;i++){
const n=2*i,c=qs[i][2]
const s=await call(p,'pick',n,c)
assert.equal(s.correct,undefined)
assert.equal(s.scores,undefined)
assert.equal((await call(p,'pick',n,(c+1)%4)).choice,c)
await call(q,'pick',n,(c+1)%4)
assert.equal((await call(h,'read')).answered,2)
assert.equal((await call(h,'next',n)).correct,c)
assert.equal((await call(p,'read')).choice,c)
assert.equal((await call(q,'read')).scores,undefined)
await call(h,'next',n+1)
}
assert.deepEqual((await call(q,'read')).scores.map(p=>p.score),[20,0])
console.log('Passed')

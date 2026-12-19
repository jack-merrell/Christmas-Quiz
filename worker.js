import questions from './questions.js'
export default {async fetch(req,{DB}){
const url=new URL(req.url)
if(url.pathname!='/api')return new Response(PAGE,{headers:{'Content-Type':'text/html;charset=utf-8'}})
const send=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
const fail=error=>send({error},400)
if(req.method!='POST'||!req.headers.get('Content-Type')?.startsWith('application/json'))return fail('Invalid request')
let {id,code,action,name,step,a}=await req.json()
if(typeof id!='string'||!/^[-a-f0-9]{36}$/.test(id))return fail('Invalid session')
const sql=(s,...p)=>DB.prepare(s).bind(...p)
const cutoff=Date.now()-86400000
if(action=='create'){
code=String(100000+crypto.getRandomValues(new Uint32Array(1))[0]%900000)
await DB.batch(['picks','players'].map(t=>sql('DELETE FROM '+t+' WHERE room IN (SELECT code FROM rooms WHERE created<?)',cutoff)).concat(sql('DELETE FROM rooms WHERE created<?',cutoff),sql('INSERT INTO rooms(code,host,created) VALUES(?,?,?)',code,id,Date.now())))
}
if(!/^\d{6}$/.test(code))return fail('Enter a six-digit room code.')
const room=await sql('SELECT * FROM rooms WHERE code=? AND created>?',code,cutoff).first()
if(!room)return fail('Room not found. Check the code or ask your host.')
const host=room.host===id
const end=questions.length*2
if(action=='join'&&!host){
if(room.step>=end)return fail('This quiz has finished.')
name=String(name||'').trim()
if(!name||name.length>22)return fail('Enter a name up to 22 characters.')
await sql('INSERT OR IGNORE INTO players VALUES(?,?,?)',code,id,name).run()
}
const me=host?null:await sql('SELECT name FROM players WHERE room=? AND id=?',code,id).first()
if(!host&&!me)return fail(action=='join'?'That name is taken. Try another.':'Join the room to play.')
if(action=='next'&&host&&step===room.step&&step<end){
const result=await sql('UPDATE rooms SET step=step+1 WHERE code=? AND step=? AND EXISTS(SELECT 1 FROM players WHERE room=?)',code,step,code).run()
if(result.meta.changes)room.step++
}
step=room.step
const n=Math.floor(step/2), reveal=step%2===1
if(action=='pick'&&me&&step>=0&&step<end&&!reveal&&Number.isInteger(a)&&a>=0&&a<4){
const submitted=Number(req.headers.get('x-step'))
if(submitted===step)await sql('INSERT OR IGNORE INTO picks SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM rooms WHERE code=? AND step=?)',code,id,n,a,code,step).run()
}
const {results}=await sql('SELECT players.name,players.id,picks.a FROM players LEFT JOIN picks ON players.id=picks.id AND players.room=picks.room AND picks.n=? WHERE players.room=?',n,code).all()
const state={code,host,step,name:me?.name,players:results.map(p=>p.name),answered:results.filter(p=>p.a!=null).length,choice:results.find(p=>p.id===id)?.a}
if(step>=0&&step<end){
const [category,title,correct,...options]=questions[n]
Object.assign(state,{category,title,options,correct:reveal?correct:undefined})
}
if(step===end){
const {results:picks}=await sql('SELECT * FROM picks WHERE room=?',code).all()
state.scores=results.map(p=>({name:p.name,score:picks.filter(x=>x.id===p.id&&questions[x.n][2]===x.a).length})).sort((a,b)=>b.score-a.score)
}
return send(state)
}}

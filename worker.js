function decodeMedia(data){
const bytes=new Uint8Array(data.length*3/4)
let size=0
for(let i=0;i<data.length;i+=32768){
const chunk=atob(data.slice(i,i+32768))
for(let j=0;j<chunk.length;j++)bytes[size++]=chunk.charCodeAt(j)
}
return bytes.subarray(0,size)
}
export default {async fetch(req,{DB}){
const url=new URL(req.url)
if(url.pathname==='/quiz-preview.png')return new Response(decodeMedia(PREVIEW),{headers:{'Content-Type':'image/png','Cache-Control':'public, max-age=86400'}})
if(url.pathname==='/favicon.ico')return new Response(decodeMedia(FAVICON),{headers:{'Content-Type':'image/x-icon','Cache-Control':'public, max-age=86400'}})
if(url.pathname==='/credits')return new Response(CREDITS,{headers:{'Content-Type':'text/html;charset=utf-8'}})
if(url.pathname==='/clock')return Response.json(Date.now(),{headers:{'Cache-Control':'no-store'}})
const clip={'/kane.mp4':KANE,'/joe.mp4':VIDEO,'/race.mp4':HINT,'/owl.mp4':OWL}[url.pathname]
if(clip){
const bytes=decodeMedia(clip)
const headers={'Content-Type':'video/mp4','Accept-Ranges':'bytes','Cache-Control':'public, max-age=86400'}
const range=req.headers.get('Range')?.match(/^bytes=(\d+)-(\d*)$/)
if(range){
  const first=Number(range[1]),last=Math.min(Number(range[2]||bytes.length-1),bytes.length-1)
  if(first>last)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+bytes.length}})
  headers['Content-Range']=`bytes ${first}-${last}/${bytes.length}`
  return new Response(bytes.slice(first,last+1),{status:206,headers})
}
return new Response(bytes,{headers})
}
const image=url.pathname.match(/^\/photos\/(legacy|joe|poetry|robot|kane|press|athlete[1-5]|kerr|odyssey|portrait|[0-9]+)\.jpg$/)
if(image){
const src=PHOTOS[image[1]]
if(!src)return new Response('Not found',{status:404})
return new Response(Uint8Array.from(atob(src),c=>c.charCodeAt(0)),{
  headers:{'Content-Type':'image/jpeg','Cache-Control':'public, max-age=86400'}
})
}
if(url.pathname!='/api'){
  // Keep shared invitations linked to the right room without reflecting arbitrary parameters.
  const invite=url.searchParams.get('room')
  const query=/^[0-9]{6}$/.test(invite)?'?room='+invite:''
  return new Response(PAGE.replace('ROOM_QUERY',query),{headers:{'Content-Type':'text/html;charset=utf-8'}})
}
const send=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
const fail=error=>send({error},400)
if(req.method!='POST'||!req.headers.get('Content-Type')?.startsWith('application/json'))return fail('Invalid request')
let {id,code,action,name,hostName,avatar,step,a}=await req.json()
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
// Keep the question indices stable for rooms that have already started.
const start=room.step<0?1200:Math.floor(room.step/100)*100
const legacy=start===0
const set=start>=1200?currentQuestions:start>=1100?beforeCopyEdit:beforeCopyEdit.map(row=>{
  if(row[7]==='kane')return previousET
  if(start<1000 && row[0]==='Fake News')return previousComedy
  if(start<900 && row[11])return previousTravel
  if(start<800 && row[7]==="kerr"){
    if(start<700)return previousFilm
    const original=row.slice()
    original[9]={...row[9],tolerance:100}
    return original
  }
  if(start<500 && row[7]==='robot')return previousTV
  return row
})
const questions=legacy?legacyQuestions:start>=300?set:
  set.filter(row=>row[7]!=='poetry' && (start!==100 || row[7]!=='joe'))
// The vote and results take two steps, without consuming a question.
const halfway=questions.length/2
const voteStep=start>=400?start+halfway*2:Infinity
const end=start+questions.length*2+(start>=400?2:0)
function questionIndex(step){
  return Math.floor((step-start)/2)-(step>voteStep+1?1:0)
}
const reviewStart=end+1
function nextStep(current){
if(current===-1)return start
if(current===voteStep||current===voteStep+1)return current+1
if(current>=reviewStart)return current===reviewStart+questions.length-1?end:current+1
const next=current+2
return next===end?reviewStart:next
}
if(action=='join'&&!host){
if(room.step>=end)return fail('This quiz is closed to new players.')
name=String(name||'').trim()
if(!name||name.length>22)return fail('Enter a name up to 22 characters.')
await sql('INSERT OR IGNORE INTO players VALUES(?,?,?)',code,id,name).run()
}
// Register a playing host only at the start, before the first question opens.
const playingHost=host && action==='next' && room.step===-1 && step===-1 && hostName!=null
if(playingHost){
  name=String(hostName).trim()
  if(!name||name.length>22)return fail('Enter a name up to 22 characters.')
  await sql('INSERT OR IGNORE INTO players SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM rooms WHERE code=? AND step=-1)',code,id,name,code).run()
}
const me=await sql('SELECT name FROM players WHERE room=? AND id=?',code,id).first()
if(playingHost && !me)return fail('That name is taken. Try another.')
if(!host&&!me)return fail(action=='join'?'That name is taken. Try another.':'Join the room to play.')
// Player metadata at -2 stays outside the vote (-1) and scored answers.
const validAvatar=/^(?:[0-9]|1[0-5])$/.test(String(avatar))
if(action==='avatar' && !host && room.step===-1){
  if(!validAvatar)return fail('Choose a character.')
  await sql('INSERT OR REPLACE INTO picks SELECT ?,?,-2,? WHERE EXISTS(SELECT 1 FROM rooms WHERE code=? AND step=-1)',code,id,Number(avatar),code).run()
}
if((playingHost || (action==='join'&&!host)) && validAvatar){
  await sql('INSERT OR IGNORE INTO picks VALUES(?,?,?,?)',code,id,-2,Number(avatar)).run()
}
if(action==='audio'){
return new Response(decodeMedia(TRACK),{headers:{'Content-Type':'audio/mpeg','Cache-Control':'private, no-store'}})
}
const playerCount=async()=>(await sql('SELECT count(*) AS size FROM players WHERE room=?',code).first()).size
// The room's cue timestamp gates either the opening countdown or the music intro.
const opensAt=()=>room.step!==end && room.music_start ? room.music_start+(room.step===start?0:8000) : 0
if(Date.now()>=opensAt()&&action=='next'&&host&&step===room.step&&step!==end){
let next=nextStep(step)
// Skip both prediction steps for a solo player. Keep later question indices stable.
if(next===voteStep && await playerCount()===1)next+=2
// One server clock cue per step. The finale uses it to keep the podium in sync.
let cue=null
if(next===end)cue=Date.now()+1900
else if(next===start && req.headers.has("x-countdown"))cue=Date.now()+5400
else if(next<end && next!==voteStep && next!==voteStep+1 && questions[questionIndex(next)]?.[1].includes('Devil Woman'))cue=Date.now()+2500
const result=await sql('UPDATE rooms SET step=?,music_start=? WHERE code=? AND step=? AND EXISTS(SELECT 1 FROM players WHERE room=?)',next,cue,code,step,code).run()
if(result.meta.changes)Object.assign(room,{step:next,music_start:cue})
}
step=room.step
const poll=step===voteStep||step===voteStep+1
const reveal=step>=reviewStart||step===voteStep+1
// Store predictions separately under -1. Players are appended in join order.
const n=poll?-1:reveal?step-reviewStart:questionIndex(step)
if(action==='finishClip'){
  const media=questions[n]?.[7]
  if(!reveal || !['robot','kane'].includes(media))return fail('This clip is only available during the answer reveal.')
  return new Response(decodeMedia(media==='kane'?KANE_SOUND:FINISH),{headers:{'Content-Type':'video/mp4','Cache-Control':'private, no-store'}})
}
// Range picks and tolerances use integer steps (hundredths for the mile).
function points(index,pick){
  const row=questions[index]
  if(pick==null)return 0
  if(row[11])return [...String(pick)].filter((id,i)=>id===String(row[2])[i]).length
  return Number(Math.abs(pick-row[2])<=(row[9]?.tolerance??0))
}
// Each digit is a unique athlete ID in the player's chosen order.
const ranking=questions[n]?.[11]
const range=questions[n]?.[9]
const optionCount=poll?await playerCount():range ? range.max-range.min+1 : 4
if(Date.now()>=opensAt()&&action=='pick'&&me&&step>=0&&step<end&&!reveal&&Number.isInteger(a)&&(ranking?[...String(a)].sort().join("")==="12345":a>=0&&a<optionCount)){
const submitted=req.headers.get('x-step')
if(submitted===String(step))await sql('INSERT OR REPLACE INTO picks SELECT ?,?,?,? WHERE EXISTS(SELECT 1 FROM rooms WHERE code=? AND step=?)',code,id,n,a,code,step).run()
}
const {results}=await sql('SELECT players.name,players.id,picks.a,icons.a AS avatar FROM players LEFT JOIN picks icons ON icons.room=players.room AND icons.id=players.id AND icons.n=-2 LEFT JOIN picks ON players.id=picks.id AND players.room=picks.room AND picks.n=? WHERE players.room=? ORDER BY players.rowid',n,code).all()
// Older pages only know the original eight characters.
const avatarCount=req.headers.get("x-avatars")==="16"?16:8
const state={serverTime:Date.now(),code,host,step,musicStart:step===start||step===end?null:room.music_start,opensAt:opensAt(),countdown:step===start && !!room.music_start,total:questions.length,name:me?.name,avatars:results.map((p,i)=>(p.avatar??i%8)%avatarCount),players:results.map(p=>p.name),answered:results.filter(p=>p.a!=null).length,choice:results.find(p=>p.id===id)?.a}
if(poll){
  Object.assign(state,{poll:true,reveal,resume:halfway+1})
  if(reveal){
    state.votes=results.map(()=>0)
    for(const player of results)if(player.a!=null)state.votes[player.a]++
  }
}else if(step>=0&&step!==end){
const [category,title,correct,A,B,C,D,photo,alt]=questions[n]
if(reveal && questions[n][10]){
  state.fact=questions[n][10]
  if(range?.scale)state.earned=Boolean(points(n,state.choice))
}
// A precision slider needs only its bounds, not thousands of option labels.
const options=range?.scale ? [] : range ? Array.from({length:optionCount},(_,i)=> (range.min+i)+' '+range.unit) : [A,B,C,D]
if(ranking){
  const order=ranking.map((_,i)=>i+1).sort((a,b)=>ranking[a-1].localeCompare(ranking[b-1],'en'))
  state.ranking=ranking
  state.initial=Number(order.join(''))
  if(reveal)state.points=points(n,state.choice)
}
if(range)state.range=range
// The earrings photo ID stays fixed when the prompt changes.
if(start>=600 && photo===12)state.tapMap=true
if(photo)Object.assign(state,{photo,alt})
if(legacy&&n===1)Object.assign(state,{photo:'legacy',alt:'Joni Mitchell beside an American flag'})
Object.assign(state,{number:n+1,reveal,category,title,options,correct:reveal?correct:undefined})
}
if(step===end || (poll&&reveal)){
const {results:picks}=await sql('SELECT * FROM picks WHERE room=? AND n>=0 AND n<?',code,poll?halfway:questions.length).all()
const scores=results.map(p=>({name:p.name,score:picks.reduce((sum,x)=>sum+(x.id===p.id?points(x.n,x.a):0),0)})).sort((a,b)=>b.score-a.score)
if(poll)state.leaders=scores.filter(p=>p.score===scores[0].score).map(p=>p.name)
else {state.podiumAt=room.music_start;state.scores=scores;state.maxScore=questions.length+(start>=900?4:0)}
}
return send(state)
}}

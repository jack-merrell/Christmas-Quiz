// Use a monotonic clock and the fastest recent server round trip to avoid
// depending on the time set on any player's phone.
const musicButton=document.querySelector('#enableMusic')
let loading,scheduled,offset,clockRoom
let samples=[]
async function sampleClock(){
  const start=performance.now()
  try{
    const res=await fetch('/clock',{cache:'no-store',signal:AbortSignal.timeout(4000)})
    const server=await res.json()
    const end=performance.now()
    if(!Number.isFinite(server))return
    samples=samples.filter(s=>end-s.end<60000)
    samples.push({end,rtt:end-start,offset:server-(start+end)/2})
    offset=samples.reduce((a,b)=>a.rtt<b.rtt?a:b).offset
    scheduleMusic()
  }catch{}
}
// Use the phone's media channel. The MP3 has three seconds of silence before
// the song, so we can authorise this same element during an earlier tap.
const player=new Audio()
player.preload='auto'
const lead=3
let primed=false,priming=false,blocked=false
function stopMusic(){
  scheduled=null
  blocked=false
  musicButton.hidden=true
  if(!priming)player.pause()
}
function position(){
  return Math.max(0,lead+(performance.now()+offset-state.musicStart)/1000)
}
function align(tolerance){
  if(!scheduled || scheduled!==state?.musicStart || !player.readyState)return
  const target=position()
  if(target<player.duration && Math.abs(player.currentTime-target)>tolerance)player.currentTime=target
}
player.addEventListener('playing',()=>align(.09))
player.addEventListener('timeupdate',()=>align(.4))
player.addEventListener('pause',()=>{
  if(scheduled && player.paused && !player.ended && !document.hidden){
    scheduled=null
    blocked=true
    musicButton.hidden=false
  }
})
function scheduleMusic(){
  const cue=state?.musicStart
  if(!cue || document.hidden){stopMusic();return}
  if(scheduled===cue)return
  if(blocked || !player.src || offset==null){
    musicButton.hidden=!blocked && !!loading
    return
  }
  priming=false
  scheduled=cue
  musicButton.hidden=true
  if(position()>=player.duration)return
  align(0)
  player.play().then(()=>align(.09)).catch(()=>{
    if(scheduled!==cue)return
    scheduled=null
    blocked=true
    musicButton.hidden=false
  })
}
function unlockMusic(){
  if(!state || state.scores || state.reveal)return
  if(state.musicStart){
    blocked=false
    syncMusic()
    return
  }
  if(!player.src || primed || priming || state.number>5)return
  priming=true
  player.currentTime=0
  player.play().then(()=>{
    if(!priming)return
    primed=true
    priming=false
    player.pause()
    player.currentTime=0
  }).catch(()=>{priming=false})
}
function syncMusic(){
  if(!state || state.scores || state.reveal){stopMusic();return}
  if(clockRoom!==state.code){
    clockRoom=state.code
    sampleClock()
    setTimeout(sampleClock,250)
    setTimeout(sampleClock,850)
  }
  if(!player.src && !loading && (state.step===-1 || state.number<=5 || state.musicStart)){
    loading=fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({action:'audio',code:state.code,id}),signal:AbortSignal.timeout(25000)})
      .then(r=>{if(!r.ok)throw Error();return r.blob()})
      .then(blob=>{player.src=URL.createObjectURL(blob);player.load()})
      .catch(()=>{if(state?.musicStart)toast('Couldn’t load music. Tap to retry.')})
      .finally(()=>{loading=null;scheduleMusic()})
  }
  scheduleMusic()
}
document.addEventListener('click',unlockMusic,true)
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){stopMusic();return}
  if(state && !state.scores){act('read',{code:state.code}).then(syncMusic);sampleClock()}
})
window.addEventListener('pagehide',stopMusic)
setInterval(()=>{if(state && !state.reveal && !state.scores && !document.hidden)sampleClock()},15000)

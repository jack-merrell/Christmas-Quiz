// Use a monotonic clock and the fastest recent server round trip to avoid
// depending on the time set on any player's phone.
const musicButton=document.querySelector('#enableMusic')
let audioContext,track,loading,source,scheduled,offset,clockRoom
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
function stopMusic(){
  if(source){source.stop();source.disconnect()}
  source=null
  scheduled=null
}
function scheduleMusic(){
  const cue=state?.musicStart
  if(!cue || document.hidden){
    musicButton.hidden=true
    stopMusic()
    return
  }
  const running=audioContext?.state==='running'
  musicButton.hidden=running && !!(track || loading)
  if(!running || !track || offset==null || scheduled===cue)return
  const delay=(cue-performance.now()-offset)/1000-(audioContext.outputLatency||0)
  if(-delay>=track.duration)return
  stopMusic()
  source=audioContext.createBufferSource()
  source.buffer=track
  source.connect(audioContext.destination)
  source.start(audioContext.currentTime+Math.max(0,delay),Math.max(0,-delay))
  scheduled=cue
}
// The host and players unlock Web Audio with their normal game controls.
function unlockMusic(){
  if(state?.scores || state?.reveal)return
  try{
    if(!audioContext){
      const Context=window.AudioContext||window.webkitAudioContext
      audioContext=new Context()
      audioContext.onstatechange=()=>{
        if(audioContext.state!=='running')stopMusic()
        scheduleMusic()
      }
      const silent=audioContext.createBufferSource()
      silent.buffer=audioContext.createBuffer(1,1,audioContext.sampleRate)
      silent.connect(audioContext.destination)
      silent.start()
    }
    if(audioContext.state!=='running')audioContext.resume().then(scheduleMusic).catch(scheduleMusic)
    if(state)syncMusic()
  }catch{if(state?.musicStart)toast('Music is unavailable in this browser.')}
}
function syncMusic(){
  if(!state || state.scores || state.reveal){
    scheduleMusic()
    return
  }
  if(clockRoom!==state.code){
    clockRoom=state.code
    sampleClock()
    setTimeout(sampleClock,250)
    setTimeout(sampleClock,850)
  }
  if(audioContext && !track && !loading && (state.step===-1 || state.number<=4 || state.musicStart)){
    loading=fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({action:'audio',code:state.code,id}),signal:AbortSignal.timeout(25000)})
      .then(r=>{if(!r.ok)throw Error();return r.arrayBuffer()})
      .then(bytes=>audioContext.decodeAudioData(bytes))
      .then(buffer=>{track=buffer})
      .catch(()=>{})
      .finally(()=>{loading=null;scheduleMusic()})
  }
  scheduleMusic()
}
document.addEventListener('click',unlockMusic,true)
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){stopMusic();return}
  if(state && !state.scores){sampleClock();act('read',{code:state.code}).then(scheduleMusic)}
})
window.addEventListener('pagehide',stopMusic)
setInterval(()=>{if(state && !state.reveal && !state.scores && !document.hidden)sampleClock()},15000)

const main=document.querySelector('main'),sound=document.querySelector('#sound'),msg=document.querySelector('#msg')
let state,busy=false,serial=0,timer,ctx,enabled=localStorage.sound==='on'
const id=localStorage.quizId ||= crypto.randomUUID()
function soundIcon(){
sound.innerHTML='<svg width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.3" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M2 9h4l6-5v16l-6-5H2Z"/><path d="'+(enabled?'M16 8q4 4 0 8M19 4q8 8 0 16':'M16 9l6 6m0-6-6 6')+'"/></svg>'
sound.setAttribute('aria-pressed',enabled)
}
function tone(freq=520){
if(!enabled||!window.AudioContext)return
ctx ||= new AudioContext()
const osc=ctx.createOscillator(),gain=ctx.createGain()
osc.frequency.value=freq
gain.gain.value=.08
gain.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+.25)
osc.connect(gain).connect(ctx.destination);osc.start();osc.stop(ctx.currentTime+.26)
}
sound.onclick=()=>{enabled=!enabled;localStorage.sound=enabled?'on':'off';soundIcon();tone()}
soundIcon()
function toast(t){msg.textContent=t;clearTimeout(timer);timer=setTimeout(()=>msg.textContent='',3200)}
function escapeName(s){return s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')}
function panel(html,wide=false){main.innerHTML='<section class="panel '+(wide?'wide':'')+'">'+html+'</section>'}
function joinForm(code=''){
panel(`<h2>Join a game</h2><form id="entry"><label>Room code<input name="code" inputmode="numeric" autocomplete="off" maxlength="6" pattern="[0-9]{6}" placeholder="6-digit code" value="${code}" required></label><label>Your nickname<input name="name" maxlength="22" required placeholder="Enter your name"></label><button class="primary">Join game</button></form><button class="small" onclick="location.href='/'">Back</button>`)
document.querySelector('#entry').onsubmit=e=>{e.preventDefault();act('join',Object.fromEntries(new FormData(e.target)))}
}
async function act(action,data={}){
if(busy)return
const seq=++serial
busy=action!=='read'
if(busy)tone()
try{
const r=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json','x-step':String(state?.step)},body:JSON.stringify({id,code:state?.code,step:state?.step,action,...data}),signal:AbortSignal.timeout(8000)})
const s=await r.json()
if(seq!==serial)return
if(s.error){
if(action==='read'){state=null;joinForm(data.code);if(s.error.startsWith('Join'))return}
toast(s.error);return
}
if(JSON.stringify(state)===JSON.stringify(s))return
if(state&&state.step!==s.step){tone(s.reveal?770:620);window.scrollTo(0,0)}
state=s
history.replaceState(null,'','/?room='+s.code)
render()
}catch(e){toast(action==='read'?'Reconnecting…':'Connection interrupted. Please try again.')}
finally{if(seq===serial)busy=false}
}
async function copyLink(){try{await navigator.clipboard.writeText(location.href);toast('Invite link copied')}catch{prompt('Copy this invite link',location.href)}}
function advance(){
if(state.step>=0&&!state.reveal&&state.answered<state.players.length&&!confirm('Some players haven’t answered yet. Close this question anyway?'))return
act('next')
}
function render(){
const {step,host,players,code,name,scores,category,title,choice,correct,options,answered}=state
if(step===-1){
let invite=''
if(host){
const qr=qrcode(0,'M');qr.addData(location.href);qr.make()
invite=`<div style="margin:16px auto 0">${qr.createSvgTag(4,12)}</div><button class="small" onclick="copyLink()">Copy invite link</button>`
}
panel(`<div class="tag">${host?'Host lobby':'You’re in, '+escapeName(name)+'!'}</div><div class="lobby-code">Room code <strong>${code}</strong></div>${invite}<p>Players (${players.length})</p>${players.map(p=>'<span class="chip">'+escapeName(p)+'</span>').join('')||'Waiting for players…'}${host?`<button class="primary" onclick="advance()" ${players.length?'':'disabled style="opacity:.55"'}>Start quiz</button>`:'<p>Waiting for the host to start…</p>'}<button class="small" onclick="location.href='/'">Home</button>`)
return
}
if(scores){
panel(`<div class="tag">Final scores · out of 20</div><h2>Leaderboard</h2><p>${scores.filter(p=>p.score===scores[0].score).map(p=>escapeName(p.name)).join(' & ')} ${scores[1]?.score===scores[0].score?'tie for first!':'wins!'}</p>${scores.map(p=>`<div class="row"><span>${scores.findIndex(x=>x.score===p.score)+1}. ${escapeName(p.name)}${name===p.name?' (you)':''}</span><b>${p.score} / 20</b></div>`).join('')}<button class="gold" onclick="location.href='/'">Back to home</button>`)
return
}
const {reveal,number,total}=state
const nextLabel=reveal
  ? (number===total?'Show final scores':'Reveal answer '+(number+1))
  : (number===total?'Reveal answer 1':'Next question')
panel(`<div class="tag">${category} · ${reveal?'Answer':'Question'} ${number} of ${total}</div><h3>${title}</h3>${number===2?document.querySelector("#photo").innerHTML:""}
${options.map((v,i)=>`<button class="option ${correct===i?'right':choice===i?(reveal?'wrong':'selected'):''}" onclick="act('pick',{a:${i}})" ${host||reveal||choice!=null?'disabled':''}><b>${'ABCD'[i]}</b>${v} ${correct===i?'✓':choice===i?(reveal?'✕':'•'):''}</button>`).join('')}
<p>${host?answered+' of '+players.length+' answered':reveal?(choice===correct?'Correct!':choice==null?'No answer submitted.':'Not this time!'):(choice==null?'Tap once to lock in your answer.':'Answer locked in. Waiting for the host…')}</p>
${host?`<button class="primary" onclick="advance()">${nextLabel}</button>`:reveal?'Waiting for the host…':''}
<div style="margin-top:23px;font-size:14px">${host?'Host <span class="room-note">· Room '+code+'</span>':escapeName(name)}</div>`,true)
}
const room=new URLSearchParams(location.search).get('room')
if(/^\d{6}$/.test(room)){joinForm(room);act('read',{code:room})}
else main.append(document.querySelector('#home').content.cloneNode(true))
async function poll(){if(state&&!state.scores&&!document.hidden)await act('read',{code:state.code});setTimeout(poll,1400)}
poll()

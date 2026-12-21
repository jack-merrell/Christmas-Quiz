const main=document.querySelector('main'),msg=document.querySelector('#msg')
let queued,state,busy=false,serial=0,timer
const id=localStorage.quizId ||= crypto.randomUUID()
function toast(t){msg.textContent=t;clearTimeout(timer);timer=setTimeout(()=>msg.textContent='',3200)}
function escapeName(s){return s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')}
function panel(html,wide=false){main.innerHTML='<section class="panel '+(wide?'wide':'')+'">'+html+'</section>'}
function joinForm(code=''){
document.body.classList.remove('playing')
panel(`<h2>Join a game</h2><form id="entry"><label>Room code<input name="code" inputmode="numeric" autocomplete="off" maxlength="6" pattern="[0-9]{6}" placeholder="6-digit code" value="${code}" required></label><label>Your nickname<input name="name" maxlength="22" required placeholder="Enter your name"></label>${picker()}<button class="primary">Join game</button></form><button class="small" onclick="location.href='/'">Back</button>`)
document.querySelector('#entry').onsubmit=e=>{e.preventDefault();unlockMusic();act('join',Object.fromEntries(new FormData(e.target)))}
}
async function act(action,data={}){
if(busy){
if(action==='pick')queued={step:state.step,data}
return
}
const seq=++serial
busy=action!=='read'

try{
const requestStart=performance.now()
const r=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json','x-step':String(state?.step),'x-avatars':String(characters.length),'x-countdown':'1'},body:JSON.stringify({id,code:state?.code,step:state?.step,action,...data}),signal:AbortSignal.timeout(8000)})
const s=await r.json()
if(Number.isFinite(s.serverTime)){if(offset==null)offset=s.serverTime-(requestStart+performance.now())/2;delete s.serverTime}
if(seq!==serial)return
if(s.error){
if(action==='read'){advanceDialog.close();state=null;syncMusic();joinForm(data.code);if(s.error.startsWith('Join'))return}
toast(s.error);return
}
if(JSON.stringify(state)===JSON.stringify(s))return
// The dialog stays mounted while the underlying question refreshes.
if(advanceDialog.open){
  if(!s.host || s.step!==state.step || s.code!==state.code)advanceDialog.close()
  else updateAdvanceDialog(s)
}
if(state&&state.step!==s.step){window.scrollTo(0,0)}
// Keep the host's nickname and focus while the lobby fills up.
if(s.host && s.step===-1 && state?.step===-1 && s.code===state.code){
  state=s
  document.querySelector('#roster').innerHTML=hostRoster(s.players)
  updateStart()
  return
}
// Keep the character chooser open when someone else joins.
if(!s.host && s.step===-1 && state?.step===-1 && s.code===state.code){
  state=s
  document.querySelector('#party').innerHTML=partyList()
  if(action==='avatar')document.querySelector('#myCharacter').innerHTML=playerFace(s.players.indexOf(s.name))
  return
}
// Preserve a drag while other players submit their orders.
if(s.ranking && state?.step===s.step && state.code===s.code && main.querySelector('.ranks')){
  state=s
  if(s.host)document.querySelector('#answered').textContent=s.answered+' of '+s.players.length+' answered'
  return
}
// Keep keyboard focus and the latest tap while an earlier pick is in flight.
if(s.tapMap && state?.step===s.step && state.code===s.code && main.querySelector('.country-map')){
  state=s
  markCountry(queued?.data.a ?? s.choice)
  if(s.host)document.querySelector('#answered').textContent=s.answered+' of '+s.players.length+' answered'
  return
}
// Preserve the thumb, keyboard focus and video while other players answer.
if(s.range && s.name && !s.reveal && state?.step===s.step && state.code===s.code && document.querySelector('#height')){
  state=s
  if(s.host)document.querySelector('#answered').textContent=s.answered+' of '+s.players.length+' answered'
  const input=document.querySelector('#height')
  if(!queued && !input.matches(':active') && s.choice!=null)showHeight(input,s.range.min+s.choice)
  return
}
state=s
syncMusic()
history.replaceState(null,'','/?room='+s.code)
render()
}catch(e){toast(action==='read'?'Reconnecting…':'Connection interrupted. Please try again.')}
finally{
if(seq===serial){
busy=false
if(action==='pick' && state?.tapMap && !queued)markCountry(state.choice)
const pending=queued
queued=null
if(pending && pending.step===state?.step)act('pick',pending.data)
}
}
}
async function copyLink(){try{await navigator.clipboard.writeText(location.href);toast('Invite link copied')}catch{prompt('Copy this invite link',location.href)}}
const advanceDialog=document.querySelector('#advanceDialog')
const waitButton=document.querySelector('#waitButton')
const proceedButton=document.querySelector('#proceedButton')
function updateAdvanceDialog(s){
  const remaining=s.players.length-s.answered
  const verb=s.poll?'voted':'answered'
  document.querySelector('#advanceTitle').textContent=s.poll?'Close voting?':'Close question '+s.number+'?'
  document.querySelector('#advanceStatus').textContent=remaining===0
    ? 'Everyone has '+verb+'!'
    : (remaining===1?'1 player hasn’t ':remaining+' players haven’t ')+verb+' yet.'
  waitButton.textContent=remaining?'Keep waiting':'Go back'
  proceedButton.textContent=s.poll?'Reveal results':s.number===s.total?'Reveal answers':'Next question'
}
function advance(){
  if(busy || !state?.host || advanceDialog.open)return
  if(state.step>=0 && !state.reveal && state.answered<state.players.length){
    updateAdvanceDialog(state)
    advanceDialog.showModal()
    return
  }
  act('next')
}
waitButton.onclick=()=>advanceDialog.close()
proceedButton.onclick=()=>{
  if(!advanceDialog.open)return
  advanceDialog.close()
  act('next')
}
function showHeight(input,value){
  input.value=value
  const label=state.range.scale?formatSeconds(value):value+' '+state.range.unit
  input.setAttribute('aria-valuetext',label)
  document.querySelector('#heightValue').textContent=label
  input.classList.add('chosen')
}
function chooseHeight(input){
  if(!state.name || state.reveal || !state.range)return
  const value=Number(input.value)
  showHeight(input,value)
  act('pick',{a:value-state.range.min})
}
function markCountry(choice){
  const map=main.querySelector('.country-map')
  if(!map)return
  for(const button of map.querySelectorAll('button')){
    const i=Number(button.value)
    const selected=i===choice
    const correct=state.reveal && i===state.correct
    const status=correct?'right':selected?(state.reveal?'wrong':'selected'):''
    button.setAttribute('aria-pressed',String(selected))
    button.setAttribute('aria-label',state.options[i]+(correct?', correct answer':status==='wrong'?', incorrect':''))
    button.querySelector('span').textContent=correct?'✓':status==='wrong'?'✕':selected?'●':''
    button.dataset.status=status
    map.querySelector('g[data-country="'+state.options[i]+'"]').dataset.status=status
  }
}
function chooseCountry(i){
  if(!state.tapMap || state.reveal || !state.name || i<0)return
  markCountry(i)
  act('pick',{a:i})
}
function countryMap(){
  const {options,reveal,name,photo,alt}=state
  const labels=options.map((place,i)=>`<button type="button" data-country="${place}" value="${i}" ${reveal||!name?'disabled':''}>${place}<span aria-hidden="true"></span></button>`).join('')
  return `<div class="geography${reveal?' solution':''}">
    <img src="/photos/${photo}.jpg" alt="${alt}" width="700" height="360">
    <div class="country-map" role="group" aria-label="Choose a country">
      <!--EARRINGS_MAP-->${labels}
    </div>
  </div>`
}
function bindCountryMap(){
  const map=main.querySelector('.country-map')
  markCountry(state.choice)
  map.onclick=event=>{
    const target=event.target.closest('[data-country]')
    if(target)chooseCountry(state.options.indexOf(target.dataset.country))
  }
}
function heightControl(){
  const {host,choice,correct,reveal,range:{min,max,unit}}=state
  const value=min+(reveal?correct:choice??0)
  const label=reveal?'Correct answer · '+value+' '+unit:
    !state.name?min+'–'+max+' '+unit:choice==null?'Choose a height':value+' '+unit
  const ticks=Array.from({length:max-min+1},(_,i)=>`<span>${min+i}</span>`).join('')
  return `<div class="measure ${reveal?'solution':''}">
    <output id="heightValue" for="height">${label}</output>
    <input type="range" id="height" aria-label="Minimum height in inches" aria-valuetext="${label}"
      class="${reveal||choice!=null?'chosen':''}" min="${min}" max="${max}" step="1" value="${value}"
      ${!state.name||reveal?'disabled':''} oninput="chooseHeight(this)" onclick="if(!this.classList.contains('chosen'))chooseHeight(this)">
    <div class="ticks" aria-hidden="true">${ticks}</div>
    ${reveal&&state.name?`<div class="chip">${choice==null?'No answer':'Your answer · '+(choice+min)+' '+unit+(choice===correct?' ✓':' ✕')}</div>`:''}
  </div>`
}
function formatSeconds(value){
  return (value/100).toFixed(2)+' s'
}
// Track relative motion after the initial tap. Keep fractional hundredths
// between events so even very small movements accumulate on high-refresh phones.
function bindMileSlider(){
  const track=document.querySelector('.mile-track')
  const input=track.querySelector('input')
  const min=Number(input.min),max=Number(input.max)
  let drag=null
  function setTime(value){
    drag.value=Math.max(min,Math.min(max,value))
    const next=Math.round(drag.value)
    if(next===input.valueAsNumber && input.classList.contains('chosen'))return
    input.value=next
    chooseHeight(input)
  }
  track.onpointerdown=e=>{
    if(drag || !e.isPrimary || e.button!==0)return
    e.preventDefault()
    track.setPointerCapture(e.pointerId)
    input.focus({preventScroll:true})
    const rect=input.getBoundingClientRect()
    const rate=(max-min)/(rect.width-32)
    const target=min+(e.clientX-rect.left-16)*rate
    const value=input.valueAsNumber
    drag={id:e.pointerId,x:e.clientX,t:e.timeStamp,value,rate}
    setTime(Math.abs(target-value)<=16*rate ? value : target)
  }
  track.onpointermove=e=>{
    if(!drag || drag.id!==e.pointerId)return
    const dx=e.clientX-drag.x
    const speed=Math.abs(dx)/Math.max(1,e.timeStamp-drag.t)
    // Slow drags move one hundredth per two pixels. Fast swipes use the full scale.
    const fraction=Math.min(1,Math.max(0,(speed-.08)/.52))
    setTime(drag.value+dx*(.5+(drag.rate-.5)*fraction*fraction))
    drag.x=e.clientX
    drag.t=e.timeStamp
  }
  track.onlostpointercapture=e=>{if(drag?.id===e.pointerId)drag=null}
}
function mileControl(){
  const {choice,correct,reveal,range:{min,max,tolerance,scale}}=state
  const value=reveal?min+correct:choice==null?(min+max)/2:min+choice
  const time=formatSeconds(value)
  if(reveal){
    const clock=Math.floor(value/6000)+':'+(value%6000/100).toFixed(2).padStart(5,'0')
    return `<div class="measure mile solution">
      <strong class="record">${time} <span>(${clock})</span></strong>
      <p>${state.fact}</p>
      ${state.name?`<div class="chip">${choice==null?'No answer':'Your guess · '+formatSeconds(min+choice)+(state.earned?' ✓ +1':' ✕')}</div>`:''}
    </div>`
  }
  const label=choice==null?'Pick a time':time
  return `<div class="measure mile">
    ${state.name?`<output id="heightValue" for="height">${label}</output>`:''}
    <div class="mile-track">
    <input type="range" id="height" aria-label="Mile time in seconds" aria-valuetext="${time}"
      class="${choice==null?'':'chosen'}" min="${min}" max="${max}" step="1" value="${value}"
      ${state.name?'':'disabled'} oninput="chooseHeight(this)" onclick="if(!this.classList.contains('chosen'))chooseHeight(this)">
    </div>
    <div class="ticks" aria-hidden="true">${[min,(min+max)/2,max].map(t=>`<span>${t/scale}s</span>`).join('')}</div>
    <div class="time-rule">1 point if you’re within ${tolerance/scale} ${tolerance===scale?'second':'seconds'}</div>
  </div>`
}
function newsCards(){
  const {options,correct,choice,name,reveal,fact}=state
  return `<div class="papers">${options.map((story,i)=>{
    const picked=choice===i
    const verdict=correct===i?'right':picked?(reveal?'wrong':'selected'):''
    return `<button class="option paper ${verdict}" aria-pressed="${picked}" onclick="act('pick',{a:${i}})" ${!name||reveal?'disabled':''}>
      <span class="press-photo"><b>${'ABCD'[i]}</b><span>${correct===i?'✓':picked?(reveal?'✕':'●'):''}</span></span><span>${story}</span>${correct===i?'<strong class="stamp">Fake news</strong>':''}
    </button>`
  }).join('')}</div>${reveal?`<p class="news-fact">${fact}</p>`:''}`
}
function rankCards(){
  const {ranking,choice,initial,correct,reveal,name,points}=state
  const play=name&&!reveal
  const order=String(reveal?correct:choice??initial)
  const caption=reveal?(name?'You scored '+points+' / 5':'Correct order'):(play?'Drag to rank · ':'')+'1 point per match'
  return `<div class="rank-caption">${caption}</div><div class="ranks">
    ${ranking.map((_,i)=>`<span class="place" style="grid-row:${i+1}">${i+1}</span>`).join('')}
    ${[...order].map((id,i)=>{
    const athlete=ranking[id-1]
    const mine=choice==null?0:String(choice).indexOf(id)+1
    return `<div class="athlete ${play?'movable':''} ${reveal&&mine===i+1?'match':''}" data-id="${id}">
      <span class="headshot"><img draggable="false" alt="" src="/photos/athlete${id}.jpg"></span>
      <b>${athlete}</b>
      ${play?`<span class="grip" tabindex="0" role="slider" aria-label="${athlete} rank" aria-orientation="vertical" aria-valuemin="1" aria-valuemax="5" aria-valuenow="${i+1}"><svg width="18" height="26" viewBox="0 0 18 26" fill="currentColor" aria-hidden="true"><circle cx="5" cy="5" r="2.5"/><circle cx="13" cy="5" r="2.5"/><circle cx="5" cy="13" r="2.5"/><circle cx="13" cy="13" r="2.5"/><circle cx="5" cy="21" r="2.5"/><circle cx="13" cy="21" r="2.5"/></svg></span>`:reveal&&name?`<small>${mine===i+1?'✓ +1':mine?'You #'+mine:'—'}</small>`:''}
    </div>`
  }).join('')}</div>`
}
function bindRanks(){
  const list=main.querySelector('.ranks')
  const rows=[...list.querySelectorAll('.athlete')]
  let drag
  function paint(){
    rows.forEach((row,i)=>{
      row.style.gridRow=i+1
      row.querySelector('.grip').setAttribute('aria-valuenow',i+1)
    })
  }
  function save(){
    rows.forEach(row=>list.append(row))
    act('pick',{a:Number(rows.map(row=>row.dataset.id).join(''))})
  }
  paint()
  for(const row of rows){
    const grip=row.querySelector('.grip')
    grip.onkeydown=e=>{
      if(drag)return
      const i=rows.indexOf(row)
      const target={ArrowUp:i-1,ArrowDown:i+1,Home:0,End:4,Enter:i,' ':i}[e.key]
      if(target==null)return
      e.preventDefault()
      rows.splice(Math.max(0,target),0,...rows.splice(i,1))
      paint()
      save()
      grip.focus({preventScroll:true})
    }
    row.onpointerdown=e=>{
      if(!e.isPrimary||e.button!==0)return
      row.setPointerCapture(e.pointerId)
      drag={row,y:e.clientY,from:rows.indexOf(row),step:rows[1].offsetTop-rows[0].offsetTop}
      row.classList.add('moving')
    }
    row.onpointermove=e=>{
      if(drag?.row!==row||!e.isPrimary)return
      const dy=e.clientY-drag.y
      const target=Math.max(0,Math.min(4,drag.from+Math.round(dy/drag.step)))
      const i=rows.indexOf(row)
      if(target!==i){
        rows.splice(target,0,...rows.splice(i,1))
        paint()
      }
      row.style.transform='translateY('+(dy-(target-drag.from)*drag.step)+'px) scale(1.035)'
    }
    row.onlostpointercapture=()=>{
      if(drag?.row!==row)return
      row.classList.remove('moving')
      row.style.transform=''
      drag=null
      save()
    }
  }
}
const characters=[
 ['Star','#ffcd37','M40 5 51 26 75 29 58 47 62 71 40 60 17 71 21 46 5 29 29 26Z'],
 ['Ghost','#c0a4ff','M10 70V36a30 30 0 0 1 60 0v34L55 60 40 72 25 60Z'],
 ['Cat','#ff987e','M9 38 10 9 29 22Q40 18 51 22L70 9 71 38Q78 72 40 72T9 38Z'],
 ['Frog','#82e9ac','M9 38Q3 9 22 10Q33 10 35 20H45Q50 4 65 12Q77 18 71 38Q86 71 40 71T9 38Z'],
 ['Flower','#ff89bd','M40 15C59 -5 72 12 63 28C86 29 80 55 64 54C73 75 48 81 40 65C30 82 7 74 16 54C-5 53 -4 29 17 28C6 10 28 -2 40 15Z'],
 ['Bear','#e7ab72','M15 34C-7 23 13 -2 28 18Q40 14 52 18C68 -2 87 24 65 34Q82 72 40 72T15 34Z'],
 ['Snowman','#fff','M9 44a31 29 0 1 0 62 0a31 29 0 1 0 -62 0','<path fill="#65caff" d="M15 27Q40 -15 65 27Z"/><rect x="10" y="21" width="60" height="8" rx="4" fill="#65caff"/>'],
 ['Pudding','#bc7350','M8 42a32 30 0 1 0 64 0a32 30 0 1 0 -64 0','<path fill="white" d="M8 35Q16 11 40 11T72 35L58 28Q49 39 40 28Q28 38 20 28Z"/><circle cx="40" cy="10" r="7" fill="#ff5478"/>'],
 ['Heart','#ff648c','M40 73C-33 26 21 -9 40 20C59 -9 113 26 40 73Z'],
 ['Tree','#67d896','M40 4L16 30H23L7 51H17L4 67H76L63 51H73L57 30H64Z'],
 ['Bunny','#ffbfe3','M19 28C-3 -4 33 -9 35 24H45C47 -9 83 -4 61 28C88 48 69 73 40 73S-8 48 19 28Z'],
 ['Orange','#ff9a38','M9 45a31 29 0 1 0 62 0a31 29 0 1 0 -62 0','<path fill="#62d69c" d="M40 17Q43 0 65 6Q62 21 40 17Z"/>'],
 ['Alien','#b2eb55','M8 43Q8 19 40 19T72 43Q72 71 40 71T8 43Z','<path d="M40 19V8"/><circle cx="40" cy="8" r="6"/><path fill="#fff" d="M25 40Q40 22 55 40Q40 58 25 40Z"/><circle cx="40" cy="40" r="4"/>'],
 ['Crown','#ffcf38','M12 64L4 15L25 28L40 6L55 28L76 15L68 64Z','<path d="M12 60H68"/>'],
 ['Cloud','#8ad9ff','M22 65C-2 65 -2 33 17 33C17 4 57 2 60 30C84 30 82 65 59 65Z'],
 ['Mushroom','#fff4de','M22 28H58L62 58Q62 73 40 73T18 58Z','<path fill="#ff6363" d="M5 32C5 -4 75 -4 75 32Z"/><g fill="white" stroke="none"><circle cx="40" cy="17" r="6"/><circle cx="20" cy="24" r="4"/><circle cx="60" cy="24" r="4"/></g>']
]
function face(i){
 const [,colour,path,extra='']=characters[i]
 return `<svg class="face" aria-hidden="true" viewBox="0 0 80 80" fill="${colour}" stroke="#191627" stroke-width="4" stroke-linejoin="round"><path d="${path}"/>${extra}<g fill="#191627" stroke="none"><ellipse cx="30" cy="40" rx="3" ry="5"/><ellipse cx="50" cy="40" rx="3" ry="5"/></g><path d="M33 49q7 9 14 0" fill="none" stroke-linecap="round"/></svg>`
}
function playerFace(i){
 return face(state.avatars?.[i]??i%characters.length)
}
function picker(initial=Math.floor(Math.random()*characters.length)){
 return `<fieldset class="picker"><legend>Pick your character</legend><div>${characters.map(([label],i)=>`<label><input type="radio" name="avatar" aria-label="${label}" value="${i}" ${i===initial?'checked':''}>${face(i)}</label>`).join('')}</div></fieldset>`
}
const crown='<svg class="crown" aria-hidden="true" viewBox="0 0 48 44" stroke="#191627" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"><path fill="#ffcf38" d="M8 33 3 9l13 10L24 3l8 16L45 9l-5 24Z"/><path d="M10 40h28"/></svg>'
let halfwayTimer
function renderPoll(){
 const {players,host,answered,choice,reveal,leaders,votes,resume}=state
 const heading='<div class="tag">Surprise round · Halfway</div>'
 if(!reveal){
  const cards=players.map((p,i)=>`<button class="candidate" aria-pressed="${choice===i}" onclick="act('pick',{a:${i}})" ${state.name?'':'disabled'}>${crown}${playerFace(i)}<span>${escapeName(p)}</span></button>`).join('')
  panel(`${heading}<h3>Who do you reckon is winning?</h3><div class="candidates">${cards}</div>${host?`<p>${answered} of ${players.length} voted</p><button class="primary" onclick="advance()">Reveal results</button>`:''}`,true)
  return
 }
 const top=Math.max(...votes)
 const favourites=players.filter((_,i)=>votes[i]===top)
 const names=group=>group.map(escapeName).join(' &amp; ')
 const bars=players.map((p,i)=>`<div class="vote-row" style="--share:${100*votes[i]/Math.max(1,answered)}%">${playerFace(i)}<span>${escapeName(p)}</span><b>${votes[i]} ${votes[i]===1?'vote':'votes'}</b></div>`).join('')
 const winners=leaders.map(p=>`<div class="champ"><div>${crown}${playerFace(players.indexOf(p))}</div><h2>${escapeName(p)}</h2></div>`).join('')
 const confetti=Array.from({length:32},(_,i)=>`<i style="left:${i*37%100}%;animation-delay:${i%9*.07}s"></i>`).join('')
 const same=favourites.length===leaders.length&&leaders.every(p=>favourites.includes(p))
 const title=leaders.length===players.length?'Everyone’s tied!':leaders.length>1?'Tied for the lead':!answered?'In the lead…':same?'You called it!':'But actually…'
 panel(`${heading}<section id="expect"><h3>You thought it was…</h3><strong class="favourite">${names(favourites)}</strong></section>
 <section id="actual" hidden aria-live="polite"><div class="pieces" aria-hidden="true">${confetti}</div><h3>${title}</h3><div class="champs">${winners}</div>
 ${host?`<button class="primary" onclick="advance()">Continue to question ${resume}</button>`:''}</section>
 ${answered?`<div class="vote-bars">${bars}</div>`:''}`,true)
 function show(){
   document.querySelector('#expect').hidden=true
   document.querySelector('#actual').hidden=false
 }
 if(!answered)show()
 else halfwayTimer=setTimeout(show,3000)
}
function partyList(){
  const {players,name}=state
  return `<div class="party-title">In the room <b>${players.length}</b></div>
    <div class="party-names">${players.map((p,i)=>`<span class="${p===name?'me':''}">${playerFace(i)}${escapeName(p)}</span>`).join('')}</div>`
}
function playerLobby(){
  const {players,name,code,avatars}=state
  const me=players.indexOf(name)
  main.innerHTML=`<section class="player-lobby">
    <button id="changeLook" aria-haspopup="dialog" aria-label="Change character">
      <span id="myCharacter">${playerFace(me)}</span>
      <span class="edit-look">Change character</span>
    </button>
    <h2>You’re in!</h2><div class="name-sticker">${escapeName(name)}</div>
    <p class="standby">Waiting for the host to start<span aria-hidden="true"><i></i><i></i><i></i></span></p>
    <div class="party-ticket">
      <div id="party" aria-live="polite">${partyList()}</div>
      <footer><span>Room code <strong>${code}</strong></span><a href="/">Home</a></footer>
    </div>
    <dialog id="looks" aria-label="Change character">${picker(avatars[me])}<form method="dialog"><button class="small">Close</button></form></dialog>
  </section>`
  const looks=document.querySelector('#looks')
  const change=document.querySelector('#changeLook')
  change.prepend(document.querySelector('#home').content.querySelector('.doodles').cloneNode(true))
  change.onclick=()=>{
    looks.querySelectorAll('input')[state.avatars[me]].checked=true
    looks.showModal()
  }
  looks.onchange=e=>{
    looks.close()
    act('avatar',{avatar:e.target.value})
  }
}
function hostRoster(players){
  const names=players.map((p,i)=>'<span>'+playerFace(i)+escapeName(p)+'</span>').join('')
  return `<div class="roster-title">
    <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="7" r="4"/><path d="M2 21v-2q0-5 7-5t7 5v2M16 4q6 3 0 7M18 14q5 1 4 7"/></svg>
    Players <b>${players.length}</b></div>
    ${names?`<div class="names">${names}</div>`:'<div class="waiting">Waiting for players to join…</div>'}`
}
function hostLobby(code,players){
  const qr=qrcode(0,'M')
  qr.addData(location.href)
  qr.make()
  main.innerHTML=`<section class="panel host-lobby">
    <header>
      <h2><svg viewBox="0 0 48 44" aria-hidden="true"><path fill="var(--yellow)" d="M8 33 3 9l13 10L24 3l8 16L45 9l-5 24Z"/><path d="M10 40h28"/></svg>Host lobby</h2>
      <a href="/"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7"/></svg>Home</a>
    </header>
    <div class="invite">
      <button class="qr" aria-label="Enlarge QR code" title="Enlarge QR code" onclick="document.querySelector('#scan').showModal()">${qr.createSvgTag(4,16)}</button>
      <dialog id="scan" aria-label="Scan to join the quiz">
        <h2>Scan to join</h2>
        <div class="qr">${qr.createSvgTag(8,32)}</div>
        <strong>Room code ${code}</strong>
        <form method="dialog"><button class="small">Close</button></form>
      </dialog>
      <div class="join-details">
        <div class="tag">Room code</div>
        <strong>${code}</strong>
        <button class="gold" onclick="copyLink()"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 15 6-6M7 11l-2 2a5 5 0 0 0 7 7l3-3M17 13l2-2a5 5 0 0 0-7-7L9 7"/></svg>Copy link</button>
      </div>
    </div>
    <div id="roster" aria-live="polite">${hostRoster(players)}</div>
    <form id="startGame">
      <label class="play-along">Play along as host<input type="checkbox" role="switch" id="playAlong"></label>
      <p id="hostHint" hidden>Playing together on one device? Just enter your name below.</p>
      <input id="hostName" aria-describedby="hostHint" aria-label="Your nickname" placeholder="Your nickname" maxlength="22" autocomplete="nickname" hidden disabled required>
      ${picker()}<button class="primary" type="submit">Start quiz <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h17m-7-7 7 7-7 7"/></svg></button>
    </form>
  </section>`
  const box=document.querySelector('#playAlong')
  const nickname=document.querySelector('#hostName')
  box.onchange=()=>{updateStart();if(box.checked)nickname.focus()}
  document.querySelector('#startGame').onsubmit=e=>{
    e.preventDefault()
    act('next',box.checked?{hostName:nickname.value.trim(),avatar:e.target.elements.avatar.value}:{})
  }
  updateStart()
}
function updateStart(){
  const playing=document.querySelector('#playAlong').checked
  const nickname=document.querySelector('#hostName')
  document.querySelector('#hostHint').hidden=!playing
  nickname.hidden=nickname.disabled=!playing
  document.querySelector('#startGame button').disabled=!playing && !state.players.length
}
// Keep the video mounted when votes or the host's answer count change.
let finishURL
async function playRoundClip(reveal,photo){
  const video=document.querySelector('#race')
  const play=document.querySelector('#racePlay')
  const kane=photo==='kane'
  video.muted=!(kane && reveal)
  video.loop=kane && !reveal
  const fallback=()=>{
    play.hidden=false
    play.textContent=kane && reveal?'Play with sound':'Play clip'
  }
  video.onended=()=>{
    play.hidden=false
    play.textContent='Replay'
  }
  video.onerror=fallback
  video.onplaying=()=>{play.hidden=true}
  async function start(){
    play.hidden=true
    try{
      if(!video.src || video.error){
        if(reveal){
          const res=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},
            body:JSON.stringify({action:'finishClip',id,code:state.code}),signal:AbortSignal.timeout(15000)})
          if(!res.ok)throw Error()
          const blob=await res.blob()
          if(!video.isConnected)return
          if(finishURL)URL.revokeObjectURL(finishURL)
          finishURL=URL.createObjectURL(blob)
          video.src=finishURL
        }else video.src=kane?'/kane.mp4':'/race.mp4'
      }
      if(video.ended)video.currentTime=0
      await video.play()
    }catch{fallback()}
  }
  play.onclick=start
  // Offer a manual retry if playback stalls.
  const timeout=setTimeout(()=>{if(video.isConnected && video.paused && !video.ended)fallback()},25000)
  video.addEventListener('ended',()=>clearTimeout(timeout),{once:true})
  await start()
}
let introTimer
function render(){
clearTimeout(halfwayTimer)
clearTimeout(introTimer)
const clipKey=state.code+'-'+state.step
const mounted=main.querySelector('#race')
if(mounted && mounted.dataset.clip!==clipKey)mounted.pause()
if(finishURL && mounted?.dataset.clip!==clipKey){
  URL.revokeObjectURL(finishURL)
  finishURL=null
}
document.body.classList.toggle('playing',state.step>=0)
const {step,host,players,code,name,scores,category,title,choice,correct,options,answered}=state
if(step===-1){
if(host)return hostLobby(code,players)
return playerLobby()
}
const remaining=state.opensAt-(performance.now()+offset)
if(remaining>0){
  if(state.countdown){
    const beat=Math.min(4,Math.floor(remaining/1000))
    const label=['Go!','1','2','3','Ready?'][beat]
    main.innerHTML=`<div class="countdown beat-${beat}" role="status"><div>${label}</div></div>`
    introTimer=setTimeout(render,Math.ceil(remaining-beat*1000)+1)
    return
  }
  const cue=state.musicStart
  introTimer=setTimeout(()=>{if(state?.musicStart===cue)render()},Math.ceil(remaining))
  panel(`<div class="tag">Music · Question ${state.number} of ${state.total}</div>
    <div class="music-note" aria-hidden="true">♫</div><h3>Listen closely…</h3>`,true)
  return
}
if(state.poll)return renderPoll()
if(scores){
panel(`<div class="tag">Final scores · out of ${state.maxScore??state.total}</div><h2>Leaderboard</h2><p>${scores.filter(p=>p.score===scores[0].score).map(p=>escapeName(p.name)).join(' & ')} ${scores[1]?.score===scores[0].score?'tie for first!':'wins!'}</p>${scores.map(p=>`<div class="row"><span>${playerFace(players.indexOf(p.name))}${scores.findIndex(x=>x.score===p.score)+1}. ${escapeName(p.name)}${name===p.name?' (you)':''}</span><b>${p.score} / ${state.maxScore??state.total}</b></div>`).join('')}<button class="gold" onclick="location.href='/'">Back to home</button>`)
return
}
const {reveal,number,total,photo,alt}=state
const [prompt,...lines]=title.split('\n')
const verse=lines.join('<br>').replace('_____',reveal?('<strong>'+options[correct]+'</strong>'):'<span class="blank" aria-label="blank">_____</span>')
const existingVideo=main.querySelector('video[data-round="'+photo+'"]')
const nextLabel=reveal
  ? (number===total?'Show final scores':'Reveal answer '+(number+1))
  : (number===total?'Reveal answer 1':'Next question')
const controls=`${category==='Fake News'?newsCards():state.ranking?rankCards():state.tapMap?countryMap():state.range?.scale?mileControl():state.range?heightControl():options.map((v,i)=>`<button aria-pressed="${choice===i}" class="option ${correct===i?'right':choice===i?(reveal?'wrong':'selected'):''}" onclick="act('pick',{a:${i}})" ${!state.name||reveal?'disabled':''}><b>${'ABCD'[i]}</b>${v} ${correct===i?'✓':choice===i?(reveal?'✕':'•'):''}</button>`).join('')}
${host?`<p id="answered">${answered} of ${players.length} answered</p><button class="primary" onclick="advance()">${nextLabel}</button>`:''}
${host?'<div class="room-note" style="margin-top:23px">Host · Room '+code+'</div>':''}`
const heading=`<div class="tag">${category} · ${reveal?'Answer':'Question'} ${number} of ${total}</div><h3>${prompt}</h3>`
if(state.ranking){
  panel(heading+controls,true)
  if(name&&!reveal)bindRanks()
  return
}
if(state.tapMap){
  panel(heading+controls,true)
  bindCountryMap()
  return
}
if(photo==='robot'||photo==='kane'){
  const race=main.querySelector('#raceAnswers')
  if(race && mounted?.dataset.clip===clipKey){
    race.innerHTML=controls
    return
  }
  panel(`${heading}<div class="race-scene ${photo}">
    <video id="race" data-clip="${clipKey}" ${photo==="kane" && reveal?"":"muted"} playsinline webkit-playsinline poster="/photos/${photo}.jpg" aria-label="${reveal&&photo==="robot"?'Race finish':alt}"></video>
    <button type="button" id="racePlay" hidden>Play clip</button>
  </div><div id="raceAnswers">${controls}</div>`,true)
  playRoundClip(reveal,photo)
  return
}
panel(`${heading}${photo==='poetry'?`<blockquote class="verse">${verse}</blockquote>
<div class="poetry-scene"><div id="clip"></div><img class="boat" alt="The Owl and the Pussycat in a pea-green boat" src="data:image/png;base64,BOATIMAGE"></div>`:photo==="joe"?'<div class="pudding-scene"><div id="clip"></div><img class="puddings" alt="" src="data:image/png;base64,PUDDINGIMAGE"></div>':photo?`<img class="clue" src="/photos/${photo}.jpg" alt="${alt}">`:""}
${controls}`,true)
if(state.range?.scale && state.name && !reveal)bindMileSlider()
if(photo==='joe'||photo==='poetry'){
  const video=existingVideo||document.createElement('video')
  if(!existingVideo){
    video.dataset.round=photo
    video.className=photo==='poetry'?'reader':'clue'
    video.defaultMuted=video.muted=video.loop=video.autoplay=video.playsInline=true
    for(const attr of ['muted','loop','autoplay','playsinline','webkit-playsinline'])video.setAttribute(attr,'')
    video.poster=photo==='poetry'?'/photos/poetry.jpg?v=owl':'/photos/joe.jpg'
    video.setAttribute('aria-label',alt)
    video.src=photo==='poetry'?'/owl.mp4':'/joe.mp4'
    video.onerror=()=>{const img=new Image();img.src=video.poster;img.className=video.className;img.alt=alt;video.replaceWith(img)}
  }
  document.querySelector('#clip').replaceWith(video)
  video.play()?.catch(()=>{})
}
}
const room=new URLSearchParams(location.search).get('room')
if(/^\d{6}$/.test(room)){joinForm(room);act('read',{code:room})}
else main.append(document.querySelector('#home').content.cloneNode(true))
async function poll(){if(state&&!state.scores&&!document.hidden)await act('read',{code:state.code});setTimeout(poll,state?.musicStart?450:1400)}
poll()

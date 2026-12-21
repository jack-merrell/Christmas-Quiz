// Equal scores share a place, e.g. 1, 1, 3. Use the same ranks on the card.
function standings({scores,players,avatars}){
  let place=0
  return scores.map(({name,score},i)=>{
    if(i===0 || score!==scores[i-1].score)place=i+1
    const index=players.indexOf(name)
    return {name,score,place,icon:avatars?.[index]??index%characters.length}
  })
}

function showFinale(){
  const rows=standings(state)
  const max=state.maxScore??state.total
  const places=[3,2,1].filter(rank=>rows.some(p=>p.place===rank))
  const names=['','First place','Second place','Third place']
  const winners=rows.filter(p=>p.place===1)
  const title=winners.length>1?'Joint winners!':rows.length===1?'Quiz complete!':'Champion!'
  const slot=rank=>`<div class="slot place-${rank}">
    <div class="medallists"><span class="mystery">?</span></div>
    <div class="plinth">${rank}</div>
  </div>`
  main.innerHTML=`<section class="finale">
    <div class="tag">Final scores · out of ${max}</div>
    <h2 aria-live="polite">The podium</h2>
    <div class="podium">${[2,1,3].filter(rank=>places.includes(rank)).map(slot).join('')}</div>
    <div class="final-list" hidden>
      <button class="primary share-card"><svg width="23" height="23" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true"><path d="M12 15V2m-5 5 5-5 5 5M5 10H3v11h18V10h-2"/></svg>Share leaderboard</button>
      <div class="party-ticket"><h3>Leaderboard</h3>
      <ol>${rows.map(p=>`<li class="${p.name===state.name?'mine':''}"><b>${p.place}</b>${face(p.icon)}<span>${escapeName(p.name)}${p.name===state.name?' (you)':''}</span><strong>${p.score} / ${max}</strong></li>`).join('')}</ol></div>
      <a href="/">Back to home</a>
    </div>
  </section>`
  const stage=main.querySelector('.finale')
  stage.querySelector('.share-card').onclick=()=>previewLeaderboard(rows,max)
  const interval=2450
  function revealPlaces(){
    if(!stage.isConnected)return
    const elapsed=performance.now()+offset-state.podiumAt
    const index=state.podiumAt?Math.floor(elapsed/interval):places.length
    for(const rank of places.slice(0,Math.max(0,index+1))){
      const box=stage.querySelector('.place-'+rank)
      if(box.classList.contains('shown'))continue
      const group=rows.filter(p=>p.place===rank)
      box.querySelector('.medallists').innerHTML=`
        <div class="team">${rank===1?crown:''}${group.map(p=>`<div>${face(p.icon)}<span>${escapeName(p.name)}</span></div>`).join('')}</div>
        <b>${group[0].score} ${group[0].score===1?'pt':'pts'}</b>`
      box.classList.add('shown')
      if(group.length>1)box.classList.add('joint')
      stage.querySelector('h2').textContent=rank===1?title:names[rank]
      if(rank===1 && index<places.length){
        const burst=document.createElement('div')
        burst.className='pieces'
        burst.setAttribute('aria-hidden','true')
        burst.innerHTML=Array.from({length:60},(_,i)=>`<i style="left:${i*61.803%100}%;animation-delay:${(i*i%31)*.043}s"></i>`).join('')
        stage.append(burst)
      }
    }
    if(index>=places.length){
      const top=stage.getBoundingClientRect().top
      stage.querySelector('.final-list').hidden=false
      const delta=top-stage.getBoundingClientRect().top
      if(delta && matchMedia('(prefers-reduced-motion:no-preference)').matches){
        stage.animate([{transform:`translateY(${delta}px)`},{transform:'none'}],{duration:480,easing:'ease-out'})
      }
      return
    }
    setTimeout(revealPlaces,Math.ceil((index+1)*interval-elapsed)+1)
  }
  revealPlaces()
}

// Render locally so player names and scores never need to go to an image service.
async function leaderboardPng(rows,max,page,pages){
  const canvas=document.createElement('canvas')
  canvas.width=1080
  canvas.height=1920
  const g=canvas.getContext('2d')
  const ink='#191627',purple='#8856ff',yellow='#ffcf38',cream='#fff9e9'
  const paint=['white',yellow,'#c1b0ff','#ff987e']
  const home=document.querySelector('#home').content
  function image(src){
    return new Promise((resolve,reject)=>{
      const img=new Image()
      img.onload=()=>resolve(img)
      img.onerror=reject
      img.src=src
    })
  }
  function svg(source){
    return image('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(source.replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" ')))
  }
  const [jack,decor,tiara,icons]=await Promise.all([
    image(home.querySelector('.topper img').src),
    svg(home.querySelector('.doodles').outerHTML),svg(crown),
    Promise.all(rows.map(p=>svg(face(p.icon)))),
    document.fonts.load('72px Anton'),document.fonts.load('900 48px DM')
  ])
  g.lineJoin='round'
  function box(x,y,w,h,r,fill,stroke=0){
    g.beginPath()
    g.roundRect(x,y,w,h,r)
    g.fillStyle=fill
    g.fill()
    if(stroke){g.strokeStyle=ink;g.lineWidth=stroke;g.stroke()}
  }
  function text(str,x,y,font,width,color=ink,align='center',outline=0){
    g.font=font
    g.textAlign=align
    g.textBaseline='middle'
    if(outline){g.lineWidth=outline;g.strokeStyle=ink;g.strokeText(str,x,y,width)}
    g.fillStyle=color
    g.fillText(str,x,y,width)
  }
  g.fillStyle=cream
  g.fillRect(0,0,1080,1920)
  // Leave space for social apps' controls at the top and bottom of the story.
  const count=rows.length
  const height=Math.min(204,800/count)
  const spare=800-count*height
  const top=754+spare*.64
  const scale=1+spare/1600
  g.save()
  g.translate(540,top-105)
  g.scale(scale,scale)
  g.translate(-540,-630)
  const decorWidth=Math.min(880,1030/scale)
  g.drawImage(decor,540-decorWidth/2,75,decorWidth,565)
  g.save()
  g.translate(540,54)
  g.rotate(-.055)
  g.drawImage(jack,-281,0,562,562*jack.height/jack.width)
  text('END OF YEAR',0,354,'126px Anton',550)
  text('2026 QUIZ',4,493,'144px Anton',535,ink,'center',8)
  text('2026 QUIZ',0,486,'144px Anton',535,purple,'center',5)
  g.translate(-135,248)
  g.rotate(-.09)
  box(-107,-34,214,74,35,ink)
  box(-107,-36,214,68,35,yellow,5)
  text('JACK’S',0,0,'1000 48px DM',172)
  g.restore()
  g.restore()
  box(75,top+13,952,count*height+151,48,ink)
  box(65,top,952,count*height+151,48,'white',7)
  g.save()
  g.translate(540,top)
  g.rotate(-.028)
  box(-266,-46,532,108,48,ink)
  box(-266,-52,532,102,48,'#6941df',6)
  text('FINAL SCORES',0,5,'66px Anton',445,'white')
  g.restore()
  rows.forEach(({place,score,name},i)=>{
    const y=top+91+(i+.5)*height
    const size=Math.min(118,height*.8)
    if(i)box(112,y-height/2-1,856,3,0,'#e5dfef')
    if(place===1)box(91,y-height/2+5,900,height-10,25,'#fff3be')
    const badge=Math.min(77,height*.67)
    box(158-badge/2,y-badge/2,badge,badge,22,paint[place]||cream,4)
    text(String(place),158,y+4,'46px Anton',badge*.79)
    g.drawImage(icons[i],282-size/2,y-size/2,size,size)
    text(name,366,y+2,'900 48px DM',421,ink,'left')
    text(String(score),926,y+5,'64px Anton',88,ink,'right')
    if(place===1){
      g.save()
      g.translate(283-size*.31,y-size*.39)
      g.rotate(-.28)
      g.drawImage(tiara,-size*.22,-size*.21,size*.44,size*.40)
      g.restore()
    }
  })
  text('Out of '+max+' points'+(pages>1?'   •   '+(page+1)+' / '+pages:''),540,top+count*height+222,'800 39px DM',900)
  const domain='merrellchristmasquiz.online'
  const baseline=top+count*height+272
  text(domain,540,baseline,'600 31px DM',900,'#5731c6')
  const width=g.measureText(domain).width
  box(540-width/2,baseline+18,width,2,1,'#5731c6')
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('PNG export failed')),'image/png'))
}

function previewLeaderboard(rows,max){
  const pages=Math.ceil(rows.length/9),size=Math.ceil(rows.length/pages)
  const dialog=document.createElement('dialog')
  dialog.className='card-preview'
  dialog.setAttribute('aria-label','Share leaderboard')
  dialog.innerHTML=`<header>Leaderboard card<form method="dialog"><button class="small">Close</button></form></header>
    <div role="status">Creating image…</div><div class="card-result" hidden>
    <img alt="Jack’s End of Year 2026 Quiz leaderboard">
    <button class="primary" hidden>Share image</button>
    <a download>Download image</a></div>
    ${pages>1?'<nav><button class="small">Previous</button><span></span><button class="small">Next</button></nav>':''}`
  document.body.append(dialog)
  const status=dialog.querySelector('[role=status]')
  const result=dialog.querySelector('.card-result')
  const share=result.querySelector('button')
  const download=result.querySelector('a')
  const [prev,next]=dialog.querySelectorAll('nav button')
  let url
  dialog.onclose=()=>{if(url)URL.revokeObjectURL(url);dialog.remove()}
  dialog.showModal()
  async function draw(page){
    result.hidden=true
    status.textContent='Creating image…'
    if(prev){
      prev.disabled=next.disabled=true
      dialog.querySelector('nav span').textContent=(page+1)+' / '+pages
    }
    try{
      const blob=await leaderboardPng(rows.slice(page*size,page*size+size),max,page,pages)
      if(!dialog.open)return
      if(url)URL.revokeObjectURL(url)
      url=URL.createObjectURL(blob)
      result.querySelector('img').src=download.href=url
      download.download='jacks-quiz-2026'+(pages>1?'-'+(page+1):'')+'.png'
      status.textContent=''
      result.hidden=false
      if(navigator.share && navigator.canShare && window.File){
        const files=[new File([blob],download.download,{type:'image/png'})]
        share.hidden=!navigator.canShare({files})
        share.onclick=async()=>{
          try{await navigator.share({files})}
          catch(error){if(error.name!=='AbortError')status.textContent='Download the image to share it instead.'}
        }
      }
    }catch{
      status.textContent='Couldn’t create the image. Close and try again.'
    }
    if(prev){
      prev.disabled=page===0
      next.disabled=page===pages-1
      prev.onclick=()=>draw(page-1)
      next.onclick=()=>draw(page+1)
    }
  }
  draw(0)
}

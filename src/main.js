import { language, setLanguage, t } from './language.js'
import './style.css'
import { Battle, step, onMap } from './battle.js'
import { towers, units, maps, heroKinds } from './campaign.js'
import { View } from './view.js'
import { GameAudio } from './audio.js'
import { draw } from './effects.js'
import { $, mount, stats, mapTitle, markers, dialog, skillTimers } from './interface.js'

let preferred = navigator.language.startsWith('ru') ? 'ru' : 'en'
try { preferred = localStorage.getItem('bou:language') || preferred } catch {}
setLanguage(preferred)

const audio=new GameAudio()
const view=new View()
const canvas=view.canvas

function loadNumber(key) {
  try {return Number(localStorage.getItem('bou:'+key))||0}
  catch {return 0}
}
function save(key,n) {
  try {localStorage.setItem('bou:'+key,String(n))}
  catch {notify(t('Браузер заблокировал сохранение прогресса', 'Your browser blocked progress saving'),true)}
}
let done=Math.min(maps.length,Math.max(0,Math.floor(loadNumber('done'))))
let heroChoice=heroKinds[loadNumber('hero')]
const ui={muted:!!loadNumber('muted'),speed:1,modal:null}
const keys=new Set()
let battle, drag, toastTimer, lastFrame=performance.now(), elapsed=0, nextAudio=0
let pointer=null, dirty=true, statsDirty=false

function notify(text,bad=false) {
  clearTimeout(toastTimer)
  const el=$('toast')
  el.textContent=text
  el.classList.toggle('danger',bad)
  el.hidden=false
  toastTimer=setTimeout(()=>{el.hidden=true},2600)
}

function refresh() {
  dirty=true
  statsDirty=false
  stats(battle,ui)
}

function modal(name) {
  if(!name && battle.ended) name='end'
  cancelAim()
  ui.modal=name
  ui.inspect=null
  setHover(null)
  drag=null
  keys.clear()
  $('toast').hidden=true
  audio.setPaused(!!name||battle.paused)
  dialog(battle,ui,done)
  refresh()
}

function clear() {
  cancelAim()
  setHover(null)
  ui.selected=ui.inspect=ui.kind=null
  ui.showUpgrade=false
}

function load(index) {
  clear()
  ui.speed=1
  ui.unlocked=null
  battle=new Battle(index,onBattle)
  battle.selectHero(heroChoice,done)
  view.load(battle)
  mapTitle(battle)
  modal(null)
  audio.setBattle(0,0)
  nextAudio=elapsed=0
  lastFrame=performance.now()
}

function onBattle(event,data) {
  view.event(event,data)
  if(event==='fire') audio.play(data.tower.kind,data.pad.x/21)
  else if(event==='impact') audio.play(data.splash?'blast':'impact',data.target.x/21)
  else if(event==='assist') audio.play('impact',data.target.x/21)
  else if(event==='skill') audio.play(data,battle.hero.x/21)
  else if(!['spawn','kill'].includes(event)) audio.play(event)
  if(event==='leak') {
    notify(t('Прорыв! ', 'Breach! ')+battle.map.gates[data.path]+' · '+units[data.kind].name+'  −'+units[data.kind].damage+t(' к прочности', ' village HP'),true)
  }
  if(event==='clear') {
    clear()
    notify(t('Волна ', 'Wave ')+battle.wave+t(' отбита!  +', ' cleared!  +')+battle.map.bonus+t(' монет', ' coins'))
  }
  if(event==='win' || event==='lose'){
    if(event==='win' && battle.index>=done){
      done=battle.index+1
      ui.unlocked=heroKinds[done]
      save('done',done)
    }
    audio.setBattle(0,0)
    clear()
    modal('end')
  }
  // Several enemies can fall in one tick. Update the HUD once after the simulation.
  if(event==='leak' || event==='kill') statsDirty=true
  if(event==='clear' || event==='wave') refresh()
}

function pause() {
  if(battle.ended) return
  cancelAim()
  battle.paused=!battle.paused
  audio.setPaused(battle.paused)
  audio.play('click')
  refresh()
}

function start() {
  if(battle.paused || battle.state==='active') {pause();return}
  clear()
  $('toast').hidden=true
  battle.start()
}

function deny(message){
  audio.play('deny')
  notify(message,true)
}

function build(pad,kind) {
  if(!battle.build(pad.id,kind)) {
    deny(battle.paused?t('Снимите паузу для строительства', 'Resume to build'):t('Недостаточно монет', 'Not enough coins'))
    return
  }
  clear()
  refresh()
}

function choose(kind) {
  cancelAim()
  if(ui.selected && !ui.selected.tower) {
    build(ui.selected,kind)
    return
  }
  ui.selected=null
  ui.kind=ui.kind===kind ? null : kind
  audio.play('click')
  refresh()
}

function pick(x,y) {
  if(ui.aiming) {
    if(!battle.useSkill(1,view.mapPoint(x,y))) {
      deny(t('Выберите точку ближе к дороге', 'Choose a spot closer to the road'))
      return
    }
    cancelAim()
    refresh()
    return
  }
  const pad=view.pick(x,y)
  if(!pad) {
    if(ui.kind) deny(t('Строить можно на круглой площадке с плюсом', 'Choose a round build site marked with a plus'))
    else {
      if(!ui.selected && battle.moveHero(view.mapPoint(x,y))) audio.play('click')
      clear()
      refresh()
    }
    return
  }
  if(ui.kind && !pad.tower) {
    build(pad,ui.kind)
    return
  }
  ui.selected=ui.selected===pad ? null : pad
  ui.kind=null
  ui.inspect=null
  audio.play('click')
  refresh()
}

function upgrade() {
  if(!ui.selected?.tower || ui.selected.tower.level) return
  if(!battle.upgrade(ui.selected.id)) deny(battle.paused?t('Снимите паузу для улучшения', 'Resume to upgrade'):t('Недостаточно монет', 'Not enough coins'))
  ui.showUpgrade=false
  refresh()
}

function clickAction(id) {
  switch(id) {
    case 'heroes': modal('heroes');return
    case 'skill':
      if(battle.useSkill(0)) refresh()
      return
    case 'aim':
      if(battle.state!=='active' || battle.paused || battle.hero.cooldowns[1]) return
      if(ui.aiming) cancelAim()
      else {clear();ui.aiming=true;updatePointer()}
      break
    case 'language':
      setLanguage(language === 'ru' ? 'en' : 'ru')
      mountHud()
      mapTitle(battle)
      save('language',language)
      break
    case 'help': modal('help');break
    case 'chapter': modal('campaign');break
    case 'scouts': modal('intel');break
    case 'pause': pause();break
    case 'start': start();break
    case 'speed': ui.speed=ui.speed===1?2:1;break
    case 'sound':
      ui.muted=!ui.muted
      audio.setMuted(ui.muted)
      save('muted',Number(ui.muted))
      break
    case 'in': view.zoomBy(1.25);break
    case 'out': view.zoomBy(.8);break
    case 'fit': view.reset();break
    case 'archer': case 'rifle': case 'cannon': choose(id);return
    case 'upgrade': upgrade();return
    case 'sell': if(battle.sell(ui.selected.id)) clear();break
    case 'cancel': clear();break
  }
  audio.play('click')
  refresh()
}

function clickDialog(btn) {
  audio.play('click')
  if(btn.dataset.hero) {
    if(battle.selectHero(btn.dataset.hero,done)) {
      heroChoice=battle.hero.kind
      save('hero',heroKinds.indexOf(heroChoice))
      modal(null)
    }
    return
  }
  if(btn.dataset.map!==undefined){
    const target=Number(btn.dataset.map)
    if(target>done) return
    if(battle.ended || (!battle.wave && battle.state==='ready' && !battle.pads.some(p=>p.tower))) load(target)
    else {ui.next=target;modal('confirm')}
    return
  }
  switch(btn.dataset.act){
    case 'next':load(battle.index+1);break
    case 'retry':load(battle.index);break
    case 'campaign':modal('campaign');break
    case 'switch':load(ui.next);break
    default:modal(null)
  }
}

function setHover(hover){
  if(hover===ui.hover) return
  ui.hover=hover
  dirty=true
  canvas.classList.toggle('hot',!!hover)
}

function cancelAim(){
  ui.aiming=false
  ui.target=null
  if(drag?.skill) drag=null
  canvas.classList.remove('aiming')
}

function updatePointer(){
  canvas.classList.toggle('aiming',!!ui.aiming)
  if(ui.aiming) {
    const target=pointer && view.mapPoint(...pointer)
    ui.target=onMap(target) ? target : null
    dirty=true
  }
  setHover(pointer&&!drag&&!ui.aiming ? view.pick(...pointer):null)
}

function controls() {
  const unlock=()=>audio.unlock()
  window.addEventListener('pointerdown',unlock,true)
  window.addEventListener('keydown',unlock,true)
  window.addEventListener('resize',()=>{view.resize();dirty=true})
  $('hud').addEventListener('click',e=>{
    const btn=e.target.closest('button')
    if(!btn) {
      if(e.target===$('veil')) modal(null)
      return
    }
    if(btn.disabled) return
    if(btn.id==='aim' && e.detail) return // Pointer release handles taps and drags.
    btn.blur()
    if(ui.modal) clickDialog(btn)
    else clickAction(btn.id)
  })
  window.addEventListener('contextmenu',e=>{
    e.preventDefault()
    if(!ui.modal){clear();refresh()}
  })
  canvas.addEventListener('pointerdown',e=>{
    if(ui.modal || e.button===2) return
    drag={x:e.clientX,y:e.clientY,moved:false}
    canvas.setPointerCapture(e.pointerId)
  })
  canvas.addEventListener('pointermove',e=>{
    pointer=[e.clientX,e.clientY]
    if(drag){
      const x=e.clientX-drag.x, y=e.clientY-drag.y
      if(drag.moved||Math.hypot(x,y)>4){
        view.pan(x,y)
        dirty=true
        drag={x:e.clientX,y:e.clientY,moved:true}
        canvas.classList.add('dragging')
      }
    }
    updatePointer()
  })
  canvas.onpointerleave=()=>{pointer=null;updatePointer()}
  canvas.onpointerup=e=>{
    if(drag && !drag.moved && e.button===0) pick(e.clientX,e.clientY)
    drag=null
    canvas.classList.remove('dragging')
    updatePointer()
    dirty=true
  }
  canvas.onpointercancel=()=>{drag=null;canvas.classList.remove('dragging')}
  canvas.addEventListener('wheel',e=>{
    if(ui.modal) return
    e.preventDefault()
    const delta=e.deltaMode?e.deltaY*22:e.deltaY
    view.zoomBy(Math.exp(-Math.max(-160,Math.min(160,delta))*.0018),e.clientX,e.clientY)
    updatePointer()
    dirty=true
  },{passive:false})

  window.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey) return
    const code=e.code
    if(ui.modal) {
      if(code==='Escape') modal(null)
      return
    }
    if(code.startsWith('Arrow') || ['KeyW','KeyS','KeyA','KeyD'].includes(code)) {
      keys.add(code)
      e.preventDefault()
      return
    }
    const key={Space:'start',KeyQ:'skill',KeyE:'aim',KeyP:'pause',KeyF:'speed',KeyM:'sound',KeyH:'help',KeyI:'scouts',Digit1:'archer',Digit2:'rifle',Digit3:'cannon',KeyR:'fit',Escape:'cancel',KeyU:'upgrade',Equal:'in',Minus:'out'}[code]
    if(key) {
      e.preventDefault()
      if(!e.repeat) clickAction(key)
    }
  })
  window.addEventListener('keyup',e=>keys.delete(e.code))
  window.addEventListener('blur',()=>{keys.clear();drag=null;cancelAim();refresh()})
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden && battle.state==='active' && !battle.paused && !ui.modal) pause()
    lastFrame=performance.now()
    audio.setMuted(document.hidden||ui.muted)
  })
}

function frame(now) {
  const delta=Math.min(.5,(now-lastFrame)/1000)
  lastFrame=now
  if(keys.size && !ui.modal){
    const down=(a,b)=>Number(keys.has(a)||keys.has(b))
    const dx=down('KeyA','ArrowLeft')-down('KeyD','ArrowRight')
    const dy=down('KeyW','ArrowUp')-down('KeyS','ArrowDown')
    const rate=Math.max(0,Math.min(.05,delta))*view.h*.8
    view.pan(dx*rate,dy*rate)
    updatePointer()
    dirty=true
  }
  if(!battle.paused && !battle.ended && !ui.modal) {
    elapsed+=Math.max(0,delta)*(battle.state==='active'?ui.speed:1)
    while(elapsed>=step) { battle.tick();elapsed-=step }
    if(battle.time>=nextAudio){
      const n=battle.enemies.filter(e=>units[e.kind].horse).length
      audio.setBattle(battle.enemies.length-n,n)
      nextAudio=battle.time+.25
    }
    // At 1× a 120 Hz display sees the same simulation step twice. Only the
    // ambient animations can skip a step. Input and camera changes draw immediately.
    const ambient=battle.state==='ready' && !view.models.size && !view.fx.length
    if(battle.time!==view.lastTime && (!ambient || battle.time-view.lastTime>step*1.5)) dirty=true
  }
  if(statsDirty) refresh()
  if(dirty) {
    if(battle.state==='active') skillTimers(battle)
    draw(view,ui)
    if(view.markersDirty) {
      markers(view)
      view.markersDirty=false
    }
    dirty=false
  }
  requestAnimationFrame(frame)
}

ui.portraits=view.portraits(Object.keys(towers))
function mountHud() {
  mount(ui.portraits)
  view.markersDirty=true
  for(const key of Object.keys(towers)){
    $(key).onpointerenter=()=>{ui.inspect=key;refresh()}
    $(key).onpointerleave=()=>{ui.inspect=null;refresh()}
  }
  $('detail').onpointerover=e=>{ui.showUpgrade=!!e.target.closest('#upgrade');dirty=true}
  $('detail').onpointerleave=()=>{ui.showUpgrade=false;dirty=true}
  $('heroes').onpointerenter=()=>{ui.inspectHero=true;dirty=true}
  $('heroes').onpointerleave=()=>{ui.inspectHero=false;dirty=true}
  const aim=$('aim')
  aim.onpointerdown=e=>{
    if(e.button!==0 || aim.disabled) return
    aim.setPointerCapture(e.pointerId)
    drag={x:e.clientX,y:e.clientY,skill:true,moved:false}
  }
  aim.onpointermove=e=>{
    if(!drag?.skill || (!drag.moved && Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6)) return
    drag.moved=true
    if(!ui.aiming) {
      ui.selected=ui.inspect=ui.kind=null
      ui.aiming=true
      refresh()
    }
    pointer=document.elementFromPoint(e.clientX,e.clientY)===canvas ? [e.clientX,e.clientY] : null
    updatePointer()
  }
  aim.onpointerup=e=>{
    if(!drag?.skill) return
    const moved=drag.moved
    drag=null
    aim.blur()
    if(!moved) clickAction('aim')
    else if(document.elementFromPoint(e.clientX,e.clientY)===canvas) pick(e.clientX,e.clientY)
    else clickAction('cancel')
  }
  aim.onpointercancel=()=>{drag=null;cancelAim();refresh()}
}

mountHud()
audio.setMuted(ui.muted)
load(Math.min(done,maps.length-1))
controls()
requestAnimationFrame(frame)

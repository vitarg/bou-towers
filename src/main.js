import { language, setLanguage, t } from './language.js'
import './style.css'
import './dialogs.css'
import './mobile.css'
import './ideas.css'
import './argun/panorama.css'
import { Battle, step, onMap } from './battle.js'
import { towers, units, maps, heroKinds } from './campaign.js'
import atlas from '../art/argun/valley.webp?url&inline'
import { prepareSurfaces } from './argun/surfaces.js'
import { View } from './view.js'
import { Gestures } from './gestures.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import zelimkhan from '../art/zelimkhan/animated.glb?url&inline'
import shalta from '../art/zelimkhan/shalta.glb?url&inline'
import { GameAudio } from './audio.js'
import { draw } from './effects.js'
import { $, mount, stats, mapTitle, markers, dialog, skillTimers } from './interface.js'

let preferred = navigator.language.startsWith('ru') ? 'ru' : 'en'
try { preferred = localStorage.getItem('bou:language') || preferred } catch { /* Storage may be disabled for local files. */ }
setLanguage(preferred)

const audio=new GameAudio()
const graphics={
  weather:0,
  hoof(material,pan){ audio.play('hoof-'+material,pan) },
  classic:loadNumber('classic')===1,
  look:loadNumber('look'),
  saveLook(index,low){
    graphics.look=index
    save('look',index)
    save('lowDetail',Number(low))
  },
  resume(){
    audio.setPaused(battle.paused||!!ui.modal)
    resetClock()
    refresh()
  },
}
const arrival=$('arrival')
const statusText=arrival.querySelector('span')
arrival.querySelector('strong').textContent=t('Горные башни','Mountain Towers')
statusText.textContent=t('Загружаем игру…','Loading the game…')
async function prepare(){
  const loader=new GLTFLoader()
  const [leader,knife]=await Promise.all([
    loader.loadAsync(zelimkhan),loader.loadAsync(shalta),
    prepareSurfaces(atlas).catch(()=>{
      // A damaged or unsupported texture must not lock anyone out of a save.
      graphics.classic=graphics.unavailable=true
    })
  ])
  return new View(leader,knife,graphics)
}
const view=await prepare().catch(error=>{
  statusText.textContent=error.message?.includes('WebGL')?
    t('Для запуска нужен WebGL 2. Включите аппаратное ускорение в браузере и откройте игру снова.',
      'WebGL 2 is required. Enable hardware acceleration in your browser and reopen the game.'):
    t('Не удалось загрузить игру. Попробуйте открыть файл ещё раз.','Could not load the game. Please reopen the file.')
  throw error
})
let lost=false
const introduced=new Set()
const climates=[0,1,0]
view.lowDetail=loadNumber('lowDetail')===1
const canvas=view.canvas
const gestures=new Gestures(view)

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
let battle, skillDrag, toastTimer, lastFrame, elapsed=0, nextAudio=0
let pointer=null, dirty=true, statsDirty=false
let fpsStart, drawnFrames

function resetClock() {
  view.budget?.reset()
  lastFrame=fpsStart=performance.now()
  drawnFrames=0
}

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
  ui.compact=view.compact
  ui.painted=view.painted
  stats(battle,ui)
}

function resetInput(){
  gestures.reset()
  canvas.classList.remove('dragging')
  pointer=null
  setHover(null)
  cancelAim()
  keys.clear()
}

function modal(name) {
  if(!name && battle.ended) name='end'
  const previous=ui.modal
  resetInput()
  ui.modal=name
  ui.inspect=null
  $('toast').hidden=true
  audio.setPaused(!!name||battle.paused)
  dialog(battle,ui,done,view.lowDetail,graphics)
  if(!!name!==!!previous) {
    for(const element of $('hud').children) {
      if(element!==$('veil')) element.inert=!!name
    }
    if(name) ui.opener=$(({campaign:'chapter',intel:'scouts'})[name]||name)
    else ui.opener?.focus({preventScroll:true})
  }
  if(!name) resetClock()
  refresh()
}

function clear() {
  cancelAim()
  setHover(null)
  ui.selected=ui.inspect=ui.kind=null
  ui.showUpgrade=false
}

function load(index,opening) {
  clear()
  ui.speed=1
  ui.unlocked=null
  if(battle)climates[battle.index]=graphics.weather
  graphics.weather=climates[index]
  battle=new Battle(index,onBattle,!graphics.classic)
  battle.selectHero(heroChoice,done)
  view.load(battle)
  if(opening) battle.restore(opening)
  if(view.director)view.director.phase=battle.wave/(battle.map.waves.length-1)
  mapTitle(battle)
  modal(null)
  audio.setBattle(0,0)
  nextAudio=elapsed=0
  if(view.director && !introduced.has(index) && !opening){
    introduced.add(index)
    view.director.open(true)
  }
}

function onBattle(event,data) {
  view.event(event,data)
  if(event==='fire') audio.play(data.tower.kind,data.pad.x/21,data,ui.speed)
  else if(event==='impact') audio.play(data.splash?'blast':'impact',data.target.x/21,data)
  else if(event==='assist') {
    if(data.weapon) audio.play(data.weapon,data.origin.x/21,data)
    audio.play('impact',data.target.x/21,data)
  }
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
    if(event==='win' && view.director) {
      resetInput()
      view.reset()
      view.director.open(false,()=>modal('end'))
    } else modal('end')
  }
  // Several enemies can fall in one tick. Update the HUD once after the simulation.
  if(event==='leak' || event==='kill') statsDirty=true
  if(event==='clear' || event==='wave') refresh()
}

function pause() {
  if(battle.ended) return
  cancelAim()
  battle.paused=!battle.paused
  if(!battle.paused) resetClock()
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
    if(ui.kind) deny(t('Нажмите на силуэт башни в каменном круге', 'Select a tower silhouette inside a stone circle'))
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
    case 'panorama':
      if(!view.director || battle.ended)return
      resetInput()
      clear()
      view.director.open()
      audio.setPaused(!!battle.paused||view.director?.hold)
      break
    case 'heroes': modal('heroes');return
    case 'findHero': view.findHero();updatePointer();break
    case 'skill':
      if(skillDrag?.watchAt) cancelAim()
      if(battle.useSkill(0)) refresh()
      return
    case 'aim':
      if(battle.state!=='active' || battle.paused || battle.hero.cooldowns[1]) return
      if(ui.aiming) cancelAim()
      else {clear();ui.aiming=true;updatePointer()}
      break
    case 'language':
      resetInput()
      setLanguage(language === 'ru' ? 'en' : 'ru')
      mountHud()
      mapTitle(battle)
      view.resize()
      save('language',language)
      break
    case 'help': modal('help');break
    case 'graphics': modal('graphics');break
    case 'ideas': modal('ideas');break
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
    case 'deselect': case 'cancel': clear();break
  }
  audio.play('click')
  refresh()
}

function requestMap(target) {
  if(target>done) return
  ui.next=target
  if(target===battle.index && battle.opening) modal('restore')
  else if(battle.ended || (!battle.wave && battle.state==='ready' && !battle.pads.some(p=>p.tower))) load(target)
  else modal('confirm')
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
  if(btn.dataset.map!==undefined) return requestMap(Number(btn.dataset.map))
  if(btn.dataset.climate) {
    graphics.weather=Number(btn.dataset.climate)
    modal(null)
    return
  }
  if(btn.dataset.graphics) {
    const mode=btn.dataset.graphics
    const classic=mode==='classic'
    if(!graphics.unavailable && graphics.classic!==classic){
      graphics.classic=classic
      view.scenery(!classic)
      if(view.director) view.director.phase=battle.wave/(battle.map.waves.length-1)
      save('classic',Number(classic))
    }
    if(view.director) view.director.setLook(['auto','gouache','etching','light'].indexOf(mode))
    else if(!classic) {
      view.setGraphics(mode==='light')
      save('lowDetail',Number(view.lowDetail))
    }
    modal(null)
    return
  }
  switch(btn.dataset.act){
    case 'next':load(battle.index+1);break
    case 'retry':requestMap(battle.index);break
    case 'restore':load(battle.index,battle.opening);break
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
  ui.previewWatch=false
  skillDrag=null
  canvas.classList.remove('aiming')
}

function updatePointer(){
  canvas.classList.toggle('aiming',!!ui.aiming)
  if(ui.aiming) {
    const target=pointer && view.mapPoint(...pointer)
    ui.target=onMap(target) ? target : null
    dirty=true
  }
  setHover(pointer&&!gestures.dragging&&!ui.aiming ? view.pick(...pointer):null)
}

function controls() {
  let dialogTap
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault()
    lost=true
    resetInput()
    if(battle.state==='active')battle.paused=true
    audio.setPaused(true)
    statusText.textContent=t('Восстанавливаем изображение…','Restoring the scene…')
    arrival.classList.remove('ready')
    view.releaseContext()
  })
  canvas.addEventListener('webglcontextrestored',()=>{
    lost=false
    view.renderer.shadowMap.needsUpdate=true
    audio.setPaused(!!ui.modal||battle.paused||view.director?.hold)
    resetClock()
    refresh()
  })
  const unlock=()=>audio.unlock()
  window.addEventListener('pointerdown',unlock,true)
  window.addEventListener('keydown',unlock,true)
  window.addEventListener('resize',()=>{resetInput();view.resize();refresh()})
  $('hud').addEventListener('click',e=>{
    const btn=e.target.closest('button')
    if(!btn) {
      if(e.target===$('veil')) modal(null)
      return
    }
    if(btn.disabled) return
    // Keep a skill explanation open after a tap, including on iOS.
    if(btn.closest('.ability-info')) {
      btn.focus({preventScroll:true})
      return
    }
    // Pointer release handles taps, holds and drags. Keep keyboard activation.
    if(e.detail && (btn.id==='aim' || (btn.id==='skill' && battle.hero.kind==='leyla'))) return
    if(e.detail && ((ui.modal==='restore' && btn.dataset.act) || btn.dataset.graphics || btn.dataset.climate)) {
      dialogTap={x:e.clientX,y:e.clientY,time:e.timeStamp}
    }
    btn.blur()
    if(ui.modal) clickDialog(btn)
    else clickAction(btn.id)
  })
  window.addEventListener('contextmenu',e=>{
    e.preventDefault()
    if(!ui.modal && e.pointerType!=='touch' && !gestures.active){clear();refresh()}
  })
  canvas.addEventListener('pointerdown',e=>{
    if(view.director?.active || ui.modal || skillDrag || e.button===2) return
    // A second tap on the closing dialog can land on the map.
    if(dialogTap) {
      const {x,y,time}=dialogTap
      dialogTap=null
      if(e.timeStamp-time<350 && Math.hypot(e.clientX-x,e.clientY-y)<10) return
    }
    gestures.down(e)
    canvas.setPointerCapture(e.pointerId)
    pointer=gestures.dragging ? null : [e.clientX,e.clientY]
    updatePointer()
  })
  canvas.addEventListener('pointermove',e=>{
    if(view.director?.active || ui.modal || skillDrag) return
    if(gestures.move(e)) dirty=true
    canvas.classList.toggle('dragging',gestures.dragging)
    pointer=gestures.dragging ? null : [e.clientX,e.clientY]
    updatePointer()
  })
  canvas.onpointerleave=()=>{pointer=null;updatePointer()}
  canvas.onpointerup=e=>{
    if(gestures.up(e,!!ui.kind) && e.button===0) pick(e.clientX,e.clientY)
    if(e.pointerType==='touch') pointer=null
    canvas.classList.toggle('dragging',gestures.dragging)
    updatePointer()
    dirty=true
  }
  canvas.onpointercancel=canvas.onlostpointercapture=e=>{
    if(!gestures.active) return
    gestures.cancel(e)
    canvas.classList.toggle('dragging',gestures.dragging)
    pointer=null
    updatePointer()
  }
  canvas.addEventListener('wheel',e=>{
    if(ui.modal || view.director?.active) return
    e.preventDefault()
    const delta=e.deltaMode?e.deltaY*22:e.deltaY
    view.zoomBy(Math.exp(-Math.max(-160,Math.min(160,delta))*.0018),e.clientX,e.clientY)
    updatePointer()
    dirty=true
  },{passive:false})

  window.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey) return
    const code=e.code
    if(view.director?.active){
      if(!e.repeat)view.director.gallery.key(e)
      return
    }
    if(ui.modal) {
      if(code==='Escape') modal(null)
      return
    }
    if(code.startsWith('Arrow') || ['KeyW','KeyS','KeyA','KeyD'].includes(code)) {
      keys.add(code)
      e.preventDefault()
      return
    }
    const key={KeyC:'panorama',Space:'start',KeyQ:'skill',KeyE:'aim',KeyP:'pause',KeyF:'speed',KeyM:'sound',KeyH:'help',KeyI:'scouts',Digit1:'archer',Digit2:'rifle',Digit3:'cannon',KeyR:'fit',KeyG:'findHero',Escape:'cancel',KeyU:'upgrade',Equal:'in',Minus:'out'}[code]
    if(key) {
      e.preventDefault()
      if(!e.repeat) clickAction(key)
    }
  })
  window.addEventListener('keyup',e=>keys.delete(e.code))
  window.addEventListener('blur',()=>{resetInput();refresh()})
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden && battle.state==='active' && !battle.paused && !ui.modal) pause()
    resetClock()
    audio.setMuted(document.hidden||ui.muted)
  })
}

function frame(now) {
  if(lost)return requestAnimationFrame(frame)
  const delta=Math.min(.5,(now-lastFrame)/1000)
  lastFrame=now
  if(keys.size && !ui.modal && !view.director?.active){
    const down=(a,b)=>Number(keys.has(a)||keys.has(b))
    const dx=down('KeyA','ArrowLeft')-down('KeyD','ArrowRight')
    const dy=down('KeyW','ArrowUp')-down('KeyS','ArrowDown')
    const rate=Math.max(0,Math.min(.05,delta))*view.h*.8
    view.pan(dx*rate,dy*rate)
    updatePointer()
    dirty=true
  }
  const running=!battle.paused && !battle.ended && !ui.modal && !view.director?.hold
  if(running) {
    view.pace(delta)
    elapsed+=Math.max(0,delta)*(battle.state==='active'?ui.speed:1)
    const advanced=elapsed>=step
    while(elapsed>=step) { battle.tick();elapsed-=step }
    if(advanced && battle.state==='active' && !statsDirty) skillTimers(battle)
    if(battle.time>=nextAudio){
      const n=battle.enemies.filter(e=>units[e.kind].horse).length
      // On the two-lane maps the horses trigger individual strikes as their feet land.
      audio.setBattle(battle.enemies.length-n,view.painted&&battle.index>0?0:n)
      nextAudio=battle.time+.25
    }
    // Keep combat at 60 ticks/s and sample the motion at the display's refresh rate.
    dirty=true
  }
  if(statsDirty) refresh()
  if(view.director?.pendingFrame) dirty=true
  if(dirty) {
    if(skillDrag?.watchAt) ui.previewWatch=now>=skillDrag.watchAt
    view.director?.update(now,ui.modal?0:delta)
    if(view.director?.active) view.render(null,elapsed)
    else draw(view,ui,elapsed)
    if(!arrival.classList.contains('ready'))arrival.classList.add('ready')
    if(audio.ctx&&!view.director)audio.classic()
    if(audio.ctx&&view.director){
      const camera=view.director.camera||view.camera
      // The centre ray intersects the river plane at the listener's focus.
      const m=camera.matrixWorld.elements
      const depth=Math.min(65,(m[13]+.69)/Math.max(.15,m[9]))
      const offset=view.land.riverX(m[14]-depth*m[10])-(m[12]-depth*m[8])
      audio.setLandscape(graphics.weather,Math.abs(offset),offset*m[0]/12)
      audio.setFire(view.land.signals?.listen(camera))
      const source=view.land.falls
      if(source){
        const distance=camera.position.distanceTo(source)
        const side=(source.x-m[12])*m[0]+(source.y-m[13])*m[1]+(source.z-m[14])*m[2]
        audio.setFalls(distance,side*1.7/Math.max(1,distance),view.director.flashAge)
      }else audio.setFalls()
    }
    // Keep the last reading while the scene is intentionally still.
    if(running) {
      drawnFrames++
      if(now-fpsStart>=1000) {
        $('fps').textContent=Math.round(drawnFrames*1000/(now-fpsStart))+' FPS'
        fpsStart=now
        drawnFrames=0
      }
    }
    if(view.markersDirty) {
      markers(view)
      view.markersDirty=false
    }
    dirty=false
  }
  requestAnimationFrame(frame)
}

const portraits=view.portraits(Object.keys(towers))
function mountHud() {
  mount(portraits)
  view.markersDirty=true
  // When the pointer is over one skill and Tab moves to another, show only the last hint requested.
  const popup=$('modal')
  popup.addEventListener('focusin',()=>popup.classList.remove('mouse'))
  popup.onpointermove=e=>popup.classList.toggle('mouse',e.pointerType==='mouse')
  for(const key of Object.keys(towers)){
    $(key).onpointerenter=e=>{if(e.pointerType==='mouse'){ui.inspect=key;refresh()}}
    $(key).onpointerleave=()=>{ui.inspect=null;refresh()}
    $(key).onfocus=e=>{if(e.target.matches(':focus-visible')){ui.inspect=key;refresh()}}
    $(key).onblur=()=>{ui.inspect=null;refresh()}
  }
  $('detail').onpointerover=e=>{ui.showUpgrade=e.pointerType==='mouse' && !!e.target.closest('#upgrade');dirty=true}
  $('detail').onpointerleave=()=>{ui.showUpgrade=false;dirty=true}
  $('heroes').onpointerenter=e=>{ui.inspectHero=e.pointerType==='mouse';dirty=true}
  $('heroes').onpointerleave=()=>{ui.inspectHero=false;dirty=true}
  const skill=$('skill'), aim=$('aim')
  skill.onpointerdown=e=>{
    if(battle.hero.kind!=='leyla' || e.button!==0 || skill.disabled || skillDrag || gestures.active) return
    if(ui.aiming) {cancelAim();refresh()}
    skill.setPointerCapture(e.pointerId)
    skillDrag={id:e.pointerId,watchAt:e.timeStamp+300}
  }
  skill.onpointerup=e=>{
    if(skillDrag?.id!==e.pointerId) return
    const tap=e.timeStamp<skillDrag.watchAt && skill.contains(document.elementFromPoint(e.clientX,e.clientY))
    cancelAim()
    skill.blur()
    if(tap) clickAction('skill')
  }
  aim.onpointerdown=e=>{
    if(e.button!==0 || aim.disabled || skillDrag || gestures.active) return
    aim.setPointerCapture(e.pointerId)
    skillDrag={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false}
  }
  aim.onpointermove=e=>{
    if(skillDrag?.id!==e.pointerId || (!skillDrag.moved && Math.hypot(e.clientX-skillDrag.x,e.clientY-skillDrag.y)<9)) return
    skillDrag.moved=true
    if(!ui.aiming) {
      ui.selected=ui.inspect=ui.kind=null
      ui.aiming=true
      refresh()
    }
    pointer=document.elementFromPoint(e.clientX,e.clientY)===canvas ? [e.clientX,e.clientY] : null
    updatePointer()
  }
  aim.onpointerup=e=>{
    if(skillDrag?.id!==e.pointerId) return
    const moved=skillDrag.moved
    skillDrag=null
    aim.blur()
    if(!moved) clickAction('aim')
    else if(document.elementFromPoint(e.clientX,e.clientY)===canvas) pick(e.clientX,e.clientY)
    else clickAction('cancel')
  }
  const cancelSkill=e=>{
    if(skillDrag?.id===e.pointerId) {cancelAim();refresh()}
  }
  for(const button of [skill,aim]) button.onpointercancel=button.onlostpointercapture=cancelSkill
}

mountHud()
audio.setMuted(ui.muted)
load(Math.min(done,maps.length-1))
controls()
requestAnimationFrame(frame)

import { language, setLanguage, t } from './language.js'
import './style.css'
import './dialogs.css'
import './mobile.css'
import './build.css'
import './tutorial.css'
import './ideas.css'
import './argun/panorama.css'
import './menu.css'
import { createAul } from './aul/game.js'
import { Battle, step, onMap, dist } from './battle.js'
import { runStorage } from './run-save.js'
import { towers, units, heroKinds, readProgress } from './campaign.js'
import atlas from '../art/argun/valley.webp?url'
import { prepareSurfaces } from './argun/surfaces.js'
import { gust } from './argun/wind.js'
import { avalancheAge } from './stand/avalanche.js'
import { View } from './view.js'
import { Gestures, heldForPreview } from './gestures.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { TextureLoader } from 'three'
import { prepareTowers } from './tower-models.js'
import defences from '../art/towers/defences.glb?url'
import limestone from '../art/towers/limestone.webp?url'
import zelimkhan from '../art/zelimkhan/animated.glb?url'
import shalta from '../art/zelimkhan/shalta.glb?url'
import { GameAudio } from './audio.js'
import { draw } from './effects.js'
import { trackHeroAction, tutorialStep } from './tutorial.js'
import { $, mount, stats, mapTitle, markers, dialog, skillTimers, titleScreen, placeBuildMenu, placeTutorial } from './interface.js'

setLanguage(loadSetting('language') || (navigator.language.startsWith('ru') ? 'ru' : 'en'))

const audio=new GameAudio()
const graphics={
  weather:0,
  footfall(type,material,pan){ audio.play(type+'-'+material,pan) },
  yard(f){ audio.play('yard',0,f,battle.state==='active'?ui.speed:1) },
  landing(name,pan){ audio.play(name,pan) },
  replaySound(f,pan,level){
    if(f)audio.action(f,pan,f.shot,level)
    else audio.stopReplay()
  },
  classic:loadNumber('classic')===1,
  look:loadNumber('look'),
  saveLook(index,low){
    graphics.look=index
    save('look',index)
    save('lowDetail',Number(low))
  },
  resume(){
    syncPause()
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
  const [leader,knife,models,stone]=await Promise.all([
    loader.loadAsync(zelimkhan),loader.loadAsync(shalta),
    loader.loadAsync(defences),new TextureLoader().loadAsync(limestone),
    prepareSurfaces(atlas).catch(()=>{
      // A damaged or unsupported texture must not lock anyone out of a save.
      graphics.classic=graphics.unavailable=true
    })
  ])
  prepareTowers(models.scene,stone)
  return {view:new View(leader,knife,graphics),leader,knife}
}
const {view,leader,knife}=await prepare().catch(error=>{
  statusText.textContent=error.message?.includes('WebGL')?
    t('Для запуска нужен WebGL 2. Включите аппаратное ускорение в браузере и откройте игру снова.',
      'WebGL 2 is required. Enable hardware acceleration in your browser and reopen the game.'):
    t('Не удалось загрузить игру. Попробуйте открыть файл ещё раз.','Could not load the game. Please reopen the file.')
  throw error
})
let lost=false
const introduced=new Set()
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const climates=[0,1,0]
view.lowDetail=loadNumber('lowDetail')===1
const canvas=view.canvas
const gestures=new Gestures(view)

function loadSetting(key) {
  try {return localStorage.getItem('bou:'+key)}
  catch {return null}
}
function loadNumber(key) {
  return Number(loadSetting(key))||0
}
function save(key,n) {
  try {localStorage.setItem('bou:'+key,String(n))}
  catch {notify(t('Браузер заблокировал сохранение прогресса', 'Your browser blocked progress saving'),true)}
}
let {done,hero:heroChoice,index:startIndex}=readProgress(loadSetting('done'),loadSetting('hero'))
const runs=runStorage()
const tutorials=['tutorial','heroTutorial','idrisTutorial']
const ui={muted:!!loadNumber('muted'),speed:1,modal:null}
const learned={
  moved:!!loadNumber('learned-moved'),
  found:!!loadNumber('learned-found'),
  speed:!!loadNumber('learned-speed'),
}
tutorials.forEach((key,index)=>{
  const saved=loadSetting(key)
  ui[key]=saved===null ? done<=index : saved==='1'
})
const keys=new Set()
let battle, skillDrag, toastTimer, lastFrame, elapsed=0
let pointer=null, dirty=true, statsDirty=false
let sectorPress, dialogTap
let menuTime=0, menuFrame=0, departure=0
let fpsStart, drawnFrames
let aul

// Keep the campaign in its menu state for the whole excursion. Neither
// its renderer nor its simulation runs while the other scene owns the frame.
function defend() {
  resetInput()
  aul??=createAul(view,leader,knife,audio,()=>{
    audio.resetAmbience(battle)
    view.renderer.shadowMap.needsUpdate=true
    view.ctx.clearRect(0,0,view.w,view.h)
    $('hud').inert=false
    home(ui.home==='resume')
  })
  $('hud').inert=true
  audio.resetAmbience()
  audio.classic()
  aul.open()
  resetClock()
}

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
  ui.canReplay=battle.paused&&view.painted&&!!view.reel.scene()
  ui.lesson=tutorialStep(battle,ui)
  if(ui.lesson || ui.selected) view.markersDirty=true
  stats(battle,ui)
}

function remember(action,known=true){
  if(learned[action]===known)return
  learned[action]=known
  save('learned-'+action,Number(known))
}

function setTutorial(key,enabled){
  ui[key]=enabled
  save(key,Number(enabled))
  if(enabled && key==='tutorial')remember('speed',false)
  if(enabled && key==='heroTutorial'){
    remember('moved',false)
    remember('found',false)
    if(battle.index===1)ui.practice={}
  }
}

function resetInput(){
  gestures.reset()
  sectorPress=ui.inspect=null
  canvas.classList.remove('dragging')
  pointer=null
  setHover(null)
  cancelAim()
  keys.clear()
}

function syncPause(){
  audio.setPaused(!!(lost||ui.home||ui.modal||battle.paused||view.director?.hold))
}

function dismiss(){
  modal(ui.modal==='confirm'||ui.modal==='restore'?ui.back:null)
}

function modal(name) {
  if(!name && battle.ended) name='end'
  if(name && ui.selected && !ui.selected.tower) clear()
  const previous=ui.modal
  resetInput()
  ui.modal=name
  ui.inspect=null
  $('toast').hidden=true
  syncPause()
  dialog(battle,ui,done,view.lowDetail,graphics)
  for(const element of $('hud').children) {
    if(element!==$('veil')) element.inert=!!name || (!!ui.home && element!==$('menu'))
  }
  if(name&&!previous){
    // Changing language remounts every button, so remember only its id.
    ui.opener=ui.home?$('menu').querySelector(`[data-open="${name}"]`)?.id
      :({campaign:'chapter',intel:'scouts'})[name]||name
  }
  if(!name&&previous) $(ui.opener)?.focus({preventScroll:true})
  if(!name) resetClock()
  refresh()
}

function clear() {
  cancelAim()
  setHover(null)
  sectorPress=ui.selected=ui.inspect=ui.kind=null
  ui.denied=null
  ui.showUpgrade=false
}

function home(resume){
  clear()
  ui.home=resume?'resume':'new'
  $('hud').classList.add('at-home')
  titleScreen(resume && battle,aul?.canResume)
  view.showBattle(false)
  menuFrame=0
  modal(null)
}

function leaveHome(){
  ui.home=null
  departure=0
  $('hud').classList.remove('at-home','departing')
  $('menu').hidden=true
  view.showBattle(true)
  modal(null)
}

function play(){
  if(ui.home==='new')runs.save(battle)
  introduced.add(battle.index)
  if(ui.modal)modal(null)
  if(departure||ui.home==='resume'||!view.painted||reduced.matches)return leaveHome()
  departure=performance.now()
  $('hud').classList.add('departing')
  $('menu').inert=true
}

function load(index,opening,menu=false) {
  // Only restore at startup. Returning to the menu keeps the live battle.
  const saved=!battle && runs.load(done,onBattle,!graphics.classic)
  if(saved)index=saved.index
  if(!menu)runs.clear()
  if(ui.home)leaveHome()
  clear()
  ui.speed=1
  ui.speedUntil=0
  ui.unlocked=null
  ui.heroOutside=false
  ui.practice=index>0?{moved:index===1 && learned.moved,found:learned.found}:null
  if(battle)climates[battle.index]=graphics.weather
  graphics.weather=climates[index]
  battle=saved || new Battle(index,onBattle,!graphics.classic)
  if(!saved && battle.hero) battle.selectHero(heroChoice)
  mountHud()
  view.load(battle)
  if(saved) for(const pad of battle.pads) if(pad.tower)view.event('build',pad)
  if(opening) battle.restore(opening)
  if(view.director)view.director.phase=battle.wave/(battle.map.waves.length-1)
  mapTitle(battle)
  audio.resetAmbience(battle)
  elapsed=0
  if(menu)return home(!!saved)
  runs.save(battle)
  modal(null)
  if(view.director && !introduced.has(index) && !opening){
    introduced.add(index)
    view.director.open(true)
  }
}

function onBattle(event,data) {
  runs.save(battle,event)
  const effect=view.event(event,data)
  if(ui.practice && battle.wave<2 && trackHeroAction(battle,ui.practice,event,data)) statsDirty=true
  if(event==='fire') {
    if(!battle.index && !battle.wave && ui.tutorial && !learned.speed && data.tower.kind==='archer'){
      remember('speed')
      ui.speedUntil=battle.time+6
      statsDirty=true
    }
    audio.finishSite(data.pad)
    audio.play(data.tower.kind,data.pad.x/21,data,ui.speed)
  }
  else if(event==='build'||event==='upgrade') audio.construct(event,data,battle.state==='active'?ui.speed:1)
  else if(event==='sell') {
    audio.finishSite(data)
    audio.play('sell',data.x/21)
  }
  else if(event==='impact'&&effect) audio.action(effect,data.target.x/21,data)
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
    const allThrough=battle.breaches===battle.count
    const result=allThrough?t(`До аула дошли все ${battle.count} врагов`,`All ${battle.count} enemies reached the village`):
      t(`Волна ${battle.wave} отбита!`,`Wave ${battle.wave} cleared!`)
    const {bonus}=battle.map
    const form=new Intl.PluralRules('ru').select(bonus)
    const coins=t({one:'монета',few:'монеты',many:'монет'}[form],bonus===1?'coin':'coins')
    notify(`${result}  +${bonus} ${coins}`,allThrough)
  }
  if(event==='win' || event==='lose'){
    if(event==='win' && battle.index>=done){
      done=battle.index+1
      ui.unlocked=heroKinds[battle.index]
      save('done',done)
    }
    const tutorial=tutorials[battle.index]
    if(event==='win' && tutorial && ui[tutorial])setTutorial(tutorial,false)
    clear()
    if(event==='win' && view.director) {
      resetInput()
      refresh()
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
  audio.play('buy',pad.x/21)
  clear()
  refresh()
}

function choose(kind) {
  cancelAim()
  if(ui.selected && !ui.selected.tower) {
    if(battle.paused || battle.gold<towers[kind].price) {
      ui.denied=kind
      audio.play('deny')
      refresh()
      return
    }
    build(ui.selected,kind)
    return
  }
  ui.selected=null
  ui.kind=ui.kind===kind ? null : kind
  audio.play(ui.kind?'select':'click')
  refresh()
}

// A tower behind the movement marker can have a larger hit area than the road.
function tutorialDestination(x,y){
  const point=ui.lesson?.point
  if(!point || ui.aiming || $('tutorialPoint').hidden)return null
  const {left,top,width}=$('tutorialPoint').getBoundingClientRect()
  const r=width/2
  return Math.hypot(x-left-r,y-top-r)<=r?{x:point[0],z:point[1]}:null
}

function pick(x,y) {
  // The first tap outside the sectors only dismisses the ring.
  if(ui.selected && !ui.selected.tower) {
    clear()
    refresh()
    return
  }
  if(ui.aiming) {
    if(!battle.useSkill(1,view.mapPoint(x,y))) {
      deny(t('Выберите точку ближе к дороге', 'Choose a spot closer to the road'))
      return
    }
    cancelAim()
    refresh()
    return
  }
  const destination=tutorialDestination(x,y)
  const pad=destination?null:view.pick(x,y)
  if(!pad) {
    if(ui.kind) deny(t('Нажмите на пустой каменный круг', 'Select an empty stone circle'))
    else {
      if(battle.hero && !ui.selected && battle.moveHero(destination || view.mapPoint(x,y))){
        if(ui.practice && dist(battle.hero,battle.hero.goal)>.05){
          ui.practice.moved=true
          if(battle.index===1)remember('moved')
        }
        audio.play('click')
      }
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
  audio.play(ui.selected?'select':'click',pad.x/21)
  refresh()
}

function upgrade() {
  if(!ui.selected?.tower || ui.selected.tower.level) return
  if(battle.upgrade(ui.selected.id)) audio.play('buy',ui.selected.x/21)
  else deny(battle.paused?t('Снимите паузу для улучшения', 'Resume to upgrade'):t('Недостаточно монет', 'Not enough coins'))
  ui.showUpgrade=false
  refresh()
}

function clickAction(id) {
  if(!$('build').hidden && !towers[id] && id!=='in' && id!=='out' && id!=='skipTutorial'){
    clear()
    refresh()
  }
  switch(id) {
    case 'home': runs.save(battle);home(true);break
    case 'panorama':
    case 'pauseReplay':
    case 'replay':
      if(!view.director || battle.ended)return
      if(!view.director.open(false,null,id!=='panorama')){
        notify(t('Дождитесь отряда на дороге', 'Wait for troops to reach the road'))
        return
      }
      resetInput()
      clear()
      syncPause()
      break
    case 'heroes': modal('heroes');return
    case 'findHero':
      view.findHero()
      ui.practice.found=true
      remember('found')
      updatePointer()
      break
    case 'skill':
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
      if(ui.home)titleScreen(ui.home==='resume' && battle,aul?.canResume)
      mapTitle(battle)
      view.resize()
      save('language',language)
      break
    case 'help': modal('help');break
    case 'skipTutorial': setTutorial(tutorials[battle.index],false);break
    case 'graphics': modal('graphics');break
    case 'ideas': modal('ideas');break
    case 'chapter': modal('campaign');break
    case 'scouts': modal('intel');break
    case 'pause': pause();break
    case 'start': start();break
    case 'speed':
      ui.speed=ui.speed===1?2:1
      ui.speedUntil=0
      remember('speed')
      break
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
    case 'sell':
      if(battle.sell(ui.selected.id)) clear()
      else audio.play('deny')
      refresh()
      return
    case 'deselect': case 'cancel': clear();break
  }
  audio.play('click')
  refresh()
}

function requestMap(target) {
  if(target>done) return
  if(ui.home==='new'&&target===battle.index)return play()
  ui.back=ui.modal
  ui.next=target
  if(target===battle.index && battle.opening) modal('restore')
  else if(battle.ended || ui.home==='new') load(target)
  else modal('confirm')
}

function clickDialog(btn) {
  const action=btn.dataset.act
  if(action==='language'||action==='sound'){
    clickAction(action)
    modal('graphics')
    $('modal').querySelector(`[data-act="${action}"]`).focus({preventScroll:true})
    return
  }
  audio.play('click')
  if(btn.dataset.hero) {
    if(battle.selectHero(btn.dataset.hero)) {
      heroChoice=battle.hero.kind
      ui.practice={chosen:true,found:learned.found}
      save('hero',heroChoice)
      runs.save(battle)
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
      if(ui.home)view.showBattle(false)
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
  switch(action){
    case 'tutorial':case 'heroTutorial':case 'idrisTutorial':setTutorial(action,!ui[action]);modal(null);break
    case 'home':load(readProgress(done,heroChoice).index,null,true);break
    case 'next':load(battle.index+1);break
    case 'retry':requestMap(battle.index);break
    case 'restore':load(battle.index,battle.opening);break
    case 'campaign':modal('campaign');break
    case 'switch':load(ui.next);break
    default:dismiss()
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
  const inspect=pointer && !gestures.dragging && !ui.aiming && !tutorialDestination(...pointer)
  setHover(inspect?view.pick(...pointer):null)
}

function controls() {
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault()
    lost=true
    if(aul?.active)aul.pause()
    if(view.director?.replay)view.director.gallery.cruise(view.director.replay.time)
    resetInput()
    if(battle.state==='active')battle.paused=true
    audio.setPaused(true)
    statusText.textContent=t('Восстанавливаем изображение…','Restoring the scene…')
    arrival.classList.remove('ready')
    view.releaseContext()
  })
  canvas.addEventListener('webglcontextrestored',()=>{
    lost=false
    if(aul?.active)arrival.classList.add('ready')
    view.renderer.shadowMap.needsUpdate=true
    syncPause()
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
      if(e.target===$('veil')) dismiss()
      return
    }
    if(btn.disabled) return
    // Pointer release handles taps and drags. Keep keyboard activation.
    if(e.detail && (btn.id==='aim' || btn.classList.contains('sector'))) return
    if(e.detail && (ui.home || ui.modal)) {
      dialogTap={x:e.clientX,y:e.clientY,time:e.timeStamp}
    }
    btn.blur()
    if(ui.modal) clickDialog(btn)
    else if(ui.home){
      audio.play('click')
      if(btn.id==='play')play()
      else if(btn.id==='aul-play')defend()
      else if(btn.dataset.open)modal(btn.dataset.open)
    }else clickAction(btn.id)
  })
  window.addEventListener('contextmenu',e=>{
    e.preventDefault()
    if(!ui.home && !ui.modal && e.pointerType!=='touch' && !gestures.active){clear();refresh()}
  })
  canvas.addEventListener('pointerdown',e=>{
    if(view.director?.active || ui.home || ui.modal || skillDrag || e.button===2) return
    if(sectorPress){sectorPress=null;return}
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
    if(view.director?.active || ui.home || ui.modal || skillDrag) return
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
  window.addEventListener('wheel',e=>{
    if(ui.home || ui.modal || view.director?.active || sectorPress) return
    if(e.target!==canvas && !$('build').contains(e.target)) return
    e.preventDefault()
    const delta=e.deltaMode?e.deltaY*22:e.deltaY
    view.zoomBy(Math.exp(-Math.max(-160,Math.min(160,delta))*.0018),e.clientX,e.clientY)
    updatePointer()
    dirty=true
  },{passive:false})

  window.addEventListener('keydown',e=>{
    if(aul?.active)return
    if(e.ctrlKey||e.altKey||e.metaKey) return
    const code=e.code
    if(view.director?.active){
      if(!e.repeat)view.director.gallery.key(e)
      return
    }
    if(ui.modal) {
      if(code==='Escape'&&!e.repeat) dismiss()
      if(code==='Tab'&&!$('modal').querySelector('dialog[open]')){
        const stops=[...$('modal').querySelectorAll('button,input,select,summary,a[href],[tabindex]')]
          .filter(el=>el.tabIndex>=0 && !el.disabled && el.getClientRects().length)
        if(stops.length && (e.target===(e.shiftKey?stops[0]:stops.at(-1)) || !$('modal').contains(e.target))){
          e.preventDefault()
          stops[e.shiftKey?stops.length-1:0].focus()
        }
      }
      return
    }
    if(ui.home){
      if(departure&&['Space','Enter','Escape'].includes(code)){
        e.preventDefault()
        if(!e.repeat)leaveHome()
      }
      return
    }
    if(code==='Space' && e.target.matches?.('button:focus'))return
    if(code==='Tab' && !$('build').hidden){
      e.preventDefault()
      const sectors=Object.keys(towers)
      if(!$('tutorial').hidden)sectors.push('skipTutorial')
      if(e.shiftKey) sectors.reverse()
      const next=(sectors.indexOf(e.target.id)+1)%sectors.length
      $(sectors[next]).focus({preventScroll:true})
      return
    }
    if(code.startsWith('Arrow') || ['KeyW','KeyS','KeyA','KeyD'].includes(code)) {
      if(!e.repeat)keys.add(code)
      e.preventDefault()
      return
    }
    const key={KeyC:'panorama',KeyV:'replay',Space:'start',KeyQ:'skill',KeyE:'aim',KeyP:'pause',KeyF:'speed',KeyM:'sound',KeyH:'help',KeyI:'scouts',Digit1:'archer',Digit2:'rifle',Digit3:'cannon',KeyR:'fit',KeyG:'findHero',Escape:'cancel',KeyU:'upgrade',Equal:'in',Minus:'out'}[code]
    if(key && (battle.hero || !['skill','aim','findHero'].includes(key))) {
      e.preventDefault()
      if(!e.repeat) clickAction(key)
    }
  })
  window.addEventListener('keyup',e=>keys.delete(e.code))
  window.addEventListener('blur',()=>{resetInput();refresh()})
  function savePreparation(){
    if(!ui.home && battle.state==='ready')runs.save(battle)
  }
  window.addEventListener('pagehide',savePreparation)
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)savePreparation()
    if(document.hidden && aul?.active)aul.pause()
    if(document.hidden && battle.state==='active' && !battle.paused && !ui.modal && !ui.home) pause()
    resetClock()
    audio.setMuted(document.hidden||ui.muted)
  })
}

function frame(now) {
  if(lost)return requestAnimationFrame(frame)
  let delta=Math.min(.5,(now-lastFrame)/1000)
  lastFrame=now
  if(aul?.active) {
    aul.frame(delta)
    return requestAnimationFrame(frame)
  }
  // Hover follows the pointer even while the simulation is paused.
  const browsing=!ui.home && !ui.modal && !ui.selected && !ui.kind && !view.director?.active
  const site=gestures.active?null:ui.hover||ui.lesson?.pad
  if(view.highlightSite(site,browsing?Math.max(0,delta):null))dirty=true
  if(ui.home){
    const p=departure?Math.max(0,now-departure)/1350:0
    if(p>=1){
      leaveHome()
      delta=0
    }
    else{
      // Only the scenery moves. Keep the last frame behind an open dialog.
      if(!reduced.matches&&!ui.modal)menuTime+=Math.max(0,delta)
      if(dirty||departure||(!reduced.matches&&!ui.modal&&now>=menuFrame)){
        view.renderMenu(menuTime,p*p*(3-2*p))
        menuFrame=now+1000/(view.lowDetail?15:24)
        arrival.classList.add('ready')
        dirty=false
      }
      return requestAnimationFrame(frame)
    }
  }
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
  // Replays and flyovers draw continuously while the simulation stands still.
  if(view.director?.active ? view.director.playing : running) view.pace(delta)
  if(running) {
    elapsed+=Math.max(0,delta)*(battle.state==='active'?ui.speed:1)
    const advanced=elapsed>=step
    const moving=battle.hero?.speed
    while(elapsed>=step) { battle.tick();elapsed-=step }
    if(ui.speedUntil && battle.time>=ui.speedUntil){
      ui.speedUntil=0
      statsDirty=true
    }
    if(moving && !battle.hero.speed){
      if(battle.state==='ready')runs.save(battle)
      if(battle.hero.kind==='idris' && ui.idrisTutorial && !battle.wave) statsDirty=true
    }
    if(advanced && battle.hero && battle.state==='active' && !statsDirty) skillTimers(battle)
    // Keep combat at 60 ticks/s and sample the motion at the display's refresh rate.
    dirty=true
  }
  if(ui.practice && !ui.practice.found && battle.wave<2 && ui[tutorials[battle.index]] && !ui.modal && !view.director?.active){
    const {x,z}=battle.hero
    const [u,v]=view.screen(x,view.land.heroY(x,z)+1,z)
    const outside=u<0 || u>view.w || v<0 || v>view.h
    if(outside!==ui.heroOutside){
      ui.heroOutside=outside
      statsDirty=true
    }
  }
  if(statsDirty) refresh()
  if(view.director?.pendingFrame) dirty=true
  if(dirty) {
    if(view.markersDirty && !$('build').hidden)placeBuildMenu(view,ui.selected)
    view.director?.update(now,ui.modal?0:delta)
    if(view.director?.active) view.render(null,elapsed)
    else draw(view,ui,elapsed)
    if(!arrival.classList.contains('ready'))arrival.classList.add('ready')
    if(audio.ctx)audio.setApproach(running?view.approach.level:0,view.approach.pan)
    if(audio.ctx)audio.listenYard(view.director?.camera||view.camera)
    if(audio.ctx&&!view.director)audio.classic()
    if(audio.ctx&&view.director){
      const camera=view.director.camera||view.camera
      // When looking up at the summit the centre ray misses the river.
      // Include the height above the water so the roar can carry across it.
      const m=camera.matrixWorld.elements
      const depth=Math.min(65,(m[13]+.69)/Math.max(.15,m[9]))
      const x=m[12]-depth*m[8],z=m[14]-depth*m[10]
      const offset=view.land.riverX(z)-x
      const distance=Math.hypot(offset,Math.max(0,m[13]+.69-depth*m[9]))
      audio.setGust(gust(view.director.replay?.clock??view.time,x,z))
      audio.setLandscape(graphics.weather,distance,offset*m[0]/12,view.rainfall)
      if(battle.index===2&&!view.director.replay)audio.setAvalanche(avalancheAge(view.time),camera)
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
      markers(view,ui.lesson?null:ui.selected)
      if(ui.lesson)placeTutorial(view,ui.lesson)
      view.markersDirty=false
    }
    dirty=false
  }
  requestAnimationFrame(frame)
}

function bindSector(btn,key) {
  function inspect(kind) {
    if(ui.inspect===kind || $('build').hidden)return
    ui.denied=null
    ui.inspect=kind
    refresh()
  }
  btn.onpointermove=e=>{
    if(e.pointerType==='mouse')inspect(key)
    if(sectorPress?.id===e.pointerId && Math.hypot(e.clientX-sectorPress.x,e.clientY-sectorPress.y)>10)sectorPress=null
  }
  btn.onpointerleave=btn.onblur=()=>{if(ui.inspect===key)inspect(null)}
  btn.onfocus=()=>{if(btn.matches(':focus-visible'))inspect(key)}
  btn.onpointerdown=e=>{
    if(e.button!==0 || !e.isPrimary || gestures.active || skillDrag){sectorPress=null;return}
    e.preventDefault()
    btn.setPointerCapture(e.pointerId)
    sectorPress={id:e.pointerId,x:e.clientX,y:e.clientY,time:e.timeStamp}
    inspect(key)
  }
  btn.onpointerup=e=>{
    const press=sectorPress
    sectorPress=null
    if(e.pointerType!=='mouse')inspect(null)
    if(press?.id!==e.pointerId || heldForPreview(e,press.time) ||
      document.elementFromPoint(e.clientX,e.clientY)!==btn || $('build').hidden)return
    dialogTap={x:e.clientX,y:e.clientY,time:e.timeStamp}
    choose(key)
  }
  btn.onpointercancel=btn.onlostpointercapture=e=>{
    if(sectorPress?.id===e.pointerId){sectorPress=null;inspect(null)}
  }
}

const portraits=view.portraits(Object.keys(towers))
function mountHud() {
  mount(portraits,battle.hero)
  ui.inspectHero=false
  view.markersDirty=true
  for(const key of Object.keys(towers)) bindSector($(key),key)
  $('detail').onpointerover=e=>{ui.showUpgrade=e.pointerType==='mouse' && !!e.target.closest('#upgrade');dirty=true}
  $('detail').onpointerleave=()=>{ui.showUpgrade=false;dirty=true}
  if(!battle.hero) return
  $('heroes').onpointerenter=e=>{ui.inspectHero=e.pointerType==='mouse';dirty=true}
  $('heroes').onpointerleave=()=>{ui.inspectHero=false;dirty=true}
  const aim=$('aim')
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
  aim.onpointercancel=aim.onlostpointercapture=e=>{
    if(skillDrag?.id===e.pointerId) {cancelAim();refresh()}
  }
}

audio.setMuted(ui.muted)
load(startIndex,null,true)
controls()
requestAnimationFrame(frame)

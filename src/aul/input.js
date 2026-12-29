import { nearestSite, stopRide } from './map.js'

const actions = {KeyE:'buy', Space:'night', KeyR:'order', KeyQ:'target', KeyV:'camera'}
const controls = new Set([
  ...Object.keys(actions), 'KeyP', 'Escape', 'ShiftLeft', 'ShiftRight',
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight',
])

export function createInput(root, getBattle, pause, enabled, camera) {
  const view = root.ownerDocument.defaultView
  const keys = new Set()
  const stick = root.querySelector('[data-aul="stick"]')
  const knob = stick.querySelector('i')
  let steering = null
  let hold = null

  function reset() {
    keys.clear()
    const hero=getBattle()?.hero
    if(hero)stopRide(hero)
    steering = hold = null
    knob.style.transform = ''
  }

  function press(action, source) {
    const battle = getBattle()
    if (action === 'camera') return camera()
    if (battle.hero.wounded) return
    if (action === 'target') return battle.cycleTarget()
    if (action === 'order') return battle.command()
    if (action === 'buy' && battle.phase === 'night') return battle.shoot()
    if (battle.phase !== 'day' || hold) return
    if (action === 'night') {
      hold = {action, source, ticks:0, duration:60}
    } else {
      const site = nearestSite(battle)
      if (site && battle.gold >= site.price) {
        hold = {action, source, ticks:0, duration:36, site, price:site.price}
      }
    }
  }

  function release(source) {
    if (hold?.source === source) hold = null
    if (steering?.source === source) {
      steering = null
      knob.style.transform = ''
    }
  }

  view.addEventListener('keydown', e => {
    if (!enabled() || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || !controls.has(e.code)) return
    e.preventDefault()
    if (e.repeat || keys.has(e.code)) return
    if (e.code === 'KeyP' || e.code === 'Escape') {
      reset()
      pause()
      return
    }
    keys.add(e.code)
    if (actions[e.code]) press(actions[e.code],e.code)
  })
  view.addEventListener('keyup', e => {
    keys.delete(e.code)
    release(e.code)
  })
  view.addEventListener('blur',reset)
  view.addEventListener('resize',reset)

  function steer(e) {
    const {left,top,width} = stick.getBoundingClientRect()
    const radius = width/2
    const x = e.clientX-left-radius
    const z = e.clientY-top-radius
    const length = Math.hypot(x,z)
    const scale = length > radius*.15 ? 1/length : 0
    steering = {source:e.pointerId, x:x*scale, z:z*scale, gallop:length >= radius*.8}
    const offset = Math.min(length,radius*.6)*scale
    knob.style.transform = `translate(${x*offset}px,${z*offset}px)`
  }

  for (const action of ['stick','buy','night','order']) {
    const button = root.querySelector(`[data-aul="${action}"]`)
    button.addEventListener('pointerdown', e => {
      if (!enabled() || e.button !== 0 || button.disabled) return
      e.preventDefault()
      button.setPointerCapture(e.pointerId)
      if (button !== stick) press(action,e.pointerId)
      else if (!steering) steer(e)
    })
    button.addEventListener('pointermove', e => {
      if (steering?.source === e.pointerId) steer(e)
      if (hold?.source !== e.pointerId) return
      const {left,right,top,bottom} = button.getBoundingClientRect()
      if (e.clientX < left || e.clientX > right || e.clientY < top || e.clientY > bottom) hold = null
    })
    button.addEventListener('pointerup', e => release(e.pointerId))
    button.addEventListener('lostpointercapture', e => release(e.pointerId))
    button.addEventListener('pointercancel', reset)
  }

  const pressed = (key,arrow) => Number(keys.has(key) || keys.has(arrow))
  function tick() {
    if (!enabled()) return
    const battle = getBattle()
    const x = steering?.x ?? pressed('KeyD','ArrowRight') - pressed('KeyA','ArrowLeft')
    const z = steering?.z ?? pressed('KeyS','ArrowDown') - pressed('KeyW','ArrowUp')
    const length = Math.hypot(x,z) || 1
    const gallop = steering?.gallop ?? (keys.has('ShiftLeft') || keys.has('ShiftRight'))
    battle.tick(x/length,z/length,gallop)
    if (!hold) return
    const {site,price} = hold
    if (battle.phase !== 'day' || battle.hero.wounded ||
        (site && (nearestSite(battle) !== site || site.price !== price || battle.gold < price))) {
      hold = null
    } else if (++hold.ticks === hold.duration) {
      hold = null
      if (site) battle.buy(site)
      else battle.startNight()
    }
  }

  return {
    reset, tick,
    cancelHold(){ hold=null },
    get holding() { return hold?.action ?? null },
    get progress() { return hold ? hold.ticks/hold.duration : 0 },
  }
}

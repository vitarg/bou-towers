import * as T from 'three'
import {onMarch,pickSoldier} from '../stand/march.js'
import {flashes} from '../stand/salvo.js'
import {flyover,tourLength} from '../stand/tour.js'
import {daylight} from './light.js'
import {stormAge} from '../passes/weather.js'
import {t} from '../language.js'
import {Portrait} from './portrait.js'
import {Gallery} from './gallery.js'
import {frameValley,lenses} from './framing.js'

const {min,max}=Math
const smooth=x=>x*x*(3-2*x)
const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')??{matches:false}

export class Panorama {
  constructor(view,{resume,saveLook,look=0}={}){
    this.view=view
    this.resume=resume
    this.saveLook=saveLook
    this.illuminate=daylight(view)
    view.film.setLook(look)
    this.lens=new T.PerspectiveCamera(38,1,.12,240)
    this.phase=this.choice=0
    this.shots=lenses(view.b.index)
    this.shot=0
    this.portrait=new Portrait(view)
    this.gallery=new Gallery(this)
    this.el=this.gallery.el
  }
  dispose(){
    clearTimeout(this.gallery.timer)
    this.el.remove()
    this.illuminate.dispose()
    this.view.film.dispose()
  }
  setLook(index){
    const v=this.view
    if(v.lowDetail!==(index===3))v.setGraphics(index===3)
    if(index!==3)v.film.setLook(index)
    this.saveLook?.(v.film.look,v.lowDetail)
  }
  get composition(){
    return this.shots[this.shot]
  }
  get closeup(){
    return this.composition==='portrait'||this.composition==='march'
  }
  get adjustable(){
    return this.composition==='field'||this.closeup
  }
  get hold(){
    return this.active&&this.photo&&this.view.b.state==='active'
  }
  // The main loop already draws while the world is running. A frozen
  // photo only needs another frame after input or a lighting change.
  get pendingFrame(){
    return this.active && ((!this.photo&&!this.flight?.paused) || this.repaint || this.capture || this.phase!==this.choice)
  }
  open(first=false,won=null){
    const v=this.view
    if(this.active||v.b.ended&&!won)return
    this.active=true
    if(v.renderLevel)v.setGraphics(v.lowDetail)
    this.photo=!first&&!won
    this.shots=lenses(v.b.index)
    this.soldier=this.photo&&v.b.index===2&&onMarch(v)
    if(this.soldier){
      this.shots=this.shots.slice()
      this.shots.splice(-2,0,'march')
    }
    this.onResults=won
    this.victoryTime=0
    this.shot=won?this.shots.indexOf('tower'):this.photo?this.shots.indexOf('field'):0
    this.previous=this.photo?{center:v.center.clone(),zoom:v.zoom,phase:this.phase,weather:v.options.weather}:null
    if(won){
      this.phase=1
      this.arrival=performance.now()
    }
    this.exit=0
    this.choice=this.phase
    v.hud.inert=true
    document.body.classList.add('panoramic')
    this.gallery.show(first,won)
    this.setDay(Math.round(this.phase*3),true)
  }
  selectSoldier(x,y){
    if(!this.soldier||this.composition!=='field')return
    const subject=pickSoldier(this.view,x,y)
    if(!subject)return
    this.soldier=subject
    this.turn(-1)
  }
  turn(dir) {
    if(this.onResults&&dir||this.exit)return
    this.gallery.dismiss()
    const count=this.shots.length
    this.shot=(this.shot+dir+count)%count
    if(this.closeup){
      this.portrait.subject=this.composition==='march'?this.soldier:null
      this.portrait.reset()
    }
    this.gallery.refresh()
    if(this.composition==='field')this.view.move()
    if(dir&&!reduced.matches)this.el.animate([{backgroundColor:'#09191be0'},{backgroundColor:'transparent'}],390)
  }
  setDay(index,keep=false){
    if(!keep)this.choice=index/3
    for(const b of this.el.querySelectorAll('[data-day]'))b.setAttribute('aria-pressed',+b.dataset.day===index)
  }
  tour(open){
    if(!this.onResults||this.view.b.index!==2)return
    this.flight=open?{time:0,paused:reduced.matches}:null
    this.arrival=-Infinity
    this.repaint=true
    this.gallery.tour(open)
  }
  play(){
    if(!this.active)return
    if(this.exit)return this.close()
    if(this.onResults){
      const show=this.onResults
      this.onResults=null
      this.close()
      return show()
    }
    if(!this.photo && this.composition!=='field')this.view.reset()
    if(this.photo||this.adjustable||reduced.matches)return this.close()
    this.el.classList.add('flying')
    this.el.querySelector('#enter').blur()
    this.exit=performance.now()
  }
  close(){
    const v=this.view
    this.active=false
    this.flight=null
    this.exit=0
    if(v.budget.level)v.setGraphics(v.lowDetail)
    this.el.hidden=true
    this.camera=null
    this.gallery.gestures.reset()
    document.body.classList.remove('panoramic')
    v.hud.inert=false
    if(this.previous){
      v.center.copy(this.previous.center)
      v.zoom=this.previous.zoom
      this.phase=this.previous.phase
      v.options.weather=this.previous.weather
    }else if(!v.b.ended)this.phase=v.b.wave/(v.b.map.waves.length-1)
    this.previous=null
    this.soldier=this.portrait.subject=null
    this.capture=false
    v.move()
    this.resume?.()
  }
  update(now,delta){
    const v=this.view,b=v.b,dt=max(0,min(delta,.45))
    const campaign=b.wave/(b.map.waves.length-1)
    const target=this.active&&!this.exit?this.choice:campaign
    const limit=dt*(this.active?1.05:.073)
    if(this.active||!b.paused&&!b.ended)this.phase+=max(-limit,min(limit,target-this.phase))
    if(!this.active)return
    this.repaint=false
    if(this.capture||reduced.matches)this.phase=target
    if(this.onResults&&!this.flight?.paused)this.victoryTime+=dt
    // Keep the last flight and the returning village on the same clock,
    // including after a long pause at a particular lookout.
    const clock=this.onResults&&b.index===2?this.victoryTime:now*.001
    const motion=reduced.matches||this.hold||b.paused?0:clock*.115
    if(this.flight){
      const f=this.flight
      if(!f.paused)f.time+=dt
      if(f.time<=tourLength){
        this.camera=this.lens
        this.focus=flyover(v,this.lens,f.time,motion)
        this.gallery.showTime(f.time)
        return
      }
      this.tour(false)
    }
    if(this.composition==='field'){
      this.camera=v.camera
      return
    }
    if(this.closeup){
      this.camera=this.lens
      this.lens.near=.12
      this.focus=this.portrait.compose(this.lens)
      return
    }
    const a=this.exit?max(0,(now-this.exit)/1780):0
    if(a>=1)return this.close()
    const duration=b.index===2?4870:2550
    const inward=this.onResults&&!reduced.matches?max(0,1-(now-this.arrival)/duration):0
    const p=smooth(min(1,max(inward,a))),cam=this.camera=this.lens
    this.focus=frameValley(v,cam,this.shot,this.onResults,p,motion)
  }
  light(time) {
    const v=this.view
    v.heroRing.visible=!this.active
    if(v.land.falls){
      const age=this.flashAge=stormAge(time)
      v.film.uniforms.airPulse.value=reduced.matches?0:
        T.MathUtils.smoothstep(age,0,.32)*(1-T.MathUtils.smoothstep(age,.32,1.16))
    }
    if(v.land.signals&&!v.lowDetail){
      const {shots,shotCount}=v.film.uniforms
      shotCount.value=reduced.matches?0:flashes(shots.value,v.fx,time)
    }
    this.illuminate(time,this.phase)
  }
  requestStill(){
    if(this.capture||this.saving||this.exit)return
    this.capture=true
    this.gallery.notice(t('Готовим снимок…','Preparing still…'))
  }
  // Draw into a larger back buffer for a single frame, without applying
  // a CSS scale or copying the HUD. The normal view is drawn afterwards.
  still(camera){
    const v=this.view,r=v.renderer
    const old=r.getPixelRatio()
    const scale=Math.min(3.2,2400/max(v.w,v.h),Math.sqrt(3340000/(v.w*v.h)))
    const frame=this.flight?'flight-'+Math.round(this.flight.time*10):this.shot+1
    const name=['Argun-','Twin-Passes-','Last-Stand-'][v.b.index]+(v.b.index+1)+'-'+frame+'-'+['cinema','gouache','etching','light'][v.lowDetail?3:v.film.look]
    const succeed=blob=>{
      this.saving=false
      if(!blob){
        this.gallery.notice(t('Не удалось сохранить снимок','Could not save this still'))
        return
      }
      const link=document.createElement('a')
      link.href=URL.createObjectURL(blob)
      link.download=name+'.png'
      document.body.append(link)
      link.click()
      link.remove()
      setTimeout(()=>URL.revokeObjectURL(link.href),30000)
      this.gallery.notice(t('Снимок готов','Still captured')+' · '+width+' × '+height)
    }
    let width,height
    this.capture=false
    this.saving=true
    try{
      r.setDrawingBufferSize(v.w,v.h,scale)
      width=v.canvas.width
      height=v.canvas.height
      v.film.render(camera)
      v.canvas.toBlob(succeed,'image/png')
    }catch{
      succeed(null)
    }finally{
      r.setDrawingBufferSize(v.w,v.h,old)
    }
  }
}

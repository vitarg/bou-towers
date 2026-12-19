import * as T from 'three'
import {daylight} from './light.js'
import {t} from '../language.js'
import {Portrait} from './portrait.js'
import {Gallery} from './gallery.js'
import {frameValley} from './framing.js'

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
  get hold(){
    return this.active&&this.photo&&this.view.b.state==='active'
  }
  // The main loop already draws while the world is running. A frozen
  // photo only needs another frame after input or a lighting change.
  get pendingFrame(){
    return this.active && (!this.photo || this.repaint || this.capture || this.phase!==this.choice)
  }
  open(first=false,won=null){
    const v=this.view
    if(this.active||v.b.ended&&!won)return
    this.active=true
    if(v.renderLevel)v.setGraphics(v.lowDetail)
    this.photo=!first&&!won
    this.onResults=won
    this.victoryTime=0
    this.shot=this.photo?3:0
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
  turn(dir) {
    if(this.onResults&&dir||this.exit)return
    this.gallery.dismiss()
    this.shot=(this.shot+dir+5)%5
    if(this.shot===4)this.portrait.reset()
    this.gallery.refresh()
    if(this.shot===3)this.view.move()
    if(dir&&!reduced.matches)this.el.animate([{backgroundColor:'#09191be0'},{backgroundColor:'transparent'}],390)
  }
  setDay(index,keep=false){
    if(!keep)this.choice=index/3
    for(const b of this.el.querySelectorAll('[data-day]'))b.setAttribute('aria-pressed',+b.dataset.day===index)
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
    if(!this.photo && this.shot!==3)this.view.reset()
    if(this.photo||this.shot>=3||reduced.matches)return this.close()
    this.el.classList.add('flying')
    this.el.querySelector('#enter').blur()
    this.exit=performance.now()
  }
  close(){
    const v=this.view
    this.active=false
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
    if(this.onResults)this.victoryTime+=dt
    if(this.shot===3){
      this.camera=v.camera
      return
    }
    if(this.shot===4){
      this.camera=this.lens
      this.lens.near=.12
      this.focus=4.52
      return this.portrait.compose(this.lens)
    }
    const a=this.exit?max(0,(now-this.exit)/1780):0
    if(a>=1)return this.close()
    const inward=this.onResults&&!reduced.matches?max(0,1-(now-this.arrival)/2550):0
    const p=smooth(min(1,max(inward,a))),cam=this.camera=this.lens
    const motion=reduced.matches||this.hold||b.paused?0:now*.000115
    this.focus=frameValley(v,cam,this.shot,this.onResults,p,motion)
  }
  light(time) {
    this.view.heroRing.visible=!this.active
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
    const name='Argun-'+(v.b.index+1)+'-'+(this.shot+1)+'-'+['cinema','gouache','etching','light'][v.lowDetail?3:v.film.look]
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

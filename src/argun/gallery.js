import {t} from '../language.js'
import {icon} from '../icons.js'
import {Gestures} from '../gestures.js'

export const looks=()=>[
  ['sketch',t('Кино','Cinema'),t('Чёткие детали, мягкий свет и глубина резкости.','Crisp detail with soft light and depth of field.')],
  ['brush',t('Гуашь','Gouache'),t('Мягкие мазки и насыщенные цвета.','Soft brushstrokes and rich colours.')],
  ['nib',t('Гравюра','Etching'),t('Тонкий контур и штриховка в тенях.','Fine outlines and crosshatched shadows.')],
  ['double',t('Лёгкая','Low'),t('Упрощённые тени без фильтров для слабых устройств.','Simpler shadows and no filters for slower devices.')],
]
export const weatherNames=()=>[
  ['sun',t('Ясно','Clear')],
  ['rain',t('Дождь','Rain')],
  ['snow',t('Снег','Snow')],
]
const days=()=>[t('Рассвет','Dawn'),t('Полдень','Noon'),t('Закат','Sunset'),t('Сумерки','Dusk')]
const shotNames=()=>({
  tower:t('Сторожевая башня','Watchtower'),
  bridge:t('У моста','River crossing'),
  valley:t('Над долиной','Above the valley'),
  crossings:t('Два моста','Two bridges'),
  falls:t('У водопада','The falls'),
  stone:t('Каменная арка','Stone arch'),
  ford:t('У брода','The ford'),
  passes:t('Над перевалами','Above the passes'),
  field:t('Игровое поле','Battlefield'),
  portrait:t('Портрет героя','Hero portrait'),
})
const button=(id,glyph,label)=>`<button id="${id}" title="${label}" aria-label="${label}">${icon(glyph)}</button>`

// One set of controls for the opening, the mid-battle camera and the
// victory flight. The last two lenses are controlled by touch or mouse.
export class Gallery {
  constructor(director){
    this.d=director
    this.gestures=new Gestures(director.view)
    const el=this.el=document.createElement('div')
    el.id='vista'
    el.hidden=true
    document.body.append(el)
    const scene=e=>e.target===el&&!director.exit
    el.onclick=e=>{
      if(director.exit)return director.play()
      const b=e.target.closest('button')
      if(!b){
        if(el.classList.contains('clean')&&!this.dragged)this.toggleMenu()
        this.dismiss()
        return
      }
      const {id,dataset:f}=b
      if(f.select)return this.panel(b)
      this.dismiss()
      if(id==='enter')director.play()
      if(id==='snap')director.requestStill()
      if(id==='clean')this.toggleMenu()
      if(f.step)director.turn(+f.step)
      if(f.day)director.setDay(+f.day)
      if(f.weather)this.select('weather',+f.weather)
      if(f.look)this.select('look',+f.look)
      if(f.zoom)this.zoom(+f.zoom)
    }
    el.onwheel=e=>{
      if(!scene(e)||!director.adjustable)return
      e.preventDefault()
      this.dismiss()
      const delta=e.deltaMode?e.deltaY*22:e.deltaY
      director.repaint=true
      this.gestures.view.zoomBy(Math.exp(-Math.max(-160,Math.min(160,delta))*.0018),e.clientX,e.clientY)
    }
    el.onpointerdown=e=>{
      if(!scene(e)||e.button!==0)return
      this.dragged=false
      if(!director.adjustable)return
      el.setPointerCapture(e.pointerId)
      this.gestures.down(e)
    }
    el.onpointermove=e=>{
      if(this.gestures.active&&this.gestures.move(e)){
        director.repaint=true
        this.dragged=true
      }
    }
    el.onpointerup=e=>this.gestures.up(e)
    el.onpointercancel=el.onlostpointercapture=e=>this.gestures.cancel(e)
    el.onfocusout=e=>{
      if(e.relatedTarget&&!el.contains(e.relatedTarget))this.dismiss()
    }
  }
  show(first,won){
    const {d,el}=this
    const selector=(name,label,options)=>`<div class="select">
        <button data-select="${name}" title="${label}" aria-expanded="false" aria-controls="options-${name}"></button>
        <div id="options-${name}" class="choices" hidden aria-label="${label}" role="group">
          ${options.map(([glyph,text],i)=>`<button data-${name}="${i}">${icon(glyph)}${text}${icon('check')}</button>`).join('')}
        </div></div>`
    el.className=won?'celebrate':first?'opening':'photo'
    el.hidden=false
    const passes=d.view.b.index===1
    el.classList.toggle('passes',passes)
    const title=won?t('Аул<br>спасён','Village<br>saved'):
      passes?t('Два<br>перевала','Twin<br>Passes'):t('Горные<br>башни','Mountain<br>Towers')
    const enter=won?t('Итоги боя','Battle results'):first?t('Играть','Play'):t('К игре','Return')
    el.innerHTML=`
      <div class="wordmark">
        <div class="province"><span></span>${passes&&!won?t('Глава II','Chapter II'):d.view.b.map.name} &nbsp;·&nbsp; ${d.view.b.map.year}</div>
        <div class="title">${title}</div>
        <button id="enter">${icon(first||won?'start':'close')}${enter}</button>
      </div>
      <div class="controls">
        ${selector('look',t('Стиль','Style'),looks())}
        ${selector('weather',t('Погода','Weather'),weatherNames())}
        ${button('snap','download',t('Сохранить кадр без меню · PNG','Save a clean still · PNG'))}
        ${button('clean','expand',t('Скрыть или вернуть меню','Toggle menu'))}
      </div>
      <div class="timeofday" role="group" aria-label="${t('Время суток','Time of day')}">${days().map((name,i)=>`<button data-day="${i}">${name}</button>`).join('')}</div>
      <div class="shots"><button data-step="-1" aria-label="${t('Назад','Previous')}">‹</button><div aria-live="polite"></div><button data-step="1" aria-label="${t('Вперёд','Next')}">›</button></div>
      <div class="lenses">
        <button data-zoom="1" aria-label="${t('Приблизить','Zoom in')}">${icon('more')}</button>
        <button data-zoom="0" aria-label="${t('Вся карта','Fit map')}">${icon('home')}</button>
        <button data-zoom="-1" aria-label="${t('Отдалить','Zoom out')}">${icon('less')}</button>
      </div>
      <output hidden role="status"></output>`
    this.refresh()
    this.dismiss()
  }
  refresh(){
    const {d,el}=this, v=d.view
    d.repaint=true
    const choice={look:v.lowDetail?3:v.film.look,weather:v.options.weather}
    for(const [key,options] of [['look',looks()],['weather',weatherNames()]]){
      const [glyph,name]=options[choice[key]]
      const select=el.querySelector(`[data-select="${key}"]`)
      select.innerHTML=icon(glyph)+'<span>'+name+'</span>'+icon('down')
      select.setAttribute('aria-label',select.title+' · '+name)
      for(const b of el.querySelectorAll(`[data-${key}]`))b.setAttribute('aria-pressed',+b.dataset[key]===choice[key])
    }
    el.querySelector('.shots div').textContent=shotNames()[d.composition]
    el.classList.toggle('field',d.adjustable)
    this.gestures.view=d.composition==='portrait'?d.portrait:d.view
    this.gestures.reset()
  }
  panel(b){
    const next=b.getAttribute('aria-expanded')!=='true'
    this.dismiss()
    b.setAttribute('aria-expanded',next)
    b.nextElementSibling.hidden=!next
  }
  dismiss(){
    const b=this.el.querySelector('[aria-expanded="true"]')
    if(!b)return false
    b.setAttribute('aria-expanded',false)
    b.nextElementSibling.hidden=true
    if(b.parentElement.contains(document.activeElement))b.focus({preventScroll:true})
    return true
  }
  toggleMenu(){
    this.dismiss()
    const clean=this.el.classList.toggle('clean')
    const button=this.el.querySelector('#clean')
    button.setAttribute('aria-pressed',clean)
    if(clean)document.activeElement?.blur()
  }
  select(key,index){
    if(key==='look') this.d.setLook(index)
    else this.d.view.options.weather=index
    this.refresh()
  }
  zoom(dir){
    this.d.repaint=true
    const v=this.gestures.view
    if(!dir)v.reset()
    else v.zoomBy(dir>0?1.27:.785)
  }
  key(e){
    const {code,target}=e
    if(this.d.exit){
      if(['Escape','Enter','Space'].includes(code)){
        e.preventDefault()
        this.d.play()
      }
      return
    }
    if(code==='Escape'){
      if(this.dismiss())return
      if(this.el.classList.contains('clean'))this.toggleMenu()
      else this.d.play()
    }else if((code==='Space'||code==='Enter')&&target===document.body)this.d.play()
    else if(code==='ArrowLeft'||code==='ArrowRight')this.d.turn(code==='ArrowRight'?1:-1)
    else if(code==='KeyC')this.toggleMenu()
    else if(code==='KeyK')this.d.requestStill()
    else if(this.d.adjustable&&['Equal','Minus','KeyR'].includes(code))this.zoom(code==='Equal'?1:code==='Minus'?-1:0)
    else return
    e.preventDefault()
  }
  notice(text){
    const out=this.el.querySelector('output')
    out.hidden=false
    out.textContent=text
    clearTimeout(this.timer)
    this.timer=setTimeout(()=>{out.hidden=true},2750)
  }
}

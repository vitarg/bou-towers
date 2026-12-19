import {t} from '../language.js'
import {icon} from '../icons.js'
import {Gestures} from '../gestures.js'
import {tourLength} from '../stand/tour.js'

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
  river:t('Первый огонь','First fire'),
  guard:t('У заставы','The outpost'),
  ropes:t('Канатный мост','Rope bridge'),
  hearth:t('У жаровни','The brazier'),
  summit:t('Выше облаков','Above the clouds'),
  beacons:t('Цепь дозоров','The sentries'),
  highlands:t('Над рубежом','Above the line'),
  march:t('В строю','On the march'),
  field:t('Игровое поле','Battlefield'),
  portrait:t('Портрет героя','Hero portrait'),
})
const button=(id,glyph,label)=>`<button id="${id}" title="${label}" aria-label="${label}">${icon(glyph)}</button>`

// One set of controls for the opening, the mid-battle camera and the
// victory flight. Field and close-up lenses are controlled by touch or mouse.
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
      if(id==='tour')director.tour(true)
      if(id==='returnHome')director.tour(false)
      if(id==='cruise')this.cruise()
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
    el.onpointerup=e=>{
      if(this.gestures.up(e)&&!el.classList.contains('clean'))director.selectSoldier(e.clientX,e.clientY)
    }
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
    const passes=d.view.b.index===1,stand=d.view.b.index===2
    el.classList.toggle('passes',passes)
    el.classList.toggle('stand',stand)
    const province=first&&stand?t('Глава III','Chapter III'):first&&passes?t('Глава II','Chapter II'):d.view.b.map.name
    const title=won&&stand?t('Рубеж<br>удержан','Line<br>held'):
      won?t('Аул<br>спасён','Village<br>saved'):
      stand?t('Последний<br>рубеж','Last<br>Stand'):
      passes?t('Два<br>перевала','Twin<br>Passes'):t('Горные<br>башни','Mountain<br>Towers')
    const enter=won?t('Итоги боя','Battle results'):first?t('Играть','Play'):t('К игре','Return')
    el.innerHTML=`
      <div class="wordmark">
        <div class="province"><span></span>${province} &nbsp;·&nbsp; ${d.view.b.map.year}</div>
        <div class="title">${title}</div>
        <button id="enter">${icon(first||won?'start':'close')}${enter}</button>
      </div>
      <div class="controls">
        ${selector('look',t('Стиль','Style'),looks())}
        ${selector('weather',t('Погода','Weather'),weatherNames())}
        ${won&&stand?`<button id="tour">${icon('start')}${t('Облёт рубежа','Victory flight')}</button>`:''}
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
      ${won&&stand?`<div class="timeline" hidden>
        <button id="cruise"></button>
        <input type="range" min="0" max="${tourLength}" step="0.1" value="0" aria-label="${t('Момент полёта','Flight position')}">
        <time></time>
        ${button('returnHome','close',t('Вернуться к аулу','Return to the village'))}
      </div>`:''}
      <output hidden role="status"></output>`
    this.timeline=el.querySelector('.timeline')
    this.scrub=this.timeline?.querySelector('input')
    this.clock=this.timeline?.querySelector('time')
    if(this.scrub)this.scrub.oninput=()=>this.cruise(this.scrub.valueAsNumber)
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
    this.gestures.view=d.closeup?d.portrait:d.view
    this.gestures.reset()
  }
  tour(open){
    this.el.classList.toggle('photo',open)
    this.el.classList.add('landed')
    this.timeline.hidden=!open
    this.el.querySelector('#tour').hidden=open
    if(open)this.showTime(0)
    if(!this.el.classList.contains('clean')){
      this.el.querySelector(open?'#cruise':'#tour').focus({preventScroll:true})
    }
  }
  cruise(time){
    const flight=this.d.flight
    if(!flight)return
    if(time!==undefined){
      flight.time=Math.max(0,Math.min(time,tourLength))
      flight.paused=true
    }else{
      flight.paused=!flight.paused
      if(!flight.paused&&flight.time>=tourLength)flight.time=0
    }
    this.showTime(flight.time)
    this.d.repaint=true
  }
  showTime(seconds){
    const value=String(Math.round(seconds*10)/10)
    if(this.scrub.value!==value)this.scrub.value=value
    const stamp='0:'+String(Math.floor(seconds)).padStart(2,'0')
    if(this.clock.textContent!==stamp){
      this.clock.textContent=stamp
      this.scrub.setAttribute('aria-valuetext',stamp+' / 0:'+tourLength)
    }
    const paused=this.d.flight.paused, button=this.timeline.querySelector('#cruise')
    const label=paused?t('Продолжить полёт','Continue flight'):t('Остановить камеру','Pause flight')
    if(button.title!==label){
      button.innerHTML=icon(paused?'start':'pause')
      button.setAttribute('aria-label',label)
      button.title=label
    }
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
      else if(this.d.flight)this.d.tour(false)
      else this.d.play()
    }else if(this.d.flight&&code==='Space'&&target.tagName!=='BUTTON')this.cruise()
    else if(this.d.flight&&['ArrowLeft','ArrowRight'].includes(code)){
      if(target===this.scrub)return
      this.cruise(this.d.flight.time+(code==='ArrowRight'?1:-1))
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

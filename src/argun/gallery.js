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
  yard:t('Во дворе','In the courtyard'),
  bridge:t('У моста','River crossing'),
  water:t('Над водой','Waterline'),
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
      if(id==='replay')director.review(true)
      if(id==='returnPhoto'||id==='returnHome'){
        if(director.replay)director.review(false)
        else director.tour(false)
      }
      if(id==='cruise')this.cruise()
      if(id==='moment'){
        if(director.action.gun)director.action.holdGun=this.momentTime===director.replay.muzzle
        this.cruise(this.momentTime)
      }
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
      const select=e.target.closest('.select')
      if(select&&e.relatedTarget&&!select.contains(e.relatedTarget))this.dismiss()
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
        ${d.clip?`<button id="replay" title="${t('Посмотреть атаку в замедлении · V','Watch the attack in slow motion · V')}">${icon('redo')}${t('Повтор','Replay')}</button>
        <button id="moment" hidden></button>`:''}
      </div>
      <div class="controls">
        ${selector('look',t('Стиль','Style'),looks())}
        ${selector('weather',t('Погода','Weather'),weatherNames())}
        ${won&&stand?`<button id="tour">${icon('start')}${t('Облёт рубежа','Victory flight')}</button>`:''}
        ${button('snap','download',t('Сохранить кадр без меню · PNG · K','Save a clean still · PNG · K'))}
        ${button('clean','expand',t('Скрыть или вернуть меню · C','Toggle menu · C'))}
      </div>
      <div class="timeofday" role="group" aria-label="${t('Время суток','Time of day')}">${days().map((name,i)=>`<button data-day="${i}">${name}</button>`).join('')}</div>
      <div class="shots" role="group" aria-label="${t('Ракурс','Camera angle')}">
        <button data-step="-1" aria-label="${t('Предыдущий ракурс','Previous angle')}" aria-keyshortcuts="ArrowLeft">${icon('down')}</button>
        <div aria-live="polite" aria-atomic="true"><strong></strong><span></span></div>
        <button data-step="1" aria-label="${t('Следующий ракурс','Next angle')}" aria-keyshortcuts="ArrowRight">${icon('down')}</button>
      </div>
      <div class="lenses">
        <button data-zoom="1" aria-label="${t('Приблизить','Zoom in')}">${icon('more')}</button>
        <button data-zoom="0" aria-label="${t('Вся карта','Fit map')}">${icon('home')}</button>
        <button data-zoom="-1" aria-label="${t('Отдалить','Zoom out')}">${icon('less')}</button>
      </div>
      ${d.clip||won&&stand?`<div class="timeline" hidden>
        <button id="cruise"></button>
        <span hidden>¼×</span>
        <input type="range" min="0" value="0">
        <time></time>
        ${won?button('returnHome','close',t('Вернуться к аулу','Return to the village')):button('returnPhoto','close',t('Вернуться к фото','Return to photo'))}
      </div>`:''}
      <output hidden role="status"></output>`
    this.moment=el.querySelector('#moment')
    this.momentTime=null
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
    el.querySelector('.shots strong').textContent=shotNames()[d.composition]
    el.querySelector('.shots span').textContent=`${d.shot+1} / ${d.shots.length}`
    el.classList.toggle('field',d.adjustable)
    el.querySelector('[data-zoom="0"]').setAttribute('aria-label',d.closeup?t('Вернуть ракурс','Reset camera'):t('Вся карта','Fit map'))
    this.gestures.view=d.action??(d.closeup?d.portrait:d.view)
    this.gestures.reset()
  }
  review(open){
    this.el.classList.toggle('review',open)
    this.refresh()
    this.transport(open,'#replay')
  }
  tour(open){
    this.transport(open,'#tour')
  }
  transport(open,back){
    const {el,timeline,scrub,d}=this
    if(d.onResults){
      el.classList.toggle('photo',open)
      el.classList.add('landed')
    }
    timeline.hidden=!open
    if(this.moment)this.moment.hidden=!open||d.replay?.impact===undefined
    for(const button of el.querySelectorAll('#tour,#replay'))button.hidden=open
    if(open){
      const r=d.replay
      timeline.querySelector('span').hidden=!r
      scrub.max=r?r.duration:tourLength
      scrub.step=r?.01:.1
      scrub.setAttribute('aria-label',r?t('Момент боя','Battle position'):t('Момент полёта','Flight position'))
      this.clock.textContent=''
      this.showTime(0)
    }
    if(!el.classList.contains('clean'))el.querySelector(open?'#cruise':back).focus({preventScroll:true})
  }
  cruise(time){
    const clip=this.d.replay??this.d.flight
    if(!clip)return
    const end=clip.duration??tourLength
    if(time!==undefined){
      this.d.view.film.temporal.reset()
      clip.time=Math.max(0,Math.min(time,end))
      clip.paused=true
    }else{
      clip.paused=!clip.paused
      if(!clip.paused&&clip.time>=end)clip.time=0
    }
    if(this.d.replay&&clip.paused)this.d.view.options.replaySound?.()
    this.showTime(clip.time)
    this.d.repaint=true
  }
  showTime(seconds){
    const replay=this.d.replay
    const value=replay?seconds.toFixed(2):String(Math.round(seconds*10)/10)
    if(this.scrub.valueAsNumber!==Number(value))this.scrub.value=value
    const stamp=replay?value.replace('.',t(',','.'))+t(' с',' s'):'0:'+String(Math.floor(seconds)).padStart(2,'0')
    if(this.clock.textContent!==stamp){
      this.clock.textContent=stamp
      const end=replay?replay.duration.toFixed(2).replace('.',t(',','.'))+t(' с',' s'):'0:'+tourLength
      this.scrub.setAttribute('aria-valuetext',stamp+t(' из ',' of ')+end)
    }
    if(replay&&replay.impact!==undefined){
      const onHit=replay.paused&&!this.d.action.holdGun&&Math.abs(seconds-replay.impact)<.006
      const time=onHit?replay.muzzle??0:replay.impact
      if(this.momentTime!==time){
        this.momentTime=time
        const back=replay.muzzle===undefined?t('В начало','Start'):t('К выстрелу','Shot')
        this.moment.innerHTML=onHit?icon('redo')+back:icon('locate')+t('К удару','Impact')
      }
    }
    const paused=(replay??this.d.flight).paused, button=this.timeline.querySelector('#cruise')
    const label=replay
      ?paused?t('Смотреть повтор','Play replay'):t('Остановить повтор','Pause replay')
      :paused?t('Продолжить полёт','Continue flight'):t('Остановить камеру','Pause flight')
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
    const select=target.closest?.('.select')
    if(select&&(code==='ArrowDown'||code==='ArrowUp')){
      const trigger=select.querySelector('[data-select]')
      if(trigger.getAttribute('aria-expanded')!=='true')this.panel(trigger)
      const options=trigger.nextElementSibling
      if(target===trigger)(options.querySelector('[aria-pressed=true]')??options.firstElementChild).focus()
      else if(code==='ArrowDown')(target.nextElementSibling??options.firstElementChild).focus()
      else (target.previousElementSibling??options.lastElementChild).focus()
    }else if(code==='Escape'){
      if(this.dismiss())return e.preventDefault()
      if(this.el.classList.contains('clean'))this.toggleMenu()
      else if(this.d.replay)this.d.review(false)
      else if(this.d.flight)this.d.tour(false)
      else this.d.play()
    }else if((this.d.replay||this.d.flight)&&code==='Space'&&target.tagName!=='BUTTON')this.cruise()
    else if((this.d.replay||this.d.flight)&&['ArrowLeft','ArrowRight'].includes(code)){
      if(target===this.scrub)return
      const step=this.d.replay?.04:1
      this.cruise((this.d.replay??this.d.flight).time+(code==='ArrowRight'?step:-step))
    }else if((code==='Space'||code==='Enter')&&target===document.body)this.d.play()
    else if(code==='ArrowLeft'||code==='ArrowRight')this.d.turn(code==='ArrowRight'?1:-1)
    else if(code==='KeyV'&&this.d.clip)this.d.review(!this.d.replay)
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

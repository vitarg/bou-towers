import { icon } from '../icons.js'
import { t } from '../language.js'
import { step } from '../battle.js'
import { AulBattle, waves } from './battle.js'
import { nearestSite, onTrail } from './map.js'
import { createInput } from './input.js'
import { createField } from './field.js'
import './game.css'

const button=(id,art,key='')=>`<button data-aul="${id}">${icon(art)}<span></span>${key?'<kbd>'+key+'</kbd>':''}</button>`
const layout=`
  <div class="aul-top">
    <div class="aul-status">
      <strong data-phase></strong>
      <span>${icon('coin')}<b data-gold></b></span>
      <span>${icon('crest')}<b data-health></b></span>
    </div>
    ${button('pause','pause')}
  </div>
  <div class="aul-intel">
    ${button('intel','swords')}
    <div data-scouts hidden></div>
  </div>
  <div class="aul-tip" role="status"></div>
  <div class="aul-ride"><kbd>W A S D</kbd><span></span><kbd>Shift</kbd><span></span></div>
  <div data-aul="stick"><i></i></div>
  <div class="aul-actions">
    ${button('order','flag','R')}
    ${button('buy','tools','E')}
    ${button('night','start','Space')}
  </div>
  <div class="aul-veil" hidden>
    <section role="dialog" aria-labelledby="aul-caption">
      <small></small><h2 id="aul-caption"></h2>
      <div class="aul-report"></div>
      ${button('resume','start')}
      ${button('retry','redo')}
      ${button('menu','menu')}
    </section>
  </div>`

export function createAul(view,leader,knife,audio,exit) {
  const root=document.createElement('div')
  root.id='aul'
  root.innerHTML=layout
  root.hidden=true
  document.body.append(root)
  const find=s=>root.querySelector(s)
  const buttons=Object.fromEntries([...root.querySelectorAll('button')].map(b=>[b.dataset.aul,b]))
  const {order,buy,night,intel}=buttons
  const report=find('.aul-report'), veil=find('.aul-veil'), scouts=find('[data-scouts]')
  const price=find('[data-gold]'), health=find('[data-health]'), phase=find('[data-phase]')
  const tip=find('.aul-tip')
  const write=(node,text)=>{if(node.textContent!==String(text))node.textContent=text}
  const label=(btn,text)=>write(btn.querySelector('span'),text)
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  let game,field,elapsed=0,paused=false,hoof=0,lastPhase,notice='',until=0
  let lastFrame,issuedOrder=false
  const ended=()=>game.phase==='morning' || game.phase==='lost'
  const playing=()=>!root.hidden && !paused && !ended()
  const controls=createInput(root,()=>game,pause,playing)

  function showTip(text) {
    notice=text
    until=game.time+2.2
  }
  function event(type,source,target) {
    const pan=source?Math.max(-1,Math.min(1,(source.x-game.hero.x)/10)):0
    if(type==='shot' || type==='hit') field.strike(type,source,target,game.time)
    if(type==='ruin') showTip(t('Потеряно · ','Lost · ')+names()[source.kind])
    if(type==='built') showTip(t('Готово · ','Built · ')+names()[source.kind])
    const sound={shot:'rifle',hit:'shield',ruin:'leak',built:'buy',dawn:'clear',lost:'lose',wound:'land'}
    if(sound[type])audio.play(sound[type],pan)
  }
  function start() {
    game=new AulBattle(event)
    elapsed=hoof=until=0
    issuedOrder=false
    lastPhase=null
    field??=createField(view,leader,knife,game.sites)
    field.reset(game.hero)
    pause(false)
  }
  function open() {
    root.hidden=false
    document.body.classList.add('defending')
    controls.reset()
    scouts.hidden=true
    buttons.pause.setAttribute('aria-label',t('Пауза','Pause'))
    const riding=root.querySelectorAll('.aul-ride span')
    write(riding[0],t('Ехать','Ride'))
    write(riding[1],t('Галоп','Gallop'))
    label(night,t('Начать ночь','Start night'))
    write(night.querySelector('kbd'),t('Пробел','Space'))
    label(buttons.resume,t('Продолжить','Resume'))
    label(buttons.retry,t('Сыграть снова','Play again'))
    label(buttons.menu,t('Главное меню','Main menu'))
    if(!game || ended())start()
    else pause(paused)
  }

  function pause(value=true) {
    controls.reset()
    lastFrame=null
    paused=value && !ended()
    audio.setPaused(paused)
    veil.hidden=!paused && !ended()
    for (const child of root.children) if(child!==veil)child.inert=!veil.hidden
    if(veil.hidden)return
    const lost=game.phase==='lost'
    buttons.resume.hidden=!paused
    buttons.retry.hidden=paused
    write(find('.aul-veil small'),t('Ореховый склон','Walnut slope'))
    write(find('#aul-caption'),paused?t('Пауза','Paused'):lost?t('Башня пала','The tower fell'):t('Второе утро','Second morning'))
    if(paused)report.textContent=t('Вернуться к партии можно в этой вкладке.','You can resume this run in this tab.')
    else if(lost)report.textContent=t('Первая ночь. Пехота прошла от Брода к родовой башне.','Night one. Infantry broke through from the Ford.')
    else {
      const {yard,houses,mill,total}=game.income
      const built=game.sites.some(s=>s.kind==='mill' && s.built)
      const row=(text,n)=>`<div>${text}<b>+${n}</b></div>`
      report.innerHTML=`<p>${t('Аул устоял. Жители починили здания.','The village held. Repairs are complete.')}</p>
        ${row(t('Двор','Courtyard'),yard)}${row(t('Дома','Houses'),houses[0]+houses[1])}
        ${built?row(mill?t('Мельница','Mill'):t('Мельница · сломано колесо','Mill · broken wheel'),mill):''}
        <div>${t('Доход','Income')} +${total}<b>${icon('coin')} ${game.gold}</b></div>
        <p>${t('Первые сутки пройдены. Попробуй другую расстановку.','First day complete. Try a different defense.')}</p>`
    }
  }
  buttons.retry.onclick=start
  night.onclick=()=>{
    if(game.phase==='day')showTip(t('Удерживай «Начать ночь» одну секунду','Hold Start night for one second'))
  }
  buttons.pause.onclick=()=>pause()
  buttons.resume.onclick=()=>pause(false)
  buttons.menu.onclick=()=>{
    controls.reset()
    root.hidden=true
    document.body.classList.remove('defending')
    audio.setPaused(true)
    exit()
  }
  window.addEventListener('keydown',e=>{
    if(!root.hidden && paused && !e.defaultPrevented && !e.repeat && (e.code==='KeyP' || e.code==='Escape')){
      e.preventDefault()
      pause(false)
    }
  })
  intel.onclick=()=>{
    scouts.hidden=!scouts.hidden
    intel.blur()
    scouts.textContent=waves.map(({at,count})=>t(`${at} с · ${count} пеших`,`${at}s · ${count} infantry`)).join('  /  ')
  }

  function names(){
    return {gate:t('Ворота','Gate'),tower:t('Башня','Tower'),mill:t('Мельница','Mill'),house:t('Дом','House'),home:t('Родовая башня','Clan tower')}
  }
  function update(site) {
    const {hero,following,phaseTime}=game
    const day=game.phase==='day', battle=game.phase==='night'
    if(lastPhase!==game.phase){
      lastPhase=game.phase
      scouts.hidden=true
      controls.reset()
      buy.querySelector('svg').outerHTML=icon(battle?'locate':'tools')
      if(game.phase==='dusk')audio.play('wave')
      if(ended())pause(false)
    }
    write(price,game.gold)
    write(health,game.home.hp)
    const title={day:t('День 1','Day 1'),dusk:t('Сумерки','Dusk'),night:t('Ночь 1','Night 1'),
      dawn:t('Рассвет','Dawn'),morning:t('День 2','Day 2'),lost:t('Ночь 1','Night 1')}
    write(phase,title[game.phase])
    const next=waves.find(w=>w.at>phaseTime)
    const total=waves.reduce((n,w)=>n+w.count,0)
    const remaining=total-game.spawned+game.enemies.length
    intel.parentElement.hidden=!day && !battle
    label(intel,t('Брод · ','Ford · ')+(day?t(`${total} пеших`,`${total} infantry`):
      next?t(`ещё ${next.count} через ${Math.ceil(next.at-phaseTime)} с`,`${next.count} more in ${Math.ceil(next.at-phaseTime)}s`):t(`осталось ${remaining}`,`${remaining} left`)))
    night.hidden=!day
    buy.hidden=day?!site:!battle
    order.hidden=(!day&&!battle) || !game.guards.some(g=>g.hp)
    order.disabled=!game.canCommand()
    if(following)issuedOrder=true
    label(order,following?t('Держать здесь','Hold here'):t('За мной','Follow me'))
    let hint=''
    if(day && site){
      const need=site.price-game.gold
      buy.disabled=need>0
      label(buy,names()[site.kind]+' · '+site.price)
      hint=need>0?t(`Не хватает монет · ${need}`,`Need ${need} more coins`):
        t('Удерживай для постройки','Hold to build')+' · '+({
          mill:t('+2 утром','+2 at dawn'),tower:t('прикроет ворота','covers the gate'),gate:t('задержит врагов','blocks attackers')
        })[site.kind]
    }else if(battle){
      buy.disabled=!!hero.cooldown || !game.target
      label(buy,hero.cooldown?t(`${Math.ceil(hero.cooldown)} с`,`${Math.ceil(hero.cooldown)}s`):t('Выстрел','Fire'))
    }
    if(day && !hint) {
      if(following && onTrail(hero))hint=t('Отряд идёт через двор','The squad takes the courtyard path')
      else if(game.gold===6) hint=hero.z<3.9?t('К Броду ведёт нижняя дорога','Take the lower road to the Ford'):t('Подъедь к месту с монетой','Ride up to a coin marker')
      else if(following) hint=t('Оставь отряд у ворот','Station the squad at the gate')
      else if(!issuedOrder && game.canCommand()) hint=t('Позови отряд кнопкой со знаменем','Use the flag to call your squad')
      else hint=t('Удерживай «Начать ночь», когда будешь готов','Hold Start night when ready')
    }
    if(game.phase==='dusk')hint=t('Пехота идёт от Брода','Infantry approaching the Ford')
    if(game.phase==='dawn')hint=t(`Возвращаемся во двор · доход +${game.income.total}`,`Returning home · income +${game.income.total}`)
    else if(hero.wounded)hint=t(`Перевязка · ${Math.ceil(hero.wounded)} с`,`Recovering · ${Math.ceil(hero.wounded)}s`)
    else if(game.time<until && (battle || day && !site))hint=notice
    if(controls.holding==='night')hint=t('Удерживай до заката','Hold until sunset')
    tip.hidden=!hint
    write(tip,hint)
    for (const b of [night,buy]) b.style.setProperty('--hold',(controls.holding===b.dataset.aul?controls.progress*100:0)+'%')
  }

  function frame(dt) {
    if(!playing() && lastFrame===game.time)return
    if(playing()){
      elapsed+=Math.max(0,dt)
      while(elapsed>=step) {controls.tick();elapsed-=step}
      const {hero,time}=game
      if(hero.speed && time>=hoof){
        audio.play('hoof-earth')
        hoof=time+(hero.speed>4?.18:.26)
      }
      audio.setLandscape(0,Math.abs(7-hero.z),.14)
    }
    const site=game.phase==='day'?nearestSite(game):null
    update(site)
    field.draw(game,site,paused?0:dt,reduced.matches)
    lastFrame=game.time
  }

  window.addEventListener('resize',()=>{lastFrame=null})
  view.canvas.addEventListener('webglcontextrestored',()=>{lastFrame=null})
  return {open,frame,pause,get active(){return !root.hidden},get canResume(){return !!game && !ended()}}
}

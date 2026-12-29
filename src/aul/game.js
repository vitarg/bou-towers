import { icon } from '../icons.js'
import { t } from '../language.js'
import { step } from '../battle.js'
import { AulBattle, waves } from './battle.js'
import { income, nearestSite, onTrail } from './map.js'
import { createMotion } from './motion.js'
import { createInput } from './input.js'
import { createField } from './field.js'
import { listenAul, playAul } from './sound.js'
import './game.css'

const button=(id,art,style='',key='')=>`<button data-aul="${id}" class="${style}">${icon(art)}<span></span>${key?'<kbd>'+key+'</kbd>':''}</button>`
const layout=`
  <div class="aul-top">
    <div class="aul-status plate banded">
      <strong data-phase></strong>
      <span>${icon('coin')}<b data-gold></b><small data-income></small></span>
      <span>${icon('crest')}<b data-health></b></span>
    </div>
    <div class="aul-intel">
      <button data-aul="intel" class="minor" aria-controls="aul-scouts" aria-expanded="false">
        ${icon('swords')}<span></span>${icon('down')}
      </button>
      <div id="aul-scouts" data-scouts hidden></div>
    </div>
    <div class="aul-view plate">${button('camera','expand','','V')}${button('pause','pause')}</div>
  </div>
  <div class="aul-controls">
    <div class="aul-ride"><kbd>W A S D</kbd><span></span><kbd>Shift</kbd><span></span></div>
    <div class="aul-aim"><kbd>Q</kbd><span></span><kbd>Shift</kbd><span></span></div>
    <div data-aul="stick"><i></i></div>
    <div class="aul-tip" role="status"></div>
    <div class="aul-actions">
      ${button('order','flag','minor','R')}
      ${button('buy','tools','minor','E')}
      <button data-aul="night" class="primary">
        ${icon('hourglass')}<span><b></b><small></small></span><kbd></kbd>
      </button>
    </div>
  </div>
  <div class="aul-veil" hidden>
    <section class="plate" role="dialog" aria-modal="true" aria-labelledby="aul-caption">
      <small></small><h2 id="aul-caption"></h2>
      <div class="aul-report"></div>
      ${button('resume','start','primary')}
      ${button('retry','redo','primary')}
      ${button('menu','menu','minor')}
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
  const forecast=find('[data-income]')
  const motion=createMotion()
  const lane=id=>id==='ford'?t('Брод','Ford'):t('Перевал','Pass')
  const count=path=>waves.reduce((n,w)=>n+(w.lane===path?w.count:0),0)
  const ford=count('ford'), pass=count('pass')
  const tip=find('.aul-tip')
  const write=(node,text)=>{if(node.textContent!==String(text))node.textContent=text}
  const hide=(node,value)=>{if(node.hidden!==value)node.hidden=value}
  const label=(btn,text)=>write(btn.querySelector('span'),text)
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  const touch=matchMedia('(pointer:coarse)')
  let game,field,elapsed=0,paused=false,lastPhase,notice='',until=0
  let lastFrame,issuedOrder=false
  const ended=()=>game.phase==='morning' || game.phase==='lost'
  const playing=()=>!root.hidden && !paused && !ended()
  const controls=createInput(root,()=>game,togglePause,playing,changeCamera)
  const aim=find('.aul-aim')

  function cameraLabel(wide){
    buttons.camera.setAttribute('aria-pressed',String(wide))
    const text=wide?t('Следить за всадником','Follow rider'):t('Обзор дорог','View both roads')
    buttons.camera.setAttribute('aria-label',text)
    buttons.camera.title=text
  }
  function changeCamera(){
    if(!playing())return
    audio.play('click')
    cameraLabel(field.toggle())
  }
  buttons.camera.onclick=changeCamera
  root.addEventListener('wheel',e=>{
    if(!playing() || e.ctrlKey || e.metaKey)return
    e.preventDefault()
    field.wheel(e.deltaMode?e.deltaY*22:e.deltaY)
    cameraLabel(false)
  },{passive:false})
  root.addEventListener('pointerdown',e=>{
    if(e.button!==0 || e.target!==root || !playing() || game.phase!=='night')return
    game.designate(field.pick(e.clientX,e.clientY))
  })

  function showTip(text) {
    notice=text
    until=game.time+2.2
  }
  function event(type,source,target) {
    if(type==='shot' || type==='hit' || type==='charge')
      field.strike(type,source,target,game.time,game.guards.includes(target))
    if(type==='ruin' || type==='built')field.strike(type,source,source,game.time)
    if(type==='ruin' && source!==game.home) showTip(lane(source.lane)+' · '+t('Потеряно · ','Lost · ')+names()[source.kind])
    if(type==='built') {
      if(source.upgraded && source.kind==='gate')showTip(t('Ворота укреплены · 150 прочности','Gate reinforced · 150 durability'))
      else showTip(t('Готово · ','Built · ')+(source.upgraded?upgrade(source):names()[source.kind]))
    }
    playAul(audio,field.pan,type,source,target)
  }
  function start() {
    game=new AulBattle(event)
    elapsed=until=0
    issuedOrder=false
    lastPhase=null
    field??=createField(view,leader,knife,game.sites,audio)
    field.reset()
    cameraLabel(false)
    pause(false)
  }
  function open() {
    view.film?.release()
    root.hidden=false
    document.body.classList.add('defending')
    controls.reset()
    showScouts(false)
    buttons.pause.title=t('Пауза','Pause')
    buttons.pause.setAttribute('aria-label',buttons.pause.title)
    intel.title=t('Порядок атак','Attack schedule')
    const riding=root.querySelectorAll('.aul-ride span')
    write(riding[0],t('Ехать','Ride'))
    write(riding[1],t('Галоп','Gallop'))
    const combat=aim.querySelectorAll('span')
    write(combat[0],t('Смена цели','Switch target'))
    write(combat[1],t('Удар с разгона','Charge'))
    cameraLabel(buttons.camera.getAttribute('aria-pressed')==='true')
    write(night.querySelector('b'),t('Начать ночь','Start night'))
    write(night.querySelector('small'),t('Удерживай 1 с','Hold for 1s'))
    price.parentElement.title=t('Монеты','Coins')
    health.parentElement.title=t('Прочность родовой башни','Clan tower durability')
    forecast.title=t('Утром, если все здания уцелеют','Dawn income if all buildings survive')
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
    const wasOpen=!veil.hidden
    veil.hidden=!paused && !ended()
    for (const child of root.children) if(child!==veil)child.inert=!veil.hidden
    if(veil.hidden){
      if(wasOpen)buttons.pause.focus({preventScroll:true})
      return
    }
    const lost=game.phase==='lost'
    buttons.resume.hidden=!paused
    buttons.retry.hidden=paused
    write(find('.aul-veil small'),t('Ореховый склон','Walnut slope'))
    write(find('#aul-caption'),paused?t('Пауза','Paused'):lost?t('Башня пала','The tower fell'):t('Второе утро','Second morning'))
    if(paused)report.textContent=t('Вернуться к партии можно в этой вкладке.','You can resume this run in this tab.')
    else if(lost)report.textContent=t('Последний удар нанёс отряд с дороги «','The final blow came from the ')+lane(game.lastLane)+
      t('». Оставь пехоту на одной дороге и прикрой вторую верхом.','. Leave your squad on one road and ride to defend the other.')
    else {
      const {yard,houses,mill,total}=game.income
      const built=game.sites.some(s=>s.kind==='mill' && s.built)
      const row=(text,n)=>`<div>${text}<b>+${n}</b></div>`
      const ruins=game.losses.map(id=>game.sites.find(s=>s.id===id))
      const repaired=ruins.length?t('Починили к утру','Repaired at dawn')+' · '+
        ruins.map(s=>names()[s.kind]+' ('+lane(s.lane)+')').join(', '):t('Все здания уцелели','Every building survived')
      report.innerHTML=`<p>${t('Родовая башня','Clan tower')} · ${game.homeHp} / ${game.home.maxHp}</p>
        ${row(t('Двор','Courtyard'),yard)}${row(t('Дом на Перевале','Pass house'),houses[0])}${row(t('Дом у Брода','Ford house'),houses[1])}
        ${built?row(mill?t('Мельница','Mill'):t('Мельница · сломано колесо','Mill · broken wheel'),mill):''}
        <div>${t('Доход','Income')} +${total}<b>${icon('coin')} ${game.gold}</b></div>
        <p>${repaired}</p>`
    }
    const primary=paused?buttons.resume:buttons.retry
    primary.focus({preventScroll:true})
  }
  function togglePause() {
    audio.play('click')
    pause(!paused)
  }
  buttons.retry.onclick=()=>{
    audio.play('click')
    start()
  }
  night.onclick=()=>{
    if(game.phase==='day')showTip(t('Удерживай «Начать ночь» одну секунду','Hold Start night for one second'))
  }
  buttons.pause.onclick=buttons.resume.onclick=togglePause
  buttons.menu.onclick=()=>{
    audio.play('click')
    controls.reset()
    field.release()
    root.hidden=true
    document.body.classList.remove('defending')
    audio.setPaused(true)
    audio.setFalls()
    exit()
  }
  window.addEventListener('keydown',e=>{
    if(!root.hidden && paused && !e.defaultPrevented && !e.repeat && (e.code==='KeyP' || e.code==='Escape')){
      e.preventDefault()
      togglePause()
    }
  })
  function showScouts(open){
    scouts.hidden=!open
    intel.setAttribute('aria-expanded',String(open))
    if(!open)return
    scouts.innerHTML=waves.map(({at,lane:id,count,heavy})=>
      `<div><b>${at}${t(' с','s')}</b><strong>${lane(id)}</strong><span>${heavy?heavy+t(' тяж. + ',' heavy + '):''}${count-heavy} ${t('пеш.','foot')}</span></div>`).join('')
  }
  intel.onclick=()=>{
    audio.play('click')
    showScouts(scouts.hidden)
  }

  function names(){
    return {gate:t('Ворота','Gate'),tower:t('Башня','Tower'),mill:t('Мельница','Mill'),house:t('Дом','House'),home:t('Родовая башня','Clan tower')}
  }
  function upgrade(site){
    return site.kind==='gate'?t('Укрепить ворота','Fortify gate'):t('Второй этаж','Upper floor')
  }
  function update(site) {
    const {hero,following,phaseTime}=game
    const day=game.phase==='day', battle=game.phase==='night'
    if(lastPhase!==game.phase){
      lastPhase=game.phase
      showScouts(false)
      controls.cancelHold()
      aim.hidden=!battle
      buy.querySelector('svg').outerHTML=icon(battle?'locate':'tools')
      if(game.phase==='dusk')audio.play('wave')
      if(ended())pause(false)
    }
    write(price,game.gold)
    hide(forecast,!day && !battle)
    if(!forecast.hidden)write(forecast,'+'+game.sites.reduce((n,s)=>n+income(s),0))
    write(health,game.home.hp)
    health.classList.toggle('under-attack',battle && game.time-game.home.lastHit<2)
    const title={day:t('День 1','Day 1'),dusk:t('Сумерки','Dusk'),night:t('Ночь 1','Night 1'),
      dawn:t('Рассвет','Dawn'),morning:t('День 2','Day 2'),lost:t('Ночь 1','Night 1')}
    write(phase,title[game.phase])
    const next=waves.find(w=>w.at>phaseTime)
    const remaining=ford+pass-game.spawned+game.enemies.length
    hide(intel.parentElement,!day && !battle)
    label(intel,day?`${lane('ford')} ${ford}  ·  ${lane('pass')} ${pass}`:
      next?lane(next.lane)+' · '+next.count+' '+t(`через ${Math.ceil(next.at-phaseTime)} с`,`in ${Math.ceil(next.at-phaseTime)}s`):
      t(`Осталось врагов · ${remaining}`,`Enemies left · ${remaining}`))
    hide(night,!day)
    hide(buy,day?!site:!battle)
    hide(order,(!day&&!battle) || !game.guards.some(g=>g.hp))
    const command=game.canCommand()
    if(order.disabled===command)order.disabled=!command
    if(following)issuedOrder=true
    label(order,following?t('Держать здесь','Hold here'):
      command||hero.wounded?t('За мной','Follow me'):t('Подъедь к отряду','Ride to squad'))
    let hint=''
    if(day && site){
      const need=site.price-game.gold
      if(buy.disabled!==(need>0))buy.disabled=need>0
      label(buy,(site.built?upgrade(site):names()[site.kind])+' · '+site.price)
      const benefit={
        mill:t('+2 утром','+2 at dawn'),tower:t('Прикрывает ворота','Covers the gate'),
        gate:site.built?t('Прочность 80 → 150','Durability 80 → 150'):t('Задержат врагов','Blocks attackers'),
        house:t('Утром +1 → +2','Dawn +1 → +2'),
      }[site.kind]
      hint=benefit+' · '+(need>0?t(`Не хватает монет · ${need}`,`Need ${need} more coins`):t('Удерживай для покупки','Hold to buy'))
    }else if(battle){
      const ready=!hero.cooldown && !!game.target
      if(buy.disabled===ready)buy.disabled=!ready
      label(buy,hero.cooldown?t(`${Math.ceil(hero.cooldown)} с`,`${Math.ceil(hero.cooldown)}s`):t('Выстрел','Fire'))
    }
    if(day && !hint) {
      if(following && onTrail(hero))hint=t('Отряд идёт через двор','The squad takes the courtyard path')
      else if(game.gold===6 && !issuedOrder && game.canCommand()) hint=t('Нажми «За мной» и езжай вниз к Броду','Choose “Follow me” and ride down to the Ford')
      else if(game.gold===6) hint=hero.z<3.9?t('Первый удар снизу, у Брода','First attack at the lower Ford'):t('Подъедь к месту с монетой','Ride up to a coin marker')
      else if(following) hint=t('Оставь отряд у ворот','Station the squad at the gate')
      else if(!issuedOrder && game.canCommand()) hint=t('Позови отряд кнопкой со знаменем','Use the flag to call your squad')
      else hint=t('Удерживай «Начать ночь», когда будешь готов','Hold Start night when ready')
    }
    if(game.phase==='dusk')hint=t('Первый удар у Брода. Затем на Перевале','Ford first, then the Pass')
    if(battle && phaseTime<4 && !game.mark)hint=t('Нажми на врага, чтобы выбрать цель','Tap an enemy to mark your target')
    if(battle && touch.matches && phaseTime>=4 && phaseTime<8 && !hero.run)
      hint=t('Для удара с разгона веди стик до края в сторону врага','Push the stick to the edge towards an enemy to charge')
    if(battle && game.mark && game.mark!==game.target)hint=t('Подъедь ближе к отмеченной цели','Ride closer to your marked target')
    if(battle && Math.abs(hero.x)<2 && Math.abs(hero.z)>3.9){
      const other=hero.z>0?'pass':'ford'
      const breakthrough=game.enemies.some(e=>e.lane===other && e.x<5)
      if(breakthrough && !game.enemies.some(e=>e.lane!==other && e.x<5))
        hint=other==='pass'?t('По тропе вверх к Перевалу','Ride up the trail to the Pass'):t('По тропе вниз к Броду','Ride down the trail to the Ford')
    }
    if(battle && following)hint=onTrail(hero)?t('Отряд идёт через двор','Squad heading through the yard'):t('Останови отряд для боя','Order the squad to hold and fight')
    if(game.phase==='dawn')hint=t(`Возвращаемся во двор · доход +${game.income.total}`,`Returning home · income +${game.income.total}`)
    else if(hero.wounded)hint=t(`Перевязка · ${Math.ceil(hero.wounded)} с`,`Recovering · ${Math.ceil(hero.wounded)}s`)
    else if(battle && game.time-game.home.lastHit<2)hint=t('Родовая башня под ударом! Вернись во двор','Clan tower under attack! Ride back to the yard')
    else if(game.time<until && (battle || day && !site))hint=notice
    if(controls.holding==='night')hint=t('Удерживай до заката','Hold until sunset')
    hide(tip,!hint)
    write(tip,hint)
    for (const b of [night,buy]) {
      const width=(controls.holding===b.dataset.aul?controls.progress*100:0)+'%'
      if(b.style.getPropertyValue('--hold')!==width)b.style.setProperty('--hold',width)
    }
  }

  function frame(dt) {
    if(!playing() && lastFrame===game.time)return
    if(playing()){
      elapsed+=Math.max(0,dt)
      while(elapsed>=step) {
        motion.beforeTick(game)
        controls.tick()
        elapsed-=step
      }
    }
    const site=game.phase==='day' && game.gold?nearestSite(game):null
    update(site)
    field.draw(motion.sample(game,elapsed),site,paused?0:dt,reduced.matches,game)
    if(playing())listenAul(audio,field.pan,game.hero)
    lastFrame=game.time
  }

  window.addEventListener('resize',()=>{lastFrame=null})
  view.canvas.addEventListener('webglcontextlost',()=>field?.release(true))
  view.canvas.addEventListener('webglcontextrestored',()=>{lastFrame=null})
  return {open,frame,pause,get active(){return !root.hidden},get canResume(){return !!game && !ended()}}
}

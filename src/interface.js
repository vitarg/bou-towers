import { t, language } from './language.js'
import {icon as i} from './icons.js'
import { looks, weatherNames } from './argun/gallery.js'
import { showIdeas } from './ideas.js'
import {towers, units, maps, heroes, availableHeroes} from './campaign.js'
import {preview, kinds, cooldowns} from './battle.js'

export const $=id=>document.getElementById(id)
const coins=n=>`<span class="coins">${i('coin')}${n}</span>`
const button=(id,label,art,extra='')=>`<button id="${id}" title="${label}" aria-label="${label}" ${extra}>${i(art)}</button>`
const stat=(key,icon,name)=>`<div class="stat">${i(icon)}<div><small>${name}</small><strong id="${key}"></strong></div></div>`
const homeLabel=()=>t('Главное меню','Main menu')

export function titleScreen(resume,defending=false){
  $('menu').hidden=false
  $('menu').innerHTML=`
    <h1>${t('Горные','Mountain')} <span>${t('башни','Towers')}</span></h1>
    <div class="choices">
      <button id="play" class="primary banded" ${resume?'aria-describedby="run-info"':''}>${i('start')}${resume?t('Продолжить','Resume'):t('Играть','Play')}</button>
      ${resume?`<span id="run-info">${t('Глава','Chapter')} ${resume.map.numeral} · ${t('Волна','Wave')} ${resume.wave+1}</span>`:''}
      <button id="chapters" data-open="campaign" aria-haspopup="dialog">${i('pass')}${t('Выбор главы','Select chapter')}</button>
      <button id="settings" data-open="graphics" aria-haspopup="dialog">${i('tune')}${t('Настройки','Settings')}</button>
      <button id="instructions" data-open="help" aria-haspopup="dialog">${i('book')}${t('Как играть','How to play')}</button>
    </div>
    <button id="aul-play" aria-labelledby="aul-label" aria-describedby="aul-mode">
      ${i('flag')}
      <span><small id="aul-mode">${t('Эксперимент','Experiment')}</small>
        <span id="aul-label">${defending?t('Продолжить защиту','Resume Defense'):t('Защита аула','Aul Defense')}</span>
      </span>
    </button>`
}

// The same arc defines the visible edge and the entire clickable sector.
function buildMenu(){
  const angle={archer:-120,rifle:0,cannon:120}
  const wedge='M13.397 50A100 100 0 0 1 186.603 50L129.445 83A34 34 0 0 0 70.555 83Z'
  return `<div id="build" hidden role="group" aria-label="${t('Построить башню','Build a tower')}">
    ${kinds.map((kind,k)=>{
      const {name,role,price}=towers[kind]
      return `<button id="${kind}" class="sector ${kind}" aria-keyshortcuts="${k+1}"
        aria-label="${name} · ${role} · ${price}" style="clip-path:url(#cut-${kind})">
        ${coins(price)}
      </button>`
    }).join('')}
    <svg viewBox="0 0 200 200" aria-hidden="true">
      <defs>
        <linearGradient id="brass" x2="0" y2="1">
          <stop stop-color="#ffe298"/><stop offset=".35" stop-color="#a6601c"/>
          <stop offset=".7" stop-color="#e2a04b"/><stop offset="1" stop-color="#793908"/>
        </linearGradient>
        ${kinds.map(kind=>`<clipPath id="cut-${kind}" clipPathUnits="objectBoundingBox">
          <path transform="scale(.005) rotate(${angle[kind]} 100 100)" d="${wedge}"/>
        </clipPath>`).join('')}
      </defs>
      ${kinds.map(kind=>`<g transform="rotate(${angle[kind]} 100 100)" class="${kind}">
        <path d="${wedge}" stroke="#210e04" stroke-width="3.8"/>
        <path d="${wedge}" stroke="url(#brass)" stroke-width="1.45"/>
        <path class="arc" d="M17.45 50.7A96.15 96.15 0 0 1 182.55 50.7"/>
        <path class="tip" d="M87 -15 100 -11 113 -15 100 -2Z"/>
      </g>`).join('')}
    </svg>
    <div id="buildHint" role="status" hidden></div>
  </div>`
}

export function placeBuildMenu(view,pad) {
  const menu=$('build')
  const diameter=Math.round(Math.min(view.mapBottom-view.mapTop-16,view.mapRight-view.mapLeft-16,
    view.compact?Math.min(208,Math.max(176,view.h*.47)):Math.max(216,Math.min(312,view.h*.27))))
  const [x,y]=view.frameSite(pad,diameter/2+7)
  menu.style.width=diameter+'px'
  menu.style.left=Math.round(x-diameter/2)+'px'
  menu.style.top=Math.round(y-diameter/2)+'px'
  const space=diameter/2+70
  menu.dataset.hint=y-view.mapTop>=space?'above':view.mapBottom-y>=space?'below':x>view.w/2?'left':'right'
}

export function mount(portraits,hero) {
  $('hud').innerHTML=`
    <section id="menu" aria-label="${homeLabel()}" hidden></section>
    <div id="vignette"></div>
    <div id="labels"></div>
    <header>
      ${button('panorama',t('Фоторежим · C / Повтор · V','Photo mode · C / Replay · V'),'camera','class="plate"')}
      <button id="graphics" class="plate" title="${t('Настройки графики','Graphics settings')}" aria-label="${t('Настройки графики','Graphics settings')}" aria-describedby="fps" aria-haspopup="dialog">
        ${i('tune')}<span id="fps">– FPS</span>
      </button>
      <button class="plate banded" id="chapter" aria-haspopup="dialog" title="${t('Кампания и перезапуск карты', 'Campaign and restart')}">
        ${i('crest')}<div><small id="year"></small><h1 id="name"></h1></div>
      </button>
      <div id="stats" class="plate banded">
        ${stat('hp','heart',t('Аул', 'Village'))}${stat('gold','coin',t('Монеты', 'Coins'))}${stat('wave','flag',t('Волна', 'Wave'))}
      </div>
      <nav class="plate banded">
        ${button('pause',t('Пауза · P', 'Pause · P'),'pause')}
        <button id="speed" title="${t('Скорость боя · F', 'Battle speed · F')}">${i('double')}<b id="rate">1×</b></button>
        ${button('sound',t('Выключить звук · M', 'Mute · M'),'sound')}
        <button id="language" title="${t('Switch to English','Переключить на русский')}" lang="${t('en','ru')}"><b>${t('EN','RU')}</b></button>
        ${button('help',t('Как играть · H', 'How to play · H'),'help')}
        <button id="ideas" aria-label="${t('Идеи','Ideas')}" title="${t('Копилка идей','Idea collection')}" aria-haspopup="dialog">${i('book')}<b>${t('Идеи','Ideas')}</b></button>
        ${button('home',homeLabel(),'menu')}
      </nav>
    </header>
    <div class="plate" id="zoom">
      ${button('in',t('Приблизить · колесо вверх', 'Zoom in · Scroll up'),'more')}
      ${button('fit',t('Показать всю карту · R', 'Show full map · R'),'home')}
      ${button('out',t('Отдалить · колесо вниз', 'Zoom out · Scroll down'),'less')}
    </div>
    <div id="paused" class="plate" hidden>${i('pause')}${t('Пауза','Paused')}
      <span>${t('Камера доступна', 'You can move the camera')}</span>
      <button id="pauseReplay" aria-keyshortcuts="V" hidden>${i('redo')}${t('Повтор','Replay')}</button>
    </div>
    <div id="toast" class="plate" hidden role="status"></div>
    <aside id="tutorial" class="plate" hidden aria-label="${t('Обучение','Tutorial')}">
      <div id="lesson" role="status" aria-atomic="true"></div>
      <button id="skipTutorial">${t('Пропустить обучение','Skip tutorial')}${i('double')}</button>
    </aside>
    <div id="tutorialPoint" hidden aria-hidden="true"></div>
    ${buildMenu()}
    <div id="dock">
    <div id="guide" hidden></div>
    <aside class="plate" id="detail" hidden></aside>
    ${hero?`<section class="plate banded" id="party">
      ${button('findHero',t('Найти героя · G','Find hero · G'),'locate','aria-keyshortcuts="G"')}
      <button id="heroes" aria-haspopup="dialog"></button>
      <button id="skill" class="ability"></button>
      <button id="aim" class="ability"></button>
    </section>`:''}
    <section id="action">
      <button class="plate banded" id="scouts" aria-haspopup="dialog" aria-label="${t('Разведка','Scouting')}" title="${t('Состав волны и советы · I', 'Wave details and tips · I')}"></button>
      <button id="start" class="primary banded" aria-keyshortcuts="Space"></button>
    </section>
    </div>
    <div id="veil" hidden><div id="modal" class="plate" role="dialog" aria-modal="true"></div></div>
  `
  for(const kind of kinds) $(kind).prepend(portraits[kind])
}

function routeIcon(index,k){
  return i(index===2?(k?'bridge':'pass'):'swords')
}

export function mapTitle({map,index}) {
  $('year').textContent=t('Глава ', 'Chapter ')+map.numeral+'  ·  '+map.year+t(' год','')
  $('name').textContent=map.name
  $('labels').innerHTML=map.gates.map((gate,k)=>`
    <div class="marker plate banded entrance" id="gate${k}">${routeIcon(index,k)}${gate}</div>`).join('')+
    `<div class="marker plate banded" id="aula">${i('tower')}${t('Аул','Village')}</div>`
  $('hud').classList.toggle('later',index>0)
}

export function markers(view,selected){
  if(view.compact && selected?.tower){
    const [x,y]=view.screen(selected.x,0,selected.z)
    $('detail').classList.toggle('opposite',view.h>=view.w?y>(view.mapTop+view.mapBottom)/2:x<view.w/2)
  }else $('detail').classList.remove('opposite')
  const {map}=view.b
  const stand=view.painted&&view.b.index===2
  if(view.compact&&!stand)return
  function place(id,x,y,z) {
    const [u,v]=view.screen(x,y,z), el=$(id)
    const inset=view.compact?39:0,top=view.compact?view.mapTop+28:80
    const edge=view.compact?view.mapBottom-9:view.h-95
    const hide=view.zoom>1.92 || u<inset || u>view.w-inset || v<(view.compact?view.mapTop:top) || v>edge
    el.hidden=hide
    const bottom=id==='aula'?Math.max(v,Math.min(148,view.w*.02+103)):Math.max(v,top)
    // Keep an approach label clear of the two camera buttons on small screens.
    const left=view.compact&&!view.vertical&&v<view.mapTop+73?Math.min(u,view.w-142):u
    if(!hide) el.style.transform=`translate3d(${Math.round(left)}px,${Math.round(bottom)}px,0) translate(-50%,-100%)`
  }
  const dir=Math.sign(map.village[0])
  // Riders appear under both labels on the passes. The ford also climbs
  // towards the top of the screen before crossing the bridge.
  const height=view.b.index===1?[3.1,4]:stand?[2.36,3.38]:[1.75,2.36]
  map.paths.forEach(([[x,z]],k)=>place('gate'+k,x+(stand?1.55:.83)*dir,height[k],z))
  place('aula',map.village[0]+.68*dir,5.74,map.village[1]-1.77)
}

function write(id,html) {
  const el=$(id)
  if(el.dataset.content!==html){
    el.dataset.content=html
    el.innerHTML=html
  }
}

export function placeTutorial(view,{pad,point,button,guide,support}) {
  if((guide && !point) || button==='speed')return
  const card=$('tutorial')
  const left=view.mapLeft
  const landscape=view.compact && !view.vertical
  const ground=pad || point
  const right=view.mapRight-(landscape && ground?92:0)
  let top=view.mapTop+6, bottom=view.mapBottom-6
  const clamp=(n,min,max)=>Math.max(min,Math.min(n,max))
  const ring=!!towers[button]
  const party=!ground && (!button || $(button).closest('#party'))
  let x,y,rx=0,ry=0,side
  if(ground) {
    const [px,pz]=point || [pad.x,pad.z]
    const height=point?view.land.markerY(px,pz):pad.tower?2:view.painted?.1:.26
    const scale=view.unit(px,height,pz)
    const screen=view.screen(px,height,pz)
    x=screen[0]
    y=screen[1]
    rx=point?18:scale*1.25
    ry=point?18:scale*(pad.tower?1.8:1)
    const outside=x<left || x>view.mapRight || y<top || y>bottom
    card.hidden=outside || !!guide
    if(point){
      $('tutorialPoint').hidden=outside
      $('tutorialPoint').style.transform=`translate3d(${Math.round(x)}px,${Math.round(y)}px,0) translate(-50%,-50%)`
    }
    $('fit').classList.toggle('suggested',outside)
    if(outside || guide)return
    if(!$('toast').hidden)top=Math.max(top,$('toast').getBoundingClientRect().bottom+6)
    // Keep Idris, both bridge labels and the suggested site in sight.
    if((point && support) || (pad && view.b.hero && (landscape || view.vertical && support))){
      card.dataset.side=pad?'site':''
      card.style.maxWidth=landscape?Math.floor($('party').getBoundingClientRect().left-left-16)+'px':''
      const u=view.vertical?(left+right-card.offsetWidth)/2:left
      const below=(view.vertical?bottom:view.h-10)-card.offsetHeight
      const v=y>below-ry-6 && y>top+card.offsetHeight+ry+6 ? top+4 : below
      if(pad){
        card.style.setProperty('--tip',Math.round(x-u)+'px')
        card.style.setProperty('--site-y',Math.round(y-ry-3-v)+'px')
      }
      card.style.transform=`translate3d(${Math.round(u)}px,${Math.round(v)}px,0)`
      return
    }
    if(point && !view.vertical && x-left>=200)side='left'
    else side=landscape?(x<view.w/2?'left':'right'):(y>view.h/2?'below':'above')
  } else if(ring) {
    const menu=$('build').getBoundingClientRect()
    rx=ry=menu.width/2
    x=menu.x+rx
    y=menu.y+ry
    side={archer:'left',cannon:'right',rifle:'above'}[button]
  } else {
    const panel=$(party?'party':button==='start'?'action':'detail').getBoundingClientRect()
    const target=button?$(button).getBoundingClientRect():panel
    if((party && !view.vertical) || (!view.compact && button==='start')){
      x=panel.left
      y=target.top+target.height/2
      bottom=view.h-10
      side='left'
    }else if(landscape && button==='upgrade'){
      x=panel.right
      y=panel.top+panel.height/2
      side='right'
    }else{
      x=target.x+target.width/2
      y=panel.top
      side='above'
    }
  }
  // Keep the entire build wheel and the action row usable on short screens.
  const beside=landscape && button!=='start'
  const room=party?x-left:button==='upgrade'?right-x:
    point && side==='left'?x-left-rx:Math.max(x-left,right-x)-rx
  card.style.maxWidth=beside?Math.max(136,Math.floor(room-18))+'px':''
  const {offsetWidth:w,offsetHeight:h}=card
  const space={
    left:x-rx-18-w-left, right:right-x-rx-18-w,
    above:y-ry-18-h-top, below:bottom-y-ry-18-h,
  }
  if(space[side]<0 && (ground || ring))side=Object.keys(space).sort((a,b)=>space[b]-space[a])[0]
  const horizontal=side==='left'||side==='right'
  const u=clamp(side==='left'?x-rx-18-w:side==='right'?x+rx+18:x-w/2,left,right-w)
  if(landscape && u+w>view.mapRight-92){
    top=Math.max($('graphics').getBoundingClientRect().bottom,$('panorama').getBoundingClientRect().bottom)+6
  }
  let v=clamp(side==='above'?y-ry-18-h:side==='below'?y+ry+18:y-h/2,top,bottom-h)
  let arrow=!ring && !(landscape && button==='upgrade') && !(party && (!button || !view.vertical))
  if(view.vertical && support){
    const goal=view.b.hero.goal
    if(!button || view.screen(goal.x,0,goal.z)[1]>v-16){
      v=top+4
      arrow=false
    }
  }
  card.dataset.side=arrow?side:''
  card.style.setProperty('--tip',clamp(horizontal?y-v:x-u,18,(horizontal?h:w)-18)+'px')
  card.style.transform=`translate3d(${Math.round(u)}px,${Math.round(v)}px,0)`
}

const statLine=(lvl,next)=>{
  const stat=(title,prop,icon)=>`<div>${i(icon)}${title}
    <span><b>${lvl[prop].toLocaleString(language)}</b>${next && next[prop]!==lvl[prop]?` → <b class="good">${next[prop].toLocaleString(language)}</b>`:''}</span></div>`
  return `<div class="comparison">${stat(t('Урон', 'Damage'),'damage','swords')}${stat(t('Дальность', 'Range'),'range','locate')}${stat(t('Интервал, с', 'Delay, s'),'delay','hourglass')}</div>`
}
function detail(b,s) {
  const tower=s.selected?.tower
  const open=!!s.selected && !tower && !s.modal && !s.home && !b.ended
  $('build').hidden=!open
  if(open) {
    for(const key of kinds) {
      $(key).setAttribute('aria-disabled',String(b.paused || b.gold<towers[key].price))
      $(key).classList.toggle('active',s.inspect===key)
    }
    const def=towers[s.inspect || s.denied]
    const warning=b.paused?t('Снимите паузу','Resume to build'):def && b.gold<def.price?
      t('Не хватает монет · ','Coins needed · ')+(def.price-b.gold):''
    $('buildHint').hidden=!def || !(s.inspect || warning)
    if(!$('buildHint').hidden) {
      write('buildHint',`<strong>${def.name}</strong> · ${def.role}${warning?`<br><b>${warning}</b>`:''}`)
    }
  }
  $('detail').hidden=!tower || !!s.modal
  $('guide').hidden=!!s.modal || !(s.aiming || s.kind)
  if(!$('guide').hidden) {
    const hint=s.aiming?s.lesson?.guide || t('Укажите цель на карте','Pick a target on the map'):
      towers[s.kind].name+' · '+(b.paused?t('Снимите паузу','Resume to build'):
        b.gold<towers[s.kind].price?t('Недостаточно монет','Not enough coins'):t('Выберите каменный круг','Choose a stone circle'))
    $('guide').classList.toggle('teaching',!!s.lesson?.guide)
    write('guide','<span>'+hint+'</span>'+button('deselect',t('Отменить выбор','Cancel selection'),'close'))
  }
  if($('detail').hidden)return
  const key=tower.kind, def=towers[key]
  const [base,next]=def.levels
  const high=tower.level
  const price=def.upgrade
  const level=high?'II':'I'
  const body=`<div class="tower-heading ${key}"><h2>${def.name} <em>· ${t(level+' уровень','Level '+level)}</em></h2>
      <p><strong>${high?t('Максимальный уровень.', 'Max level.'):t('На II уровне ·', 'At level II ·')}</strong> ${def.bonus}</p></div>
      ${statLine(high?next:base,high?null:next)}
      <div class="row">
        ${high?`<span>${t('Побеждено', 'Defeated')} · <b id="defeated"></b></span>`:`<button class="primary small" id="upgrade" ${b.paused||price>b.gold?'disabled':''}>${i('up')} ${t('Улучшить', 'Upgrade')} ${coins(price)}</button>`}
        <button class="minor" id="sell" ${b.paused?'disabled':''}>${i('purse')}${t('Продать', 'Sell')} ${coins(b.refund(s.selected.id))}</button>
      </div>
      ${b.paused?`<p class="note">${t('Снимите паузу для изменений','Resume to make changes')}</p>`:!high && price>b.gold?'<p class="note">'+t('Не хватает монет · ','Coins needed · ')+(price-b.gold)+'</p>':''}`
  write('detail',body+button('cancel',t('Отменить выбор · Esc', 'Cancel selection · Esc'),'close'))
  // A kill must not replace the button between a pointer press and its release.
  if(tower?.level) $('defeated').textContent=tower.kills
}

function party(b,s) {
  const {kind}=b.hero, def=heroes[kind], el=$('party')
  const ready=b.state==='ready' && b.wave===0
  const choose=ready && availableHeroes(b.index).length>1
  el.classList.toggle('choose',ready)
  $('heroes').title=choose?t('Выбор героя','Choose a hero'):t('Умения','Skills')
  $('heroes').setAttribute('aria-label',def.name+' · '+$('heroes').title)
  if(el.dataset.character!==kind) {
    el.dataset.character=kind
    el.style.setProperty('--cloth',def.cloth)
    el.style.setProperty('--mark',def.color)
    $('heroes').innerHTML=`<span class="medallion" aria-hidden="true"></span>
      <span class="hero-name"><h2>${def.name}</h2><span>${$('heroes').title} ${i('down')}</span></span>`
    def.skills.forEach(({name,icon,info},j)=>{
      const btn=$(j?'aim':'skill')
      btn.title=name+' · '+info
      btn.setAttribute('aria-label',name)
      btn.innerHTML=`<kbd>${j?'E':'Q'}</kbd>${i(icon)}<strong></strong><span>${name}</span>`
    })
  }
  $('aim').setAttribute('aria-pressed',String(!!s.aiming))
  if(!ready) skillTimers(b)
}

export function skillTimers(b) {
  const h=b.hero
  for(let j=0;j<2;j++) {
    const btn=$(j?'aim':'skill'), cd=h.cooldowns[j]
    const seconds=Math.ceil(cd-1e-8)
    if(btn.dataset.seconds!==String(seconds)) {
      btn.dataset.seconds=seconds
      btn.querySelector('strong').textContent=seconds||''
    }
    const disabled=!!cd||b.state!=='active'||b.paused
    if(btn.disabled!==disabled) btn.disabled=disabled
    btn.classList.toggle('lit',j ? !!h.area||h.trail : h.support)
    if(cd) btn.style.setProperty('--ready',1-cd/cooldowns[j])
  }
}

export function stats(b,s){
  $('panorama').hidden=!s.painted||b.ended
  const {map}=b
  write('hp',b.hp+' <em>/ '+map.hp+'</em>')
  $('hp').classList.toggle('low',b.hp<map.hp*.32)
  write('wave',(b.wave+1)+' <em>/ '+map.waves.length+'</em>')
  write('gold',String(b.gold))
  $('paused').hidden=!b.paused||!!s.modal
  $('pauseReplay').hidden=!s.canReplay
  $('pause').title=b.paused?t('Продолжить · P', 'Resume · P'):t('Пауза · P', 'Pause · P')
  $('pause').setAttribute('aria-label',$('pause').title)
  write('pause',i(b.paused?'start':'pause'))
  write('rate',s.speed+'×')
  $('speed').setAttribute('aria-pressed',s.speed>1)
  $('speed').dataset.tip=s.speed>1?t('Обычная скорость','Normal speed'):t('Ускорить бой','Speed up battle')
  $('sound').title=s.muted?t('Включить звук · M','Unmute · M'):t('Выключить звук · M','Mute · M')
  $('sound').setAttribute('aria-label',$('sound').title)
  write('sound',i(s.muted?'muted':'sound'))
  const stand=b.index===2&&s.painted
  $('labels').classList.toggle('scouting',stand&&b.state==='ready')
  $('labels').classList.toggle('engaged',stand&&b.state!=='ready')
  const scouts=$('scouts')
  const waveKey=b.index+'-'+b.wave
  if(scouts.dataset.wave!==waveKey) {
    const rows=preview(map,b.wave).map((r,j)=>`<span class="scout">${routeIcon(b.index,j)}<strong>${map.gates[j]}</strong>
      ${Object.entries(r).map(([k,n])=>`<span>${units[k].name} <b>×${n}</b></span>`).join('')}</span>`).join('')
    scouts.innerHTML=`<div>${rows}</div><span class="touch">${i('swords')}</span><span class="scout-label">${t('Разведка','Scouting')}</span>`
    scouts.dataset.wave=waveKey
  }
  const active=b.state==='active'
  $('start').classList.toggle('running',active&&!b.paused)
  $('start').disabled=b.ended
  if(active&&!b.paused) {
    const left=b.queue.length+b.enemies.filter(e=>e.hp>0).length
    const label=s.compact?`<span>${t('Пауза','Pause')}<span>${t('Осталось','Left')} ${left}</span></span>`:
      t('В бою · Осталось ', 'In battle · Remaining ')+left
    write('start',`<div class="progress" style="width:${100*(1-left/b.count)}%"></div>${i('pause')}${label}`)
  } else write('start',`${i('start')}${b.paused?t('Продолжить', 'Resume'):t('Начать волну', 'Start wave')}`)
  if(b.hero) party(b,s)
  detail(b,s)
  $('hud').querySelector('.suggested')?.classList.remove('suggested')
  $('tutorial').hidden=!s.lesson?.title
  $('tutorialPoint').hidden=!s.lesson?.point
  if(s.lesson?.point)$('tutorialPoint').style.setProperty('--mark',heroes[b.hero.kind].color)
  const button=s.lesson?.button
  if(button) {
    const target=towers[button]?$('build').querySelector('g.'+button):$(button)
    target.classList.add('suggested')
  }
  if(s.lesson?.title){
    const {title,text,icon='flag'}=s.lesson
    if(s.selected && !$('toast').classList.contains('danger'))$('toast').hidden=true
    write('lesson',`<h2>${i(icon)}${title}</h2><p>${text}</p>`)
  }
}

export function dialog(b,s,done,lowDetail,graphics) {
  const {map}=b
  const roster=availableHeroes(b.index)
  const hint=s.painted&&map.paintedHint||map.hint
  const title=(head,art,context='')=>`<div class="window-head banded">${i(art)}
    <div><h2>${head}</h2>${context?`<span>${context}</span>`:''}</div>${cancel}</div>`
  const action=(act,label,cls='primary')=>`<button class="${cls}" data-act="${act}">${label}</button>`
  const cancel=button('dismiss',t('Закрыть · Esc', 'Close · Esc'),'close')
  let content
  if(s.modal==='heroes') {
    const choose=roster.length>1 && b.state==='ready' && b.wave===0
    content=`<div class="plate banded location">${map.name}</div>
      <h2>${choose?t('Выбор героя','Choose a hero'):t('Умения','Skills')}</h2>
      <div class="roster">${roster.map(kind=>{
        const def=heroes[kind], selected=kind===b.hero.kind
        const pick=kind==='idris' && s.idrisTutorial?t('Выбрать Идриса','Choose Idris'):t('Выбрать','Choose')
        const label=selected ? i('check')+t('В отряде','In your party') : choose ? pick : t('До первой волны','Before wave one')
        return `<article data-character="${kind}" class="${selected?'current':''}">
          <div class="bust" aria-hidden="true"></div>
          <h3>${def.name}</h3>
          ${roster.length>1?`<p class="hero-role">${def.role}</p>`:''}
          ${def.skills.map(({icon,name,info},j)=>`<details class="ability-info" name="${kind}">
            <summary><kbd>${j?'E':'Q'}</kbd>${i(icon)}${name}${i('down')}</summary>
            <p>${info}</p></details>`).join('')}
          <button data-hero="${kind}" class="${selected||!choose?'minor':'primary small'}" ${selected||!choose?'disabled':''}>${label}</button>
        </article>`
      }).join('')}</div>`
  }
  if(s.modal==='campaign'){
    content=title(t('Кампания', 'Campaign'),'crest',t('Горная Чечня · XIX век', 'Chechen mountains · 19th century'))+
      maps.map((m,j)=>`<button data-map="${j}" ${done<j?'disabled':''} ${j===b.index?'aria-current="true"':''} class="mission">
        <span class="landscape"></span><em>${m.numeral}</em>
        <div><h3>${m.name}</h3>${m.year}${t(' год','')} · ${m.waves.length} ${t('волн','waves')}
          ${done<j?`<span class="unlock">${t('Пройдите главу ','Complete chapter ')}${maps[j-1].numeral}</span>`:''}</div>
        ${j===b.index&&s.home!=='new'?`<strong class="primary">${i('redo')}${t('Заново','Restart')}</strong>`:i(done<j?'lock':done>j?'check':'start')}
      </button>`).join('')
  }
  if(s.modal==='confirm') {
    content=title(maps[s.next].name,'pass',t('Смена карты', 'Change map'))+
      `<p>${t('Текущий бой и постройки будут потеряны. Пройденные главы останутся открытыми.', 'Your current battle and towers will be lost. Completed chapters will stay unlocked.')}</p>`+
      `<div class="row">${action('resume',t('Отмена', 'Cancel'),'minor')}${action('switch',t('Начать заново', 'Restart'))}</div>`
  }
  if(s.modal==='restore') {
    const {sites,cost}=b.opening
    const counts=new Map()
    for(const {kind,level} of sites) {
      const label=towers[kind].name+(level?' II':' I')
      counts.set(label,(counts.get(label)||0)+1)
    }
    content=title(t('Вернуть первые башни?','Restore starting towers?'),'tower',map.name)+
      `<div class="opening">${Array.from(counts,([label,n])=>`<span>${label} <b>×${n}</b></span>`).join('')}</div>
      <p>${t('Глава начнётся заново. После покупки останется','The chapter will restart. After buying these towers you’ll have')} ${coins(map.coins-cost)}. ${roster.length>1?t('До начала волны можно сменить героя.', 'You can switch heroes before the wave starts.'):''}</p>`+
      action('restore',t('Вернуть за ','Restore for ')+coins(cost))+
      action('switch',t('Начать без башен · ','Start without towers · ')+coins(map.coins),'minor')
  }
  if(s.modal==='graphics') {
    const option=(value,selected,name,hint)=>`<button class="mission" data-graphics="${value}" aria-label="${name}" aria-pressed="${selected}" aria-describedby="hint-${value}">
      <span class="landscape"></span><div><h3>${name}</h3><span class="hint" id="hint-${value}">${hint}</span></div>
      <span class="ring">${selected?i('check'):''}</span></button>`
    content=title(t('Настройки','Settings'),'tune')
    content+=`<div class="preferences">
      ${action('sound',i(s.muted?'muted':'sound')+(s.muted?t('Включить звук','Unmute'):t('Выключить звук','Mute')),'minor')}
      ${action('language',t('English','Русский'),'minor')}
    </div>`
    if(!graphics.unavailable){
      const modes=['auto','gouache','etching','light']
      const selected=graphics.classic?'classic':lowDetail?'light':modes[graphics.look]||'auto'
      const styles=looks()
      styles[0]=['sketch',t('Авто · Кино','Auto · Cinema'),t('Мягкий свет и чёткие детали. Игра подбирает разрешение под экран.','Soft light and crisp details. Resolution matches your display.')]
      content+=styles.map(([,name,hint],j)=>option(modes[j],modes[j]===selected,name,hint)).join('')+
        option('classic',selected==='classic',t('Классика','Classic'),t('Прежний вид карты без пролётов камеры и фоторежима.','The original map without camera flights or photo mode.'))
      if(!graphics.classic) content+=`<div class="weather" role="group" aria-label="${t('Погода на карте','Map weather')}">
        <strong>${t('Погода','Weather')}</strong>
        ${weatherNames().map(([icon,name],j)=>`<button data-climate="${j}" aria-pressed="${j===graphics.weather}">${i(icon)}${name}</button>`).join('')}
      </div>`
    } else {
      content+=
        option('auto',!lowDetail,t('Авто','Auto'),t('Игра подбирает чёткость под размер экрана.','Detail matches your screen size.'))+
        option('light',lowDetail,t('Лёгкая','Low'),t('Карта и тени менее чёткие. Помогает, если бой тормозит.','Reduce map and shadow detail if battles feel slow.'))
    }
  }
  if(s.modal==='help'){
    const topic=(icon,name,body,attrs='')=>`<details class="topic" ${attrs}>
      <summary>${i(icon)}${name}${i('down')}</summary>${body}</details>`
    content=title(t('Как играть','How to play'),'book')+`
      <p>${t('В этой вымышленной истории вы защищаете три аула от отрядов Российской империи. Каждый прорыв снижает прочность аула. Чтобы победить, продержитесь до конца последней волны.', 'In this fictional campaign you defend three villages from the forces of the Russian Empire. Each enemy that gets through damages the village. Survive the last wave to win.')}</p>`+
      topic('tower',t('Как построить башню','Building a tower'),`
      <p>${t('Нажмите на пустой каменный круг. В кольце сверху — стрелки, слева — лучники, справа — пушка. Нажмите на сектор, чтобы построить башню. Чтобы закрыть кольцо, нажмите мимо него.', 'Select an empty stone circle. The ring shows riflemen at the top, archers on the left and a cannon on the right. Select a sector to build or tap outside to cancel.')}</p>
      <p>${t('Наведите мышь на сектор или задержите на нём палец, чтобы увидеть дальность без покупки. Полоски покажут, где стреляют сразу две башни. Нажмите на готовую башню, чтобы улучшить или продать её.', 'Hover over a sector or press and hold it to see the range without buying. Stripes show where two towers can fire. Select a built tower to upgrade or sell it.')}</p>`,'open')+
      topic('coin',t('Монеты и продажа','Coins and refunds'),`
      <p>${t('За побеждённых врагов и за каждую волну вы получаете монеты. Строить можно и в бою. До первого выстрела продажа возвращает всю цену, затем 75%.', 'Earn coins for defeating enemies and clearing waves. You can build during battle. Sell a tower before its first shot for a full refund, or get 75% back after it fires.')}</p>`)+
      (b.hero?topic('shield',t('Управление героем','Hero controls'),`
      ${roster.length>1?`<p>${t('До первой волны нажмите на портрет, чтобы выбрать героя.', 'Select the portrait to choose a hero before the first wave.')}</p>`:''}
      <p class="desktop">${t('Нажмите на землю, чтобы герой туда пошёл. Он атакует сам. В бою нажмите Q для первого умения или E и укажите точку для второго.', 'Click the ground to move your hero. Heroes attack automatically. In battle, press Q for the first skill or press E and pick a spot for the second.')}</p>
      <p class="touch">${t('Коснитесь земли, чтобы герой туда пошёл. В бою нажмите на первое умение или перетащите второе на цель.', 'Tap the ground to move your hero. In battle, tap the first skill or drag the second to its target.')}</p>
      <p>${i('locate')} ${t('Кнопка рядом с портретом покажет героя, сохранив масштаб.', 'Use the button next to the portrait to find your hero at the current zoom level.')}</p>`):'')+
      topic('compass',t('Карта и разведка','Map and scouting'),`
      <p class="touch">${t('Двигайте карту одним пальцем, меняйте масштаб двумя. Кнопка с рамкой возвращает обзор. Скрещённые мечи открывают состав волны.', 'Drag to move the map and pinch to zoom. Tap the frame to reset the view. Crossed swords show the wave details.')}</p>
      <p class="desktop">${t('Перетаскивайте карту мышью, меняйте масштаб колесом. Клавиша R возвращает общий вид. Нажмите на состав волны над кнопкой старта, чтобы узнать время выхода отрядов.', 'Drag to move the map and scroll to zoom. Press R to reset the view. Select the wave preview above Start to see when each group arrives.')}</p>
      <p>${i('tune')} ${t('Если бой тормозит, нажмите на значок настроек графики и выберите «Лёгкая».','If battles feel slow, open graphics settings and choose Low.')}</p>`)+
      (s.painted?topic('camera',t('Фоторежим и повтор','Photo mode and replay'),`
      <p>${i('camera')} ${t('Фоторежим останавливает бой. Выберите ракурс, освещение и погоду. Стрелка вниз сохранит снимок без меню. Вернитесь в бой кнопкой «К игре».','Photo mode freezes combat. Choose a view, light and weather. Use the download arrow for a clean still, then Return to resume.')} ${b.hero?t('В портрете героя потяните за фон, чтобы обойти героя.','In Hero portrait, drag to orbit.'):''}</p>
      <p>${i('redo')} ${t('После залпа откройте «Повтор» на паузе или в фоторежиме. Нажмите «К удару», чтобы остановиться на вспышке попадания. Чтобы рассмотреть бойца вблизи, вернитесь к виду «Игровое поле» и нажмите на него.', 'After a volley, pause or open photo mode and tap Replay. Tap Impact to freeze the moment the shot lands. For a close-up, return to Battlefield and tap a soldier or rider.')}</p>`):'')+
      topic('tools',t('Управление с клавиатуры','Keyboard shortcuts'),`
      <div class="keys">
      ${s.painted?`<div>${t('Фоторежим / скрыть меню','Photo mode / hide menu')} <b>C</b></div><div>${t('Замедленный повтор','Slow-motion replay')} <b>V</b></div><div>${t('Снимок в фоторежиме','Save still in photo mode')} <b>K</b></div>`:''}
      ${b.hero?`<div>${t('Найти героя', 'Find hero')} <b>G</b></div>`:''}
      <div>${t('Лучники · Стрелки · Пушка', 'Archers · Riflemen · Cannon')} <b>1 · 2 · 3</b></div><div>${t('Начало волны / пауза', 'Start wave / pause')} <b>${t('Пробел', 'Space')}</b></div>
      <div>${t('Камера', 'Camera')} <b>${t('Тянуть мышью · WASD', 'Drag · WASD')}</b></div><div>${t('Масштаб / обзор', 'Zoom / reset view')} <b>${t('Колесо · R', 'Wheel · R')}</b></div>
      <div>${t('Отмена', 'Cancel')} <b>${t('ПКМ · Esc', 'Right click · Esc')}</b></div><div>${t('Разведка', 'Scouting')} <b>I</b></div>
      <div>${t('Скорость боя', 'Battle speed')} <b>F</b></div><div>${t('Улучшение', 'Upgrade')} <b>U</b></div>
      </div>`,'data-keys')+
      `<div class="training"><h3>${t('Обучение','Tutorials')}</h3>`+
      action('tutorial',s.tutorial?t('Отключить обучение в первой главе','Disable Chapter I tutorial'):t('Включить обучение в первой главе','Enable Chapter I tutorial'),'minor')+
      (done? action('heroTutorial',s.heroTutorial?t('Отключить обучение с Зелимханом','Disable Zelimkhan tutorial'):t('Включить обучение с Зелимханом','Enable Zelimkhan tutorial'),'minor'):'')+
      (done>=2? action('idrisTutorial',s.idrisTutorial?t('Отключить обучение с Идрисом','Disable Idris tutorial'):t('Включить обучение с Идрисом','Enable Idris tutorial'),'minor'):'')+
      '</div>'+action('resume',s.home?homeLabel():t('К карте', 'Back to map'))
  }
  if(s.modal==='intel'){
    const groups=map.waves[b.wave]
    content=title(t('Разведка · Волна ', 'Scouting · Wave ')+(b.wave+1),'swords',map.name)+
      `<p>${hint}</p><h3>${t('Выход отрядов с начала волны','Departures from wave start')}</h3>
      <div class="routes">${map.gates.map((gate,j)=>{
        const rows=groups.filter(g=>g.path===j)
        return `<section><h3>${routeIcon(b.index,j)} ${gate}<b>×${rows.reduce((n,g)=>n+g.count,0)}</b></h3>
          ${rows.map(({kind,count,start})=>`<div class="departure">
            <time datetime="PT${start}S">${start ? t('Через ','After ')+start+t(' с',' s') : t('Сразу','At start')}</time>
            ${units[kind].name} <b>×${count}</b></div>`).join('')}</section>`
      }).join('')}</div>
      <h3>${t('Урон аулу при прорыве','Village damage per enemy')}</h3>`+
      [...new Set(groups.map(g=>g.kind))].map(key=>`<div class="enemy">
        <b>${units[key].name} <span>−${units[key].damage} ${i('heart')}</span></b>
        <p>${units[key].hint}</p></div>`).join('')+
      action('resume',t('К карте', 'Back to map'))
  }
  if(s.modal==='end'){
    const won=b.state==='won', last=b.index===maps.length-1
    const lost=b.leaks.at(-1)
    const chapter=t('Глава ', 'Chapter ')+map.numeral+' · '+map.name
    const result=won ? last?t('Кампания пройдена','Campaign complete'):t('Аул защищён','Village defended')
      : t('Оборона прорвана','Village overrun')
    content=`<div class="outcome ${won?'won':'lost'}" data-scene="${b.index}">
        <h2>${result}</h2><span>${chapter}</span>
      </div>
      <div class="results">
        <div>${t('Аул','Village')}<b>${i('heart')}${b.hp} / ${map.hp}</b></div>
        <div>${t('Волна','Wave')}<b>${i('flag')}${b.wave+1} / ${map.waves.length}</b></div>
        <div>${t('Побеждено','Defeated')}<b>${i('swords')}${b.kills}</b></div>
      </div>`+
      (won?`<p>${t('За последнюю волну','Final wave reward')} ${coins(map.bonus)}.
        ${last?t('Все три главы можно пройти заново.', 'All three chapters are available to replay.'):t('Открыта следующая глава «','Next chapter unlocked “')+maps[b.index+1].name+t('».','”.')}</p>`:
        `<p><b>${t('Последний прорыв','Last breach')} · ${map.gates[lost.path]}</b></p>
         <p>${units[lost.kind].name}. ${units[lost.kind].hint}</p><p>${hint}</p>`)+
      (won&&s.unlocked ? `<div class="reward" data-character="${s.unlocked}">
        <span class="medallion" aria-hidden="true"></span>
        <div><b>${t('Новый герой','New hero')} · ${heroes[s.unlocked].name}</b>
        <p>${b.index===0?t('Он поможет защитить два перевала.', 'He’ll help you defend the two passes.'):t('В третьей главе выберите героя перед первой волной.', 'Choose your hero before the first wave of Chapter III.')}</p></div></div>` : '')+
      action(won&&!last?'next':'retry',won?last?t('Пройти карту заново', 'Replay map'):t('Следующая глава', 'Next chapter'):t('Переиграть карту', 'Retry map'))+
      `<div class="row">${action('campaign',t('Все главы', 'All chapters'),'minor')}${action('home',homeLabel(),'minor')}</div>`
  }
  const modal=$('modal')
  $('veil').hidden=!s.modal
  modal.dataset.screen=s.modal||''
  modal.innerHTML=(s.modal==='heroes'||s.modal==='ideas' ? cancel : '')+(content||'')
  modal.scrollTop=0
  if(s.modal==='ideas') {
    modal.setAttribute('aria-labelledby','idea-heading')
    showIdeas(modal)
  } else if(s.modal) {
    modal.querySelector('h2').id='dialog-heading'
    modal.setAttribute('aria-labelledby','dialog-heading')
    const first=modal.querySelector('[aria-pressed="true"],[aria-current="true"]')||modal.querySelector('button')
    first.focus({preventScroll:true})
  } else modal.removeAttribute('aria-labelledby')
}

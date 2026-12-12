import {icon as i} from './icons.js'
import {towers, units, maps} from './campaign.js'
import {preview, kinds} from './battle.js'

export const $=id=>document.getElementById(id)
const coins=n=>`<span class="coins">${i('coin')}${n}</span>`
const button=(id,label,art,extra='')=>`<button id="${id}" title="${label}" aria-label="${label}" ${extra}>${i(art)}</button>`
const stat=(key,icon,name)=>`<div class="stat">${i(icon)}<div><small>${name}</small><strong id="${key}"></strong></div></div>`
export function mount(view) {
  $('hud').innerHTML=`
    <div id="vignette"></div>
    <div id="labels"></div>
    <header>
      <button class="plate" id="chapter" title="Кампания и перезапуск карты">
        ${i('crest')}<div><small id="year"></small><h1 id="name"></h1></div>${i('down')}
      </button>
      <div id="stats" class="plate">
        ${stat('hp','heart','Аул')}${stat('gold','coin','Монеты')}${stat('wave','flag','Волна')}
      </div>
      <nav class="plate">
        ${button('pause','Пауза · P','pause')}
        <button id="speed" title="Скорость боя · F">${i('double')}<b id="rate">1×</b></button>
        ${button('sound','Выключить звук · M','sound')}
        ${button('help','Как играть · H','help')}
      </nav>
    </header>
    <div class="plate" id="zoom">
      ${button('in','Приблизить · колесо вверх','more')}
      ${button('fit','Показать всю карту · R','home')}
      ${button('out','Отдалить · колесо вниз','less')}
    </div>
    <div id="paused" class="plate" hidden>${i('pause')}Пауза <span>Камера доступна</span></div>
    <div id="toast" class="plate" hidden role="status"></div>
    <div id="build">
      <div id="guide" hidden></div>
      <aside class="plate" id="detail" hidden></aside>
      ${kinds.map((kind,k)=>`<button class="tower plate ${kind}" id="${kind}" data-kind="${kind}">
        <div class="portrait"><img src="${view.portrait(kind)}" draggable="false" alt=""></div>
        <div class="description"><h2>${towers[kind].name}</h2><span>${towers[kind].role}</span>${coins(towers[kind].price)}</div>
        <kbd>${k+1}</kbd>
      </button>`).join('')}
    </div>
    <section class="plate" id="action">
      <button id="scouts" title="Состав волны и советы · I"></button>
      <button id="start" class="primary"></button>
    </section>
    <div id="veil" hidden><div id="modal" class="plate" role="dialog" aria-modal="true"></div></div>
  `
}

export function mapTitle({map,index}) {
  $('year').textContent='Глава '+map.numeral+'  ·  '+map.year+' год'
  $('name').textContent=map.name
  $('labels').innerHTML=map.gates.map((gate,k)=>`
    <div class="marker entrance" id="gate${k}">${i('swords')}${gate}</div>`).join('')+
    `<div class="marker" id="aula">${i('shield')}Аул</div>`
  $('hud').classList.toggle('later',index>0)
}

export function markers(view){
  const {map}=view.b
  function place(id,x,y,z) {
    const [u,v]=view.screen(x,y,z), el=$(id)
    const hide=view.zoom>1.92 || u<0 || u>view.w || v<80 || v>view.h-95
    el.hidden=hide
    const bottom=id==='aula'?Math.max(v,Math.min(148,view.w*.02+103)):v
    if(!hide) el.style.transform=`translate3d(${Math.round(u)}px,${Math.round(bottom)}px,0) translate(-50%,-100%)`
  }
  const dir=Math.sign(map.village[0])
  map.paths.forEach(([[x,z]],k)=>place('gate'+k,x+.83*dir,k?2.36:1.75,z))
  place('aula',map.village[0]+.68*dir,5.74,map.village[1]-1.77)
}

function write(id,html) {
  const el=$(id)
  if(el.dataset.content!==html){
    el.dataset.content=html
    el.innerHTML=html
  }
}

const statLine=(lvl,next)=>{
  const stat=(title,prop)=>`<span>${title} <b>${lvl[prop].toLocaleString('ru')}</b>${next && next[prop]!==lvl[prop]?` → <b class="good">${next[prop].toLocaleString('ru')}</b>`:''}</span>`
  return `<div class="numbers">${stat('Урон','damage')}${stat('Дальность','range')}${stat('Интервал, с','delay')}</div>`
}
function detail(b,s) {
  const tower=s.selected?.tower
  const key=tower?.kind||s.inspect||s.kind
  const def=towers[key]
  const el=$('detail')
  const visible=!!(tower || s.inspect && !s.selected) && !s.modal
  el.hidden=!visible
  el.classList.toggle('inspection',!tower)
  $('guide').hidden=visible||b.state!=='ready' && !s.selected && !s.kind||s.modal!==null
  if(!visible) {
    const placed=b.pads.some(p=>p.tower)
    write('guide',key?i('mouse')+def.name+' · '+(b.paused?'Снимите паузу для строительства':b.gold<def.price?'Недостаточно монет':s.selected?'Нажмите на карточку, чтобы построить':'Нажмите на площадку с плюсом'):
      s.selected?`${i('mouse')}Выберите башню для этой площадки`:b.wave===0?
      (placed?i('up')+'Нажмите на башню для улучшения или начните волну':
        b.index===0?`${i('shield')}Защитите аул. Выберите башню и нажмите на <b>+</b>`:
        i('eye')+(b.index===1?'Прикройте слияние дорог. Оставьте резерв для брода.':'Замедлите конницу на обходе. Пушку — к перевалу.')):
      i('check')+'Волна отбита. Получено '+coins(b.map.bonus)+ (b.breaches?' · Прорывов '+b.breaches:' · Аул цел'))
    return
  }
  let body
  const [base,next]=def.levels
  if(tower){
    const high=tower.level
    const price=def.upgrade
    body=`<h2>${def.name} <em>· ${high?'II':'I'} уровень</em></h2>
      <p>${high?'Максимальный уровень. ':''}${def.bonus}</p>
      ${statLine(high?next:base,high?null:next)}
      <div class="row">
        ${high?`<span>Побеждено · ${tower.kills}</span>`:`<button class="primary small" id="upgrade" ${b.paused||price>b.gold?'disabled':''}>${i('up')} Улучшить ${coins(price)}</button>`}
        <button class="minor" id="sell" ${b.paused?'disabled':''}>Продать ${coins(b.refund(s.selected.id))}</button>
      </div>
      ${b.paused?'<p class="note">Снимите паузу для изменений</p>':!high && price>b.gold?'<p class="note">Не хватает монет · '+(price-b.gold)+'</p>':''}`
  } else {
    body=`<h2>${def.name} ${coins(def.price)}</h2>
      <p>${def.info}</p>${statLine(base)}
      <div class="footnote">${b.paused?'Снимите паузу для строительства':b.gold<def.price?'Не хватает монет · '+(def.price-b.gold):
        s.kind===key?'Нажмите на площадку с плюсом':'Выберите башню и нажмите на площадку'}</div>`
  }
  write('detail',body+(tower?button('cancel','Отменить выбор · Esc','close'):''))
}

export function stats(b,s){
  const {map}=b
  write('hp',b.hp+' <em>/ '+map.hp+'</em>')
  $('hp').classList.toggle('low',b.hp<map.hp*.32)
  write('wave',(b.wave+1)+' <em>/ '+map.waves.length+'</em>')
  write('gold',String(b.gold))
  for(const key of kinds) {
    $(key).classList.toggle('chosen',s.kind===key)
    $(key).classList.toggle('poor',b.gold<towers[key].price)
  }
  $('paused').hidden=!b.paused||!!s.modal
  $('pause').title=b.paused?'Продолжить · P':'Пауза · P'
  $('pause').setAttribute('aria-label',$('pause').title)
  write('pause',i(b.paused?'start':'pause'))
  write('rate',s.speed+'×')
  $('sound').title=(s.muted?'Включить':'Выключить')+' звук · M'
  $('sound').setAttribute('aria-label',$('sound').title)
  write('sound',i(s.muted?'muted':'sound'))
  const routes=preview(map,b.wave)
  const rows=routes.map((r,j)=>`<span class="scout">${i('swords')}<strong>${map.gates[j]}</strong>
    ${Object.entries(r).map(([k,n])=>`<span>${units[k].name} <b>×${n}</b></span>`).join('')}</span>`).join('')
  write('scouts',`<div>${rows}</div>${i('info')}`)
  const active=b.state==='active'
  $('start').classList.toggle('running',active&&!b.paused)
  $('start').disabled=b.ended
  if(active&&!b.paused) {
    const left=b.queue.length+b.enemies.filter(e=>e.hp>0).length
    write('start',`<div class="progress" style="width:${100*(1-left/b.count)}%"></div>${i('pause')}В бою · Осталось ${left}`)
  } else write('start',`${i('start')}${b.paused?'Продолжить':'Начать волну'} <kbd title="Пробел">${i('space')}</kbd>`)
  detail(b,s)
}

export function dialog(b,s,done) {
  const {map}=b
  const title=(kicker,head)=>`<small>${kicker}</small><h2>${head}</h2>`
  const action=(act,label,cls='primary')=>`<button class="${cls}" data-act="${act}">${label}</button>`
  const cancel=button('dismiss','Закрыть · Esc','close')
  let content
  if(s.modal==='campaign'){
    content=title('Горная Чечня · XIX век','Кампания')+
      '<p>Вымышленная история обороны трёх аулов от отрядов Российской империи.</p>'+
      maps.map((m,j)=>`<button data-map="${j}" ${done<j?'disabled':''} class="mission">
        <em>${m.numeral}</em><div><h3>${m.name}</h3><span>${m.year} год · Волн ${m.waves.length}</span></div>
        ${j===b.index?'<strong>Заново</strong>':''}${i(done<j?'lock':j===b.index?'redo':done>j?'check':'start')}
      </button>`).join('')+cancel
  }
  if(s.modal==='confirm') {
    content=title('Смена карты',maps[s.next].name)+
      '<p>Текущий бой и постройки будут потеряны. Пройденные главы останутся открытыми.</p>'+
      `<div class="row">${action('resume','Отмена','minor')}${action('switch','Начать заново')}</div>`+cancel
  }
  if(s.modal==='help'){
    content=title('Горные башни','Как играть')+`
      <p>Защитите аул от отрядов Российской империи. Каждый прорыв снижает прочность аула. Чтобы победить, продержитесь до конца последней волны.</p>
      <p>Выберите башню и нажмите на площадку с плюсом. Подсветка показывает, до какой части дороги она достанет. Нажмите на готовую башню, чтобы улучшить или продать её.</p>
      <p>За побеждённых врагов и за каждую волну вы получаете монеты. Строить можно и в бою. До первого выстрела продажа возвращает всю цену, затем 75%.</p>
      <div class="keys">
      <div>Выбор постройки <b>1 · 2 · 3</b></div><div>Начало волны / пауза <b>Пробел</b></div>
      <div>Камера <b>Тянуть мышью · WASD</b></div><div>Масштаб / обзор <b>Колесо · R</b></div>
      <div>Отмена <b>ПКМ · Esc</b></div><div>Разведка <b>I</b></div>
      <div>Ускорение <b>F</b></div><div>Улучшение <b>U</b></div>
      </div>`+action('resume','К карте')+cancel
  }
  if(s.modal==='intel'){
    const routes=preview(map,b.wave)
    content=title(map.name,'Разведка · Волна '+(b.wave+1))+`<p>${map.hint}</p>`+
      routes.map((r,j)=>`<h3>${i('swords')} ${map.gates[j]}</h3>
        <div class="numbers">${Object.entries(r).map(([k,n])=>`<span>${units[k].name} <b>×${n}</b></span>`).join('')}</div>`).join('')+
      Object.keys(Object.assign({},...routes)).map(key=>`<p><b>${units[key].name} · −${units[key].damage} ${i('heart')}</b> ${units[key].hint}</p>`).join('')+
      action('resume','К карте')+cancel
  }
  if(s.modal==='end'){
    const won=b.state==='won', last=b.index===maps.length-1
    const lost=b.leaks.at(-1)
    content=title('Глава '+map.numeral+' · '+map.name,won?last?'Кампания пройдена':'Аул защищён':'Оборона прорвана')+
      `<div class="numbers"><span>Аул <b>${b.hp} / ${map.hp}</b></span><span>Волна <b>${b.wave+1} / ${map.waves.length}</b></span><span>Побеждено <b>${b.kills}</b></span></div>`+
      (won?`<p>Аул выстоял! За последнюю волну вы получили ${coins(map.bonus)}. ${last?'Все три главы можно пройти заново.':'Открыта следующая глава «'+maps[b.index+1].name+'».'}</p>`:
        `<p>Последний прорыв через «${map.gates[lost.path]}» — ${units[lost.kind].name.toLowerCase()}. ${units[lost.kind].hint}</p><p>${map.hint}</p>`)+
      action(won&&!last?'next':'retry',won?last?'Пройти карту заново':'Следующая глава':'Переиграть карту')+
      action('campaign','Все главы','minor')
  }
  $('veil').hidden=!content
  $('modal').innerHTML=content||''
}

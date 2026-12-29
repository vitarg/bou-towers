import { dist, onMap } from './battle.js'
import { heroes, towers } from './campaign.js'
import { t } from './language.js'

function buildingLesson(wave) {
  if (wave === 0) return {
    tower: 'archer', site: 2,
    title: t('Защитите аул', 'Defend the village'),
    text: t('Нажмите на каменный круг у поворота.', 'Tap the stone circle at the bend.'),
    choice: t('Выберите лучников', 'Choose Archers'),
    benefit: t('Стрелы замедляют врагов.', 'Arrows slow enemies down.'),
  }
  if (wave === 1) return {
    tower: 'cannon', site: 5,
    title: t('Пехота идёт строем', 'Infantry in formation'),
    text: t('Нажмите на круг, чтобы поставить пушку.', 'Tap the circle to build a cannon.'),
    choice: t('Выберите пушку', 'Choose the Cannon'),
    benefit: t('Одно ядро заденет сразу нескольких солдат.', 'One cannonball can hit several soldiers at once.'),
  }
  return {
    tower: 'rifle', site: 1,
    title: t('Скоро конница', 'Cavalry approaching'),
    text: t('Нажмите на круг, чтобы поставить стрелков.', 'Tap the circle to build a rifle tower.'),
    choice: t('Выберите стрелков', 'Choose Riflemen'),
    benefit: t('Стрелки в первую очередь бьют по всадникам.', 'Riflemen target riders first.'),
  }
}

export function trackHeroAction(battle, practice, event, data) {
  if (event === 'skill') {
    practice[data] = true
    return true
  }
  if (battle.hero.kind === 'idris') {
    // Chime needs a firing tower within reach. A flag can help any attack.
    if (battle.wave === 0) return event === 'fire' && data.tower.shots === 1
    if (event !== 'fire' && event !== 'assist') return false
  } else {
    // Cavalry is the last chance to try the speed boost if the hero has not fired yet.
    if (event !== 'assist' && !(event === 'spawn' && data.kind === 'cavalry')) return false
  }
  if (practice.engaged) return false
  practice.engaged = true
  return true
}

function zelimkhanLesson({ hero, map, pads, wave, state }, { practice, aiming }, key) {
  const [dash, trail] = heroes.zelimkhan.skills
  const ridge = map.paths[0][5]
  if (state === 'ready') {
    if (wave) return null
    if (!practice.moved) return {
      point: ridge,
      title: t('Ведите Зелимхана', 'Move Zelimkhan'),
      text: t('Нажмите на землю у метки. Зелимхан стреляет сам.', 'Tap the marked spot. Zelimkhan fires on his own.'),
    }
    if (!pads.some(p => p.tower)) return {
      title: t('Поддержите героя', 'Back up the hero'),
      text: t('До начала волны поставьте башни, чтобы прикрыть обе дороги.', 'Build towers to cover both roads before the wave starts.'),
    }
    return null
  }
  if (state !== 'active') return null
  if (aiming) {
    if (practice[trail.icon]) return null
    const ford = map.paths[1][2]
    const { x, z } = hero.goal
    return {
      point: Math.hypot(x - ford[0], z - ford[1]) < 4 ? ridge : ford,
      guide: t('Укажите цель. Зелимхан побежит втрое быстрее.', 'Pick a spot. Zelimkhan will run there at triple speed.'),
    }
  }
  if (wave === 0 && practice.engaged && !practice[dash.icon] && !hero.cooldowns[0]) return {
    button: 'skill', icon: dash.icon, title: dash.name + key('Q'),
    text: t('На 6 секунд бег и стрельба ускорятся вдвое. Куда бежать, укажите на карте.', 'Run and fire twice as fast for 6 seconds. Tap the map to choose where to go.'),
  }
  if (wave === 1 && !practice[trail.icon] && !hero.cooldowns[1]) return {
    button: 'aim', icon: trail.icon, title: trail.name + key('E'),
    text: t('Нажмите и укажите цель или перетащите значок. Бег ускорится втрое.', 'Tap and pick a spot or drag the icon there to run at triple speed.'),
  }
  return null
}

// The six open bends cover all ten sites. Prefer a spot that helps several towers.
function supportPoint([pass, shortcut], built) {
  const posts = [pass[9], pass[4], pass[13], shortcut[3], shortcut[5], shortcut[7]]
  let best, count = 0
  for (const point of posts) {
    const post = { x: point[0], z: point[1] }
    const nearby = built.filter(p => dist(post, p) <= heroes.idris.skills[0].range).length
    if (nearby > count) {
      count = nearby
      best = point
    }
  }
  return best
}

function idrisLesson({ hero, map, pads, enemies, wave, state }, { practice, aiming }, key) {
  const ready = state === 'ready' && wave === 0
  if (hero.kind !== 'idris') {
    if (!ready || practice.chosen) return null
    return {
      button: 'heroes', icon: 'crest', title: t('Выбор героя', 'Choose a hero'),
      text: t('До первой волны можно сменить героя. Нажмите на портрет и выберите Идриса.', 'You can switch heroes before the first wave. Tap the portrait and choose Idris.'),
    }
  }
  const [chime, flag] = heroes.idris.skills
  if (!ready && state !== 'active') return null
  if (aiming) {
    if (practice[flag.icon]) return null
    return {
      enemy: enemies.find(onMap),
      guide: t('Поставьте флажок на пути отряда под огнём башен.', 'Place the flag in the path of troops under tower fire.'),
    }
  }
  if (wave === 1) {
    if (!practice.engaged || practice[flag.icon] || hero.cooldowns[1]) return null
    return {
      button: 'aim', icon: flag.icon, title: flag.name + key('E'),
      text: t('Нажмите и укажите цель или перетащите флажок. Враги рядом получают на 20% больше урона в течение 5 секунд.', 'Tap and aim or drag the flag. Nearby enemies take 20% more damage for 5 seconds.'),
    }
  }
  if (practice[chime.icon] || hero.cooldowns[0]) return null
  const built = pads.filter(p => p.tower)
  if (!built.length) return {
    pad: pads[1], icon: 'tower', title: t('Башня у Перевала', 'Guard the Pass'),
    text: t('Поставьте пушку на светлый круг. Идрис поможет ей стрелять чаще.', 'Build a cannon on the highlighted circle. Idris can help it fire faster.'),
  }
  if ((ready && !practice.moved) || !built.some(p => dist(hero.goal, p) <= chime.range)) return {
    point: supportPoint(map.paths, built), support: true,
    title: t('Подведите Идриса', 'Move Idris closer'),
    text: t('Нажмите на ромб у башни. Идрис сам стреляет по врагам.', 'Tap the diamond by the tower. Idris fires on his own.'),
  }
  if (ready && built.length === 1 && !pads[2].tower) return {
    pad: pads[2], icon: 'bridge', title: t('Прикройте Обход', 'Guard the Shortcut'), support: true,
    text: t('Поставьте лучников на светлый круг за мостом. Стрелы замедлят всадников.', 'Build archers on the bright circle past the bridge. Arrows slow down the riders.'),
  }
  if (!ready && built.some(p => p.tower.shots && dist(hero, p) <= chime.range)) return {
    button: 'skill', icon: chime.icon, title: chime.name + key('Q'), support: true,
    text: t('Нажмите на колокол. Башни в круге 6 секунд стреляют на 50% чаще.', 'Tap the bell. Towers in the circle fire 50% faster for 6 seconds.'),
  }
  return null
}

export function tutorialStep(battle, ui) {
  const { index, state, wave, pads, gold, paused } = battle
  const { selected, kind } = ui
  if (paused || battle.ended || ui.home || ui.modal) return null
  if (index > 0) {
    const enabled = index === 1 ? ui.heroTutorial : index === 2 && ui.idrisTutorial
    if (!enabled || !ui.practice || wave > 1 || selected?.tower || kind) return null
    const key = name => ui.compact ? '' : ' · ' + name
    const idris = battle.hero.kind === 'idris'
    if (!selected && !ui.aiming && ui.heroOutside && !ui.practice.found && (index === 1 || idris)) return {
      button: 'findHero', icon: 'locate',
      title: t('Найти героя', 'Find the hero') + key('G'),
      text: t('Нажмите на прицел, чтобы вернуть героя в кадр.', 'Tap the crosshair to bring the hero back into view.'),
    }
    if (index === 1) return selected ? null : zelimkhanLesson(battle, ui, key)
    const lesson = idrisLesson(battle, ui, key)
    if (!selected) return lesson
    if (selected === pads[2] && selected === lesson?.pad && gold >= towers.archer.price) return {
      button: 'archer', title: t('Выберите лучников', 'Choose Archers'),
      text: t('Стрелы замедлят конницу на Обходе.', 'Arrows slow the cavalry on the Shortcut.'),
    }
    return null
  }
  const underway = state === 'active' && wave === 0
  if (!ui.tutorial || (state !== 'ready' && !underway) || wave >= 4) return null

  // Selling, restoring or building early needs no separate progress counter.
  if (wave === 3) {
    if (kind || pads.some(p => p.tower?.level)) return null
    const canUpgrade = p => p.tower && gold >= towers[p.tower.kind].upgrade
    if (selected) {
      if (!canUpgrade(selected)) return null
      const price = towers[selected.tower.kind].upgrade
      return {
        button: 'upgrade',
        title: t('Второй уровень', 'Level II'),
        text: t(`Нажмите «Улучшить» за ${price} монет.`, `Tap Upgrade to spend ${price} coins on this tower.`),
      }
    }
    const pad = pads.find(p => p.tower?.kind === 'archer' && canUpgrade(p)) || pads.find(canUpgrade)
    if (!pad) return null
    return {
      pad,
      title: t('Усильте оборону', 'Strengthen your defences'),
      text: t('Нажмите на башню, чтобы улучшить её за монеты.', 'Select the tower to upgrade it with coins.'),
    }
  }

  if (wave === 0 && pads.some(p => p.tower)) {
    if (kind || (selected && !selected.tower)) return null
    if (underway) return ui.speedUntil > battle.time ? {button: 'speed'} : null
    if (selected) return null
    return {
      button: 'start',
      title: t('Начните волну', 'Start the wave'),
      text: t('Башни стреляют сами.', 'Towers fire on their own.'),
    }
  }

  const {tower, site, title, text, choice, benefit} = buildingLesson(wave)
  if (selected?.tower || (kind && kind !== tower) || gold < towers[tower].price || pads.some(p => p.tower?.kind === tower)) return null
  if (selected) return {button: tower, title: choice, text: benefit}
  const pad = pads[site].tower ? pads.find(p => !p.tower) : pads[site]
  return pad ? {pad, title, text} : null
}

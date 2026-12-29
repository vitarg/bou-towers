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

export function trackHeroAction(practice, event, data) {
  if (event === 'skill') {
    practice[data] = true
    return true
  }
  // Cavalry is the last chance to try Dash if the hero has not fired yet.
  if (!practice.engaged && (event === 'assist' || (event === 'spawn' && data.kind === 'cavalry'))) {
    practice.engaged = true
    return true
  }
  return false
}

function heroLesson({ hero, map, pads, wave, state }, ui) {
  const { practice, compact } = ui
  if (!ui.heroTutorial || !practice || wave > 1 || ui.selected || ui.kind) return null
  const key = name => compact ? '' : ' · ' + name
  const [dash, trail] = heroes.zelimkhan.skills
  const ridge = map.paths[0][5]
  if (state === 'ready') {
    if (wave) return null
    if (!practice.moved) return {
      point: ridge,
      title: t('Ведите Зелимхана', 'Move Zelimkhan'),
      text: t('Нажмите на землю у метки. Зелимхан стреляет сам.', 'Tap the marked spot. Zelimkhan fires on his own.'),
    }
    if (!practice.found) return {
      button: 'findHero', icon: 'locate',
      title: t('Найти героя', 'Find the hero') + key('G'),
      text: t('Нажмите на прицел, чтобы вернуть Зелимхана в кадр.', 'Tap the crosshair to bring Zelimkhan back into view.'),
    }
    if (!pads.some(p => p.tower)) return {
      title: t('Поддержите героя', 'Back up the hero'),
      text: t('До начала волны поставьте башни, чтобы прикрыть обе дороги.', 'Build towers to cover both roads before the wave starts.'),
    }
    return null
  }
  if (state !== 'active') return null
  if (ui.aiming) {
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
    text: t('Нажмите, чтобы 6 секунд бежать и стрелять вдвое быстрее.', 'Tap to run and fire twice as fast for 6 seconds.'),
  }
  if (wave === 1 && !practice[trail.icon] && !hero.cooldowns[1]) return {
    button: 'aim', icon: trail.icon, title: trail.name + key('E'),
    text: t('Нажмите и укажите цель или перетащите значок. Бег ускорится втрое.', 'Tap and pick a spot or drag the icon there to run at triple speed.'),
  }
  return null
}

export function tutorialStep(battle, ui) {
  const { index, state, wave, pads, gold, paused } = battle
  const { selected, kind } = ui
  if (paused || ui.home || ui.modal) return null
  if (index === 1) return heroLesson(battle, ui)
  if (!ui.tutorial || index !== 0 || state !== 'ready' || wave >= 4) return null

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

  if (selected?.tower) return null
  if (wave === 0 && pads.some(p => p.tower)) {
    if (selected || kind) return null
    return {
      button: 'start',
      title: t('Начните волну', 'Start the wave'),
      text: t('Башни стреляют сами.', 'Towers fire on their own.'),
    }
  }

  const {tower, site, title, text, choice, benefit} = buildingLesson(wave)
  if ((kind && kind !== tower) || gold < towers[tower].price || pads.some(p => p.tower?.kind === tower)) return null
  if (selected) return {button: tower, title: choice, text: benefit}
  const pad = pads[site].tower ? pads.find(p => !p.tower) : pads[site]
  return pad ? {pad, title, text} : null
}

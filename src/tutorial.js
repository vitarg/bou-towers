import { towers } from './campaign.js'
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

// Use the actual defences so selling, restoring or building early needs no separate progress counter.
export function tutorialStep(battle, ui) {
  const { index, state, wave, pads, gold, paused } = battle
  const { selected, kind } = ui
  if (!ui.tutorial || index !== 0 || state !== 'ready' || wave >= 4 ||
      paused || ui.home || ui.modal) return null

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

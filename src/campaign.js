import { t } from './language.js'

export const heroes = {
  zelimkhan: {
    get name() { return t('Зелимхан', 'Zelimkhan') }, color:'#83f6c1', cloth:'#08705c',
    get role() { return t('Быстро добегает до места прорыва', 'Runs to gaps in your defences') },
    skills: [
      { icon:'dash', get name() { return t('Ускорение', 'Speed boost') },
        get info() { return t('6 секунд бежит и стреляет вдвое быстрее. Нажмите на землю, чтобы выбрать путь.', 'Runs and fires twice as fast for 6 seconds. Tap the ground to choose where to go.') } },
      { icon:'trail', get name() { return t('Горная тропа', 'Mountain trail') },
        get info() { return t('Бежит к выбранной точке втрое быстрее обычного.', 'Runs to the chosen spot at triple speed.') } },
    ],
  },
  idris: {
    get name() { return t('Идрис', 'Idris') }, color:'#ffce82', cloth:'#ab4d1f',
    get role() { return t('Ускоряет огонь башен и отмечает врагов', 'Helps towers fire faster and marks enemies') },
    skills: [
      { icon:'chime', get name() { return t('Перезвон', 'Chime') }, range:4.5,
        get info() { return t('6 секунд башни рядом с Идрисом атакуют на 50% чаще.', 'Towers near Idris attack 50% faster for 6 seconds.') } },
      { icon:'flag', get name() { return t('Метка', 'Mark') }, range:3,
        get info() { return t('5 секунд враги у флажка получают на 20% больше урона.', 'Enemies near the flag take 20% more damage for 5 seconds.') } },
    ],
  },
}

// Each victory adds one hero to the following chapters, never to earlier ones.
export const heroKinds = ['zelimkhan','idris']
export const availableHeroes = index => heroKinds.slice(0,index)

export function readProgress(completed, choice) {
  const done = Math.min(maps.length, Math.max(0, Math.floor(Number(completed) || 0)))
  // Old saves numbered the heroes 0, 1, 2. Only 2 meant Idris.
  const hero = choice==='2' || choice==='idris' ? 'idris' : 'zelimkhan'
  return { done, hero, index:Math.min(done, maps.length-1) }
}

export const towers = {
  archer: {
    get name() { return t('Лучники', 'Archers') }, price: 75, upgrade: 85, width: 1.72, get role() { return t('Замедление', 'Slow enemies') },
    get info() { return t('Частые попадания замедляют цель на 40% на 1,6 с. Ставьте у поворота перед другими башнями.', 'Arrows slow enemies by 40% for 1.6 seconds. Build near a bend before your other towers.') },
    get bonus() { return t('Второй лучник. Стрельба вдвое чаще, замедление на 50%.', 'A second archer doubles the firing rate and slows enemies by 50%.') },
    levels: [{ range: 4.8, damage: 12, delay: .49, slow: .60 }, { range: 5.35, damage: 12, delay: .245, slow: .50 }],
  },
  rifle: {
    get name() { return t('Стрелки', 'Riflemen') }, price: 105, upgrade: 110, width: 1.8, get role() { return t('Дальний бой', 'Long range') },
    get info() { return t('Бьют в первую очередь по коннице, затем по гвардии. Пробивают защиту гвардейцев.', 'Target cavalry first, then guards. Shots ignore guard armor.') },
    get bonus() { return t('Усиленный залп. Выше урон и дальность, быстрее перезарядка.', 'A stronger volley deals more damage, reaches farther and reloads faster.') },
    levels: [{ range: 6.45, damage: 49, delay: 1.65 }, { range: 7.15, damage: 82, delay: 1.4 }],
  },
  cannon: {
    get name() { return t('Пушка', 'Cannon') }, price: 130, upgrade: 125, width: 2.05, get role() { return t('По площади', 'Area damage') },
    get info() { return t('Бьёт по скоплениям в радиусе 1,65 м. Особенно полезна, когда отряды идут плотным строем.', 'Hits all enemies within 1.65 m of impact. Most effective against tightly packed groups.') },
    get bonus() { return t('Тяжёлые ядра. Больше урон, радиус попадания до 2,1 м.', 'Heavier cannonballs deal more damage within a wider radius of 2.1 m.') },
    levels: [{ range: 5.2, damage: 40, delay: 2.45, splash: 1.65 }, { range: 5.65, damage: 67, delay: 2.3, splash: 2.1 }],
  },
}

export const units = {
  infantry: { get name() { return t('Пехота', 'Infantry') }, hp: 82, speed: 1.25, damage: 1, gold: 3, get hint() { return t('Идёт строем. Пушка накроет сразу несколько солдат.', 'March in formation. A cannon can hit several soldiers at once.') } },
  guard: { get name() { return t('Гвардия', 'Guards') }, hp: 156, speed: 1.08, damage: 2, gold: 6, get hint() { return t('Защита снижает урон стрел. Нужны стрелки с ружьями.', 'Armor reduces arrow damage. Use riflemen to break through.') } },
  cavalry: { get name() { return t('Конница', 'Cavalry') }, hp: 113, speed: 2.18, damage: 2, gold: 5, horse: true, get hint() { return t('Быстро проходит обстрел. Поставьте лучников перед стрелками.', 'Fast enough to outrun your defenses. Place archers ahead of riflemen.') } },
  officer: { get name() { return t('Командир', 'Commander') }, hp: 500, speed: 1.63, damage: 5, gold: 12, horse: true, get hint() { return t('Ведёт конницу. Замедлите его и усильте стрелков.', 'Leads the cavalry. Slow him down and upgrade your riflemen.') } },
}

// Отряд задаётся маршрутом, временем выхода, числом бойцов и интервалом.
const group = (kind, path, start, count, gap) => ({ kind, path, start, count, gap })
const foot = (path, start, count, gap = 1.35) => group('infantry', path, start, count, gap)
const guard = (path, start, count, gap = 2.4) => group('guard', path, start, count, gap)
const horse = (path, start, count, gap = 1.65) => group('cavalry', path, start, count, gap)
const chief = (path, start) => group('officer', path, start, 1, 0)
const pass = [[-18.7,-6.7],[-14,-6],[-8.3,-5.7],[-6.35,-3.3],[-6.5,.4],[-5.7,4.35],[-3.4,5.95],[-.65,5.55],[1.05,3.1],[.85,-1.15],[1.45,-4.45],[4,-6],[6.4,-5.05],[7.5,-2.65],[7.65,.45],[9.65,1.9],[11.35,.4],[11.1,-2.4]]
const gorge = [[2.6,.6],[5,3.4],[7.85,4.85],[10.1,4.05],[11.15,1.8],[10.6,-1.9]]
const ridge = [[-18.7,-7.3],[-14.3,-6.55],[-10.6,-6.4],[-7.85,-4.35],[-6.6,-.7],[-3.9,.55],[-1.6,-.1],[.75,-.6],...gorge]
const ford = [[-14,6.5],[-10.8,5.6],[-7.65,4.7],[-4.1,6.25],[-1.45,6.8],[.65,5.45],[.95,2.3],...gorge]
const longWay = [[17.8,-7.4],[14,-6.5],[9.25,-6.4],[6.3,-5.45],[5.9,-2.95],[7.75,-.5],[7.2,2.4],[3.9,3.25],[1.1,1.85],[-.2,-1.15],[-.65,-4.8],[-3.3,-6.9],[-6.1,-5.1],[-6.8,-2.1],[-8.95,-.35],[-11.25,-1.75],[-11.25,-3.1]]
const ravine = [[13.4,7.15],[9.1,6.85],[4.3,7.62],[1.45,7.22],[-1.25,4.65],[-4.05,3.65],[-7,4.65],[-9.55,3.25],[-11.25,-1.75],[-11.25,-3.1]]

export const maps = [
  {
    get name() { return t('Долина Аргуна', 'Argun Valley') }, numeral: 'I', year: 1842, hp: 20, coins: 260, bonus: 20,
    get hint() { return t('На излучине одна башня достаёт сразу до нескольких участков дороги.', 'Build on the inside of a bend to cover several stretches of road with one tower.') },
    village: [13.1,-4.8], paths: [pass], get gates() { return t(['Перевал'], ['Pass']) },
    river: [[-5,-24],[-8,-15],[-11,-10],[-11.8,-6],[-12.6,-1],[-11.75,3],[-11.25,6.5],[-14.1,12],[-12,19],[-6,30]],
    pads: [[-8.95,-2.25],[-3.3,-4.65],[-2.9,2.15],[-8.25,5.35],[3.85,4.8],[4.2,-2.25],[8.15,5.45]],
    waves: [
      [foot(0,0,6,2.3),foot(0,17,5,2)],
      [foot(0,0,11,1.1),foot(0,15,12,1.08)],
      [foot(0,0,7),horse(0,9,4,2.1),foot(0,19,7),horse(0,30,3)],
      [guard(0,0,4),foot(0,1.2,7,1.2),guard(0,14,4),foot(0,15,9),horse(0,27,5)],
      [foot(0,0,12,1.06),guard(0,2,5),horse(0,14,6),guard(0,22,6),foot(0,23,10),chief(0,31)],
    ],
  },
  {
    get name() { return t('Два перевала', 'Twin Passes') }, numeral: 'II', year: 1843, hp: 18, coins: 420, bonus: 21,
    get hint() { return t('Дороги сходятся у аула. Пушка накроет оба отряда. Оставьте запас на конницу у брода.', 'The roads meet near the village. A cannon can cover both. Save coins for cavalry at the ford.') },
    village: [12.6,-4.3], hero: [3.1,.05], paths: [ridge,ford], get gates() { return t(['Хребет','Брод'], ['Ridge','Ford']) },
    river: [[-17,-27],[-15,-16],[-13,-11],[-12,-7],[-11.9,-3],[-10.8,1.5],[-9.8,5],[-10.1,8.5],[-7.8,12],[-5,24]],
    pads: [[-8.95,-.63],[-4.4,-3.25],[-5.7,2.75],[-1.9,3.7],[1,-3.25],[5.35,.1],[3.1,6.5],[8.15,1.15],[13.2,3.55]],
    waves: [
      [foot(0,0,8,1.45),foot(1,7,6,1.7),horse(1,21,4,2.2)],
      [horse(1,0,4),guard(0,1,5),foot(1,10,8),horse(1,24,6)],
      [foot(0,0,14,1.05),foot(1,2,12,1.05),guard(1,18,6),horse(0,23,6)],
      [guard(0,0,7),horse(1,4,8),guard(1,17,7),horse(0,19,8),foot(0,22,9)],
      [foot(1,0,16,1),foot(0,1,14,1.1),guard(0,4,7),horse(1,12,5,1.75),guard(1,18,8),horse(0,19,7),chief(1,30)],
      [horse(0,0,8),horse(1,1,7),guard(0,6,10),foot(1,8,19,1),chief(1,12),guard(1,15,8),foot(0,21,12,1.15),chief(0,23),chief(1,34)],
    ],
  },
  {
    get name() { return t('Последний рубеж', 'Last Stand') }, numeral: 'III', year: 1844, hp: 16, coins: 510, bonus: 30,
    get paintedHint() { return t('Обход у светлых скал почти на 40 % короче Перевала. Поставьте лучников за подвесным мостом, а пушку за каменным.', 'The Shortcut by the pale rocks is nearly 40% shorter than the Pass. Place archers past the rope bridge and a cannon past the stone bridge.') },
    get hint() { return t('Обход почти на 40 % короче Перевала. Поставьте лучников у моста на Обходе, а пушку у моста на Перевале.', 'The Shortcut is nearly 40% shorter than the Pass. Place archers near the Shortcut bridge and a cannon near the Pass bridge.') },
    village: [-13.25,-5.5], hero: [-5.45, 1.65], paths: [longWay,ravine], get gates() { return t(['Перевал','Обход'], ['Pass','Shortcut']) },
    river: [[18,-26],[16,-16],[13.5,-10],[11.9,-6.4],[11.5,-2.3],[12,1],[11.8,4],[10.65,7],[10.9,11.8],[7,21]],
    pads: [[8.95,-3.45],[3.05,-2.3],[4,5.44],[1.3,4.25],[-3.5,-3],[-3.7,.7],[-5.35,6.7],[-7.85,1.75],[-8.84,-4.4],[-12.5,3.5]],
    waves: [
      [foot(0,0,9,1.1),horse(1,3,4,2.25),guard(0,17,3),horse(1,24,3,2.15)],
      [guard(0,0,6),foot(0,1,10),horse(1,6,4),horse(1,21,6)],
      [foot(1,0,10,1.1),horse(0,0,6),guard(1,13,4),guard(0,13,6),chief(1,28)],
      [guard(1,0,6),guard(0,0,7),horse(0,12,5),foot(1,18,6),horse(1,22,5),chief(0,26)],
      [foot(0,0,13,1),foot(1,0,13,1),guard(1,6,7),guard(0,12,8),horse(1,22,6,1.45),chief(1,31)],
      [horse(0,0,9),horse(1,0,9),chief(1,8),guard(0,9,9),guard(1,14,8),chief(0,22),horse(1,25,7),chief(1,35)],
      [guard(0,0,12),guard(1,0,9),foot(1,1,12,1.06),foot(0,3,18,1),chief(1,9),horse(0,12,11),horse(1,17,10),chief(0,21),chief(1,27),chief(0,34),chief(1,40)],
    ],
  },
]

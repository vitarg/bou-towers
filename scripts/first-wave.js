// Запускается через Playwriter в Chrome, отдельно от тестов игровой логики.
const assert = require('node:assert').strict
const field = { x: 200, y: 200, width: 320, height: 320 }

// Снимок видимой игры без счётчиков. Chrome сам декодирует PNG.
async function frame(tab) {
  const png = await tab.screenshot({ clip: field, scale: 'css', timeout: 45000 })
  const pixels = await tab.evaluate(async data => {
    const image = new Image()
    image.src = 'data:image/png;base64,' + data
    await image.decode()
    const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d', { willReadFrequently: true })
    ctx.drawImage(image, 0, 0)
    const area = (x, y, w, h) => Array.from(new Uint32Array(ctx.getImageData(x, y, w, h).data.buffer))
    // У улучшенной башни помост выше и лучники стоят дальше друг от друга.
    // Учитываем тень от знамени и тонмаппинг. У папахи бирюзовая ткань
    // сверху, тёмный мех снизу. Вода на пустой площадке даёт только бирюзу.
    function hat(x, y) {
      const rgba = ctx.getImageData(x, y, 16, 20).data
      let brown = 0, turquoise = 0
      for (let i = 0; i < rgba.length; i += 4) {
        const r = rgba[i], g = rgba[i+1], b = rgba[i+2]
        if (i >= 16*5*4 && r < 93 && g < 74 && b < 73 && r >= g+3 && r >= b+3) brown++
        if (i < 16*11*4 && g > 72 && g >= r+31 && b >= r+19 && b < g+19) turquoise++
      }
      return brown > 40 && turquoise >= 18
    }
    // Облака двигают тени даже над пустым мостом. Проверяем ещё и полоску
    // здоровья над бойцом. После попадания лучника она меняет цвет.
    const hp = ctx.getImageData(55, 60, 95, 29).data
    let infantry = 0
    for (let i=0; i<hp.length; i+=4) {
      const r=hp[i], g=hp[i+1], b=hp[i+2]
      if ((Math.abs(r-242)<18 && Math.abs(g-94)<16 && Math.abs(b-70)<14) ||
          (Math.abs(r-124)<16 && Math.abs(g-235)<16 && Math.abs(b-231)<16)) infantry++
    }
    return {
      infantry,
      bridge: area(84, 94, 47, 30),
      river: area(55, 180, 60, 110),
      archers: hat(152, 60) && hat(177, 50) ? 2 : Number(hat(168, 81))
    }
  }, png.toString('base64'))
  return { png, ...pixels }
}

function changes(a, b) {
  return a.reduce((count, pixel, i) => count + (pixel !== b[i]), 0)
}

// Время до моста зависит от скорости отрисовки. Ждём изменений самого поля.
async function waitForFrame(tab, matches, message, timeout = 15000) {
  const deadline = Date.now() + timeout
  do {
    if (matches(await frame(tab))) return
    await new Promise(resolve => setTimeout(resolve, 200))
  } while (Date.now() < deadline)
  throw new Error(message)
}

// Кнопки обновляются в обработчике нажатия. Дожидаемся, пока браузер
// покажет и соответствующий кадр поля, в том числе при медленной отрисовке.
async function afterDraw(tab) {
  await tab.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
}

// Проверяем потерю контекста только у игрового холста в тестовой вкладке.
// При смене размера Three.js освобождает старые цели отрисовки.
async function restore(tab) {
  const canvas = tab.locator('#world')
  await canvas.evaluate(el => new Promise((resolve, reject) => {
    const ext = el.getContext('webgl2').getExtension('WEBGL_lose_context')
    if (!ext) return reject(new Error('В браузере нет WEBGL_lose_context'))
    const timer = setTimeout(() => reject(new Error('WebGL не восстановился')), 20000)
    el.addEventListener('webglcontextlost', () => setTimeout(() => ext.restoreContext(), 0), { once: true })
    el.addEventListener('webglcontextrestored', () => {
      clearTimeout(timer)
      resolve()
    }, { once: true })
    ext.loseContext()
  }))
  await tab.locator('#arrival.ready').waitFor({ state: 'attached', timeout: 45000 })
  for (const width of [1280, 1440]) {
    await tab.setViewportSize({ width, height: width * 5 / 8 })
    await afterDraw(tab)
    const code = await canvas.evaluate(el => el.getContext('webgl2').getError())
    assert.equal(code, 0, 'Ошибка WebGL после восстановления и смены размера')
  }
}

async function play(file) {
  const tab = await context.newPage()
  const button = name => tab.getByRole('button', { name })
  const tutorial = tab.getByRole('complementary', { name: 'Обучение' })
  const lesson = name => tutorial.getByRole('heading', { name }).waitFor()
  const gold = () => tab.locator('#gold').innerText()
  const requests = []
  let step = 'загрузка «Долины Аргуна»'
  async function logs() {
    const messages = await getLatestLogs({ page: tab, sinceLastCall: true })
    if (messages.length) console.log(messages)
  }
  async function click(name) {
    if (name === 'площадка') await tab.mouse.click(403, 399)
    else await button(name).click()
    await logs()
  }
  try {
    tab.setDefaultTimeout(20000)
    await tab.setViewportSize({ width: 1440, height: 900 })
    if (file === 'play.html') {
      // Загружаем файл с диска в пустую вкладку. Отключаем сеть только в ней.
      const cdp = await getCDPSession({ page: tab })
      await cdp.send('Network.emulateNetworkConditions', {
        offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0
      })
      await tab.route(/^https?:/, route => {
        requests.push(route.request().url())
        return route.abort()
      })
      await tab.setContent(require('node:fs').readFileSync('dist/play.html', 'utf8'))
    } else await tab.goto(state.url + file, { waitUntil: 'domcontentloaded' })
    await logs()
    await tab.locator('#arrival.ready').waitFor({ state: 'attached' })
    step = 'переход из главного меню к игровому полю'
    await tab.getByRole('heading', { name: /Горные башни|Mountain Towers/i }).waitFor()
    assert.equal(await button(/Начать волну|Start wave/).count(), 0)
    await click(/^(Играть|Play)$/)
    await tab.getByRole('heading', { name: /Долина Аргуна|Argun Valley/ }).waitFor()
    await snapshot({ page: tab })
    await ghostCursor.hide({ page: tab })
    if (await button(/^RU$/).isVisible()) await click(/^RU$/)
    if (await button(/^Выключить звук/).isVisible()) await click(/^Выключить звук/)
    await tab.getByRole('heading', { name: 'Долина Аргуна' }).waitFor()
    assert.equal(await gold(), '260')

    step = 'пропуск обучения и возврат через справку'
    await lesson('Защитите аул')
    await click(/^Пропустить обучение$/)
    assert(await tutorial.isHidden())
    await click(/^Как играть/)
    const help = tab.getByRole('dialog')
    assert.equal(await help.locator('details[open]').count(), 1)
    const keys = help.locator('details[data-keys]')
    await keys.locator('summary').press('Enter')
    assert(await keys.getByText('Скорость боя').isVisible())
    await help.locator('#dismiss').press('Shift+Tab')
    assert(await help.locator('button:focus').last().evaluate(el => el.dataset.act === 'resume'))
    await click(/^Включить обучение в первой главе$/)
    await lesson('Защитите аул')
    assert.equal(await gold(), '260')

    step = 'время выхода двух групп пехоты'
    await click(/^Разведка$/)
    const scout = tab.getByRole('dialog')
    const times = await scout.locator('time').allTextContents()
    assert.deepEqual([...times], ['Сразу', 'Через 17 с'])
    assert.equal(await scout.locator('.routes h3 b').innerText(), '×11')
    await click(/^К карте$/)
    assert(await tab.locator('#scouts').evaluate(el => document.activeElement === el))

    step = 'выбор площадки внутри первого изгиба и отмена без покупки'
    const wheel = tab.locator('#build')
    assert(await wheel.isHidden())
    assert.equal((await frame(tab)).archers, 0, 'На пустой площадке не должно быть лучников')
    await click('площадка')
    await wheel.waitFor()
    await lesson('Выберите лучников')
    assert.equal(await wheel.getByRole('button').count(), 3)
    for (const name of [/Лучники.*75/, /Стрелки.*105/, /Пушка.*130/])
      assert(await wheel.getByRole('button', { name }).isVisible(), String(name))
    await tab.keyboard.press('Escape')
    await wheel.waitFor({ state: 'hidden' })
    await lesson('Защитите аул')
    assert.equal(await gold(), '260')

    // Проверяем нажатие по крыше, цене и стене. Лучников оставляем на первую волну.
    for (const [name, u, v, price] of [
      ['Стрелки', .5, .08, 105], ['Пушка', .73, .75, 130], ['Лучники', .22, .62, 75]
    ]) {
      step = 'покупка через кольцо · ' + name
      await click('площадка')
      await wheel.waitFor()
      await afterDraw(tab)
      const { x, y, width, height } = await wheel.boundingBox()
      await tab.mouse.click(x + width * u, y + height * v)
      await wheel.waitFor({ state: 'hidden' })
      assert.equal(await gold(), String(260 - price))
      if (name === 'Лучники') break
      await click('площадка')
      assert(await tab.getByRole('heading', { name: new RegExp('^' + name) }).isVisible())
      await click(/^Продать/)
      assert.equal(await gold(), '260')
    }
    step = 'выход пехоты на мост'
    await lesson('Начните волну')
    await click(/^Начать волну/)
    await button(/В бою/).waitFor()
    assert(await tutorial.isHidden())
    const empty = await frame(tab)
    await waitForFrame(tab, shot => shot.infantry >= 8 && changes(empty.bridge, shot.bridge) >= 100,
      'Пехота не дошла до моста', 45000)

    step = 'пауза на мосту'
    await click(/^Пауза/)
    await button(/^Продолжить · P/).waitFor()
    await afterDraw(tab)
    const paused = await frame(tab)
    const fps = await tab.locator('#fps').innerText()
    assert(changes(empty.bridge, paused.bridge) >= 100, 'На мосту нет пехоты')
    assert.equal(paused.archers, 1, 'На башне должен быть один лучник')
    await tab.waitForTimeout(1000)
    assert(paused.png.equals((await frame(tab)).png), 'За секунду паузы поле изменилось')
    assert.equal(await tab.locator('#fps').innerText(), fps, 'Время паузы попало в замер частоты кадров')

    step = 'возврат из главного меню на паузу'
    const coins = await gold()
    await click(/^Главное меню$/)
    await click(/^Как играть$/)
    await click(/^Главное меню$/)
    await click(/^Продолжить$/)
    await button(/^Продолжить · P/).waitFor()
    assert.equal(await gold(), coins)
    assert.equal((await frame(tab)).archers, 1, 'После меню пропала башня')

    if (state.restore) {
      step = 'восстановление WebGL на паузе'
      const balance = await gold()
      await restore(tab)
      await button(/^Продолжить · P/).waitFor()
      assert.equal(await gold(), balance)
      assert.equal((await frame(tab)).archers, 1, 'После восстановления пропал лучник')
      console.log('WebGL восстановлен. Пауза, монеты и лучник на месте.')
    }

    step = 'продолжение боя'
    await click(/^Продолжить · P/)
    await button(/В бою/).waitFor()
    await waitForFrame(tab, shot => changes(paused.bridge, shot.bridge) >= 100, 'Пехота не пошла')
    await waitForFrame(tab, shot => changes(paused.river, shot.river) >= 100, 'Пена не движется')

    step = 'подсказка скорости после первого выстрела'
    const suggestedSpeed = tab.locator('#speed.suggested')
    await suggestedSpeed.waitFor()
    await click(/^1×/)
    assert.equal(await tab.locator('#speed').getAttribute('aria-pressed'), 'true')
    await click(/^2×/)
    assert.equal(await tab.locator('#speed').getAttribute('aria-pressed'), 'false')
    assert(await suggestedSpeed.isHidden(), 'После смены скорости подсказка осталась')

    step = 'улучшение лучников за 85 монет'
    await click('площадка')
    // Сверяем счётчик в начале и конце одного клика. Между кадрами может прийти награда.
    const purchase = await tab.locator('#gold').evaluateHandle(counter => {
      const balance = {}
      window.addEventListener('click', () => { balance.before = Number(counter.textContent) }, { capture: true, once: true })
      window.addEventListener('click', () => { balance.after = Number(counter.textContent) }, { once: true })
      return balance
    })
    await click(/^Улучшить 85/)
    const { before, after } = await purchase.jsonValue()
    assert.equal(before - after, 85, 'Счётчик монет должен уменьшиться на 85')
    await tab.getByRole('heading', { name: 'Лучники · II уровень' }).waitFor()
    await tab.getByText(/^Максимальный уровень\. Второй лучник/).waitFor()

    step = 'пауза с открытой карточкой на телефоне'
    await tab.setViewportSize({ width: 390, height: 844 })
    await afterDraw(tab)
    const pause = await tab.locator('#start').boundingBox()
    const sell = await button(/^Продать/).boundingBox()
    assert(sell.y + sell.height < pause.y && sell.x < pause.x, 'Продажа должна быть выше и левее паузы')
    await tab.mouse.click(pause.x + pause.width / 2, pause.y + pause.height / 2)
    await button(/^Продолжить · P/).waitFor()
    assert(await tab.getByRole('heading', { name: 'Лучники · II уровень' }).isVisible())
    assert(await button(/^Продать/).isDisabled())
    await tab.setViewportSize({ width: 1440, height: 900 })
    await click(/^Продолжить · P/)
    await click(/^Отменить выбор/)
    await waitForFrame(tab, shot => shot.archers === 2, 'На башне должны быть два лучника')
    step = 'проверка автономной работы'
    assert.equal(requests.length, 0, 'Автономная сборка запросила ресурсы')
    console.log(`${file || 'Исходники'} — 260 → 185 монет, пауза, движение пехоты и пены, улучшение за 85, два лучника`)
  } catch (error) {
    throw new Error(`${file || 'Исходники'} — ${step}. ${error.message}` +
      (requests.length ? ` Запросы: ${requests.join(', ')}` : ''))
  } finally {
    await tab.close()
  }
}

if (state.dist) {
  await play('index.html')
  await play('play.html')
} else await play('')

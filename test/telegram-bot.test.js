import assert from 'node:assert/strict'
import test from 'node:test'
import { bindGroup, handleMessage, telegram } from '../telegram/bot.js'
import { validateDraft } from '../telegram/codex.js'

const config = { username: 'BouBot', chatId: -7 }
const message = {
  chat: { id: -7, type: 'supergroup' }, from: { is_bot: false, username: 'not_for_github' },
  message_id: 21, text: '/bug@BouBot Только на телефоне',
  reply_to_message: { message_id: 20, text: 'После паузы не видно башни' },
}
const draft = {
  status: 'save', kind: 'bug', topic: 'towers', title: 'Башня после паузы',
  description: 'На телефоне после паузы исчезает башня.',
  check: 'Построй башню и поставь бой на паузу.', expected: 'Башня остаётся на месте.',
}
const proposal = {
  kind: 'idea', status: 'save', topic: 'heroes', title: 'Цвет плаща героя',
  description: 'Выбери цвет плаща. Так ты быстрее узнаешь героя в толпе.',
  check: 'Сделай плащ красным и найди героя в отряде.', expected: '',
}
const titles = { idea: ['Два моста'], bug: ['Пауза'] }

test('Привязка требует одноразовую команду от человека в группе и не теряет следующую команду', async () => {
  const command = '/bind@BouBot code'
  const valid = { ...message, text: command }
  const batch = [
    { ...valid, chat: { type: 'private' } }, { ...valid, from: { is_bot: true } },
    { ...valid, forward_origin: {} }, { ...valid, text: '/bind@BouBot other' }, valid, message,
  ]
  const calls = []
  const api = async (method, body) => {
    calls.push([method, body])
    return batch.map((message, index) => ({ update_id: index + 10, message }))
  }
  assert.equal(await bindGroup(api, command, Date.now() + 5000), -7)
  assert.equal(calls.length, 2)
  assert.equal(calls[1][1].offset, 15)
  assert.equal(calls[1][1].timeout, 0)
  await assert.rejects(bindGroup(api, command, 0), /истекло/)
  assert.equal(calls.length, 2)
})

test('В Codex уходят только тип, текст, ответ и названия. Подтверждение приходит после записи', async () => {
  const calls = []
  const url = 'https://github.com/vitarg/bou-towers/blob/main/BUGS.md'
  const services = {
    getTitles(key) { calls.push(key); return titles },
    makeDrafts(input, titles) { calls.push([input, titles]); return [validateDraft(input.kind, draft)] },
    publish(entries, key) { calls.push([entries, key]); return [{ duplicate: false, url }] },
  }
  const send = async (method, body) => calls.push([method, body])
  await handleMessage({ ...message, text: 'Обсуждаем баги' }, config, send, services)
  await handleMessage({ ...message, chat: { type: 'group', id: -10 } }, config, send, services)
  assert.equal(calls.length, 0)
  await handleMessage(message, config, send, services)
  assert.equal(calls.length, 4)
  assert.match(calls[0], /^[a-f0-9]{32}$/)
  assert.deepEqual(calls[1], [{ kind: 'bug', text: 'Только на телефоне', reply: message.reply_to_message.text }, titles])
  assert.deepEqual(calls[2], [[validateDraft('bug', draft)], calls[0]])
  assert.equal(calls[3][0], 'sendMessage')
  assert.equal(calls[3][1].chat_id, config.chatId)
  assert.equal(calls[3][1].reply_parameters.message_id, message.message_id)
  assert.equal(calls[3][1].text, 'Ошибка записана — ' + draft.title)
  assert.equal(calls[3][1].entities[0].url, url)
})

test('Один /save разбирает смешанный список, сохраняет допустимые пункты вместе и даёт ссылки по порядку', async () => {
  const calls = []
  const services = {
    getTitles: () => titles,
    makeDrafts(input, catalog) {
      calls.push([input, catalog])
      return [draft, { status: 'blocked' }, proposal, { status: 'duplicate' }, { status: 'unclear' }]
        .map(item => validateDraft(input.kind, item))
    },
    publish(entries) {
      calls.push(entries.map(entry => entry.kind))
      return [{ url: 'https://example.org/bug' }, { url: 'https://example.org/idea' }]
    },
  }
  const text = 'Ещё хочется выбирать цвет плаща героя.'
  await handleMessage({ ...message, text: '/save ' + text }, config, (_, body) => calls.push(body), services)
  assert.equal(calls.length, 3)
  assert.deepEqual(calls[0], [{ kind: 'auto', text, reply: message.reply_to_message.text }, titles])
  assert.deepEqual(calls[1], ['bug', 'idea'])
  const result = calls[2]
  assert.match(result.text, /1\. Ошибка записана.*2\. В игре нельзя.*3\. Идея сохранена.*4\. Похожая.*5\. Пропущено/s)
  assert.deepEqual(result.entities.map(({ url, offset, length }) => [url, result.text.slice(offset, offset + length)]),
    [['https://example.org/bug', draft.title], ['https://example.org/idea', proposal.title]])
})

test('При повторе после проверки и при сбое публикации бот не сообщает об успешном добавлении', async () => {
  const services = {
    getTitles: () => titles,
    makeDrafts: () => [draft, proposal],
    publish: () => null,
  }
  const answers = []
  const send = (_, { text }) => answers.push(text)
  await handleMessage({ ...message, text: '/save' }, config, send, services)
  services.publish = () => { throw new Error('secret') }
  await handleMessage({ ...message, text: '/save' }, config, send, services)
  assert.match(answers[0], /уже сохранено/)
  assert.match(answers[1], /Не удалось подтвердить/)
  assert.doesNotMatch(answers[1], /secret|записана/)
})

test('Длинный ответ делится между пунктами и сохраняет ссылки на названия', async () => {
  const entries = Array.from({ length: 60 }, (_, i) => ({ ...proposal, title: 'Плащ ' + i + ' ' + 'а'.repeat(70) }))
  const services = {
    getTitles: () => titles,
    makeDrafts: () => entries,
    publish: items => items.map((_, i) => ({ url: 'https://example.org/' + i })),
  }
  const messages = []
  await handleMessage({ ...message, text: '/save' }, config, (_, body) => messages.push(body), services)
  assert.ok(messages.length > 1)
  assert.ok(messages.every(body => body.text.length <= 4096))
  const links = messages.flatMap(({ entities, text }) =>
    entities.map(({ offset, length, url }) => [text.slice(offset, offset + length), url]))
  assert.deepEqual(links, entries.map((entry, i) => [entry.title, 'https://example.org/' + i]))
})

test('Дубли и отказы не публикуются, ошибки не показывают содержимое запроса', async () => {
  let published = 0
  let edited = 0
  const services = {
    getTitles: () => null,
    makeDrafts() { edited++; return [{ error: 'Уточните' }] },
    publish() { published++ },
  }
  const answers = []
  const send = (_, { text }) => answers.push(text)
  await handleMessage(message, config, send, services)
  assert.equal(edited, 0)
  services.getTitles = () => titles
  await handleMessage(message, config, send, services)
  services.makeDrafts = () => { throw new Error('secret') }
  await handleMessage(message, config, send, services)
  assert.equal(published, 0)
  assert.match(answers[0], /уже сохранено/)
  assert.equal(answers[1], 'Уточните')
  assert.match(answers[2], /Codex/)
  assert.ok(!answers[2].includes('secret'))
})

test('Проверка отклоняет опасный текст и не позволяет модели сменить тип записи или файл', () => {
  for (const description of ['## Новая глава', 'Текст\nЗаголовок', '<img>', 'user@example.com',
    'test.com', 'Токен: что-то', 'Текст\u202e', 'а'.repeat(451), '[Карта](https://example.org)', ' - Список', '1) Шаг']) {
    assert.ok(validateDraft('auto', { ...proposal, description }).error, description)
  }
  for (const description of ['Нарисовать глаза', 'У героя виден рот', 'Добавить музыку', 'Дать магию']) {
    assert.match(validateDraft('auto', { ...proposal, description }).error, /нельзя/)
  }
  assert.equal(validateDraft('bug', { ...draft, description: 'В меню слышна музыка.' }).kind, 'bug')
  assert.throws(() => validateDraft('auto', { ...proposal, topic: '../src' }))
  assert.throws(() => validateDraft('auto', { ...proposal, kind: 'code' }))
  assert.ok(validateDraft('idea', draft).error)
  assert.ok(validateDraft('bug', proposal).error)
  const idea = validateDraft('idea', { ...proposal, path: 'README.md' })
  assert.equal(idea.kind, 'idea')
  assert.equal(idea.path, undefined)
  assert.equal(idea.expected, undefined)
})

test('При сетевой ошибке адрес с токеном и описание от Telegram не попадают в ошибку', async () => {
  const offline = telegram('secret', url => { throw new Error(url) })
  await assert.rejects(offline('getMe'), { message: 'Нет связи с Telegram' })
  const denied = telegram('secret', () => Response.json({ ok: false, error_code: 401, description: 'secret' }))
  await assert.rejects(denied('getMe'), { code: 401, message: 'Telegram отклонил запрос' })
})

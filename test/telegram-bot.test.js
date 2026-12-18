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
  status: 'save', topic: 'towers', title: 'Башня после паузы',
  description: 'На телефоне после паузы исчезает башня.',
  check: 'Построй башню и поставь бой на паузу.', expected: 'Башня остаётся на месте.',
}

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
    getTitles(kind, key) { calls.push([kind, key]); return ['Пауза'] },
    makeDraft(input, titles) { calls.push([input, titles]); return validateDraft(input.kind, draft) },
    publish(entry, key) { calls.push([entry, key]); return { duplicate: false, url } },
  }
  const send = async (method, body) => calls.push([method, body])
  await handleMessage({ ...message, text: 'Обсуждаем баги' }, config, send, services)
  await handleMessage({ ...message, chat: { type: 'group', id: -10 } }, config, send, services)
  assert.equal(calls.length, 0)
  await handleMessage(message, config, send, services)
  assert.equal(calls.length, 4)
  assert.match(calls[0][1], /^[a-f0-9]{32}$/)
  assert.deepEqual(calls[1], [{ kind: 'bug', text: 'Только на телефоне', reply: message.reply_to_message.text }, ['Пауза']])
  assert.deepEqual(calls[2], [validateDraft('bug', draft), calls[0][1]])
  assert.equal(calls[3][0], 'sendMessage')
  assert.equal(calls[3][1].chat_id, config.chatId)
  assert.equal(calls[3][1].reply_parameters.message_id, message.message_id)
  assert.equal(calls[3][1].text, 'Ошибка записана.\n' + url)
})

test('Дубли и отказы не публикуются, ошибки не показывают содержимое запроса', async () => {
  let published = 0
  let edited = 0
  const services = {
    getTitles: () => null,
    makeDraft() { edited++; return { error: 'Уточните' } },
    publish() { published++ },
  }
  const answers = []
  const send = (_, { text }) => answers.push(text)
  await handleMessage(message, config, send, services)
  assert.equal(edited, 0)
  services.getTitles = () => []
  await handleMessage(message, config, send, services)
  services.makeDraft = () => { throw new Error('secret') }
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
    assert.ok(validateDraft('idea', { ...draft, description }).error, description)
  }
  for (const description of ['Нарисовать глаза', 'У героя виден рот', 'Добавить музыку', 'Дать магию']) {
    assert.match(validateDraft('idea', { ...draft, description }).error, /нельзя/)
  }
  assert.equal(validateDraft('bug', { ...draft, description: 'В меню слышна музыка.' }).kind, 'bug')
  assert.throws(() => validateDraft('idea', { ...draft, topic: '../src' }))
  const idea = validateDraft('idea', { ...draft, kind: 'bug', path: 'README.md' })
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

import assert from 'node:assert/strict'
import test from 'node:test'
import { parseRequest } from '../telegram/request.js'

const config = { chatId: -123, username: 'Tower_Bot' }
const chat = { id: config.chatId, type: 'supergroup' }
const parse = (text, fields) => parseRequest({
  chat, message_id: 42, from: { is_bot: false }, text, ...fields,
}, config)

test('Бот принимает только явные команды от участников своей группы', () => {
  for (const fields of [
    { chat: { ...chat, id: -321 } }, { chat: { ...chat, type: 'private' } },
    { chat: { ...chat, type: 'channel' } }, { from: { is_bot: true } },
    { forward_origin: {} }, { forward_date: 123 }, { sender_chat: chat },
    { via_bot: {} }, { message_id: 0 },
  ]) assert.equal(parse('/idea Мост', fields), null)
  for (const text of [
    '/idea@another_bot Мост', '/bugfix', 'вот /bug', '@tower_bot привет',
    '/save@another_bot Текст', '/saved', 'дай /save', '@tower_bot сохранишь?', '@tower_bot сохранить',
    '@tower_bot2 добавь баг', '@tower_bot добавь багет', 'запиши это в идеи',
  ]) assert.equal(parse(text), null)
})

test('Для смешанного текста нужны /save или обращение «сохрани»', () => {
  const text = '1. Башня исчезает после паузы.\n2. Хорошо бы видеть дальность до постройки.'
  const auto = parse('/save ' + text)
  assert.deepEqual(auto, { kind: 'auto', text, reply: '', key: auto.key })
  assert.deepEqual(parse('/SAVE@Tower_Bot\n' + text), auto)
  assert.deepEqual(parse('@Tower_Bot, сохрани: ' + text), auto)
  const labeled = 'Баги: башня исчезла.\nИдеи: подсветить площадки.'
  assert.deepEqual(parse('@tower_bot сохрани\n' + labeled), parse('/save ' + labeled))
  const fields = { message_id: 43, reply_to_message: { message_id: 42, text } }
  assert.deepEqual(parse('@tower_bot сохрани', fields), { ...auto, text: '', reply: text })
  assert.deepEqual(parse('/save@tower_bot', fields), parse('@tower_bot сохрани', fields))
  assert.equal(parse('@tower_bot сохрани в идеи ' + text).kind, 'idea')
  assert.equal(parse('@tower_bot сохрани баг ' + text).kind, 'bug')
  assert.equal(parse('@tower_bot', fields), null)
  assert.equal(parse('/save', { ...fields, chat: { ...chat, id: -22 } }), null)
  assert.ok(parse('/save', { reply_to_message: { message_id: 4, text: 'токен: abc' } }).error)
})

test('Одинаковые команды и ответ на один источник дают один ключ для каждого раздела', () => {
  const idea = parse('/idea Мост', { chat: { ...chat, type: 'group' } })
  assert.match(idea.key, /^[a-f0-9]{32}$/)
  assert.deepEqual(idea, { kind: 'idea', text: 'Мост', reply: '', key: idea.key })
  assert.deepEqual(parse('/idea@tower_bot\nМост'), idea)
  assert.deepEqual(parse('@Tower_Bot, сохрани идею: Мост'), idea)
  const reply_to_message = {
    message_id: 42, caption: 'Мост', from: { username: 'secret' },
    reply_to_message: { text: 'ещё один секрет' },
  }
  const fields = { message_id: 43, reply_to_message }
  assert.deepEqual(parse('@tower_bot добавь это в идеи', fields), { ...idea, text: '', reply: 'Мост' })
  assert.deepEqual(parse('/idea', fields), { ...idea, text: '', reply: 'Мост' })
  assert.notEqual(parse('/bug Мост').key, idea.key)
  assert.notEqual(parse('/idea Мост', { message_id: 43 }).key, idea.key)
  const photo = { message_id: 9, photo: [] }
  assert.notEqual(parse('/idea Мост', { reply_to_message: photo }).key,
    parse('/idea Башня', { message_id: 43, reply_to_message: photo }).key)
})

test('К описанию ошибки добавляется только уточнение из команды', () => {
  const fields = { reply_to_message: { message_id: 5, text: 'Не вижу башню' } }
  const bug = parse('@tower_bot запиши это в баги. Воспроизводится только на айфоне', fields)
  assert.deepEqual(bug, { kind: 'bug', text: 'Воспроизводится только на айфоне', reply: 'Не вижу башню', key: bug.key })
  assert.deepEqual(parse('/bug@Tower_bot Воспроизводится только на айфоне', fields), bug)
  assert.deepEqual(parse(undefined, { caption: '@tower_bot добавь баг — Воспроизводится только на айфоне', ...fields }), bug)
})

test('Справка и пустые команды возвращают подсказку', () => {
  for (const text of ['/help', '/help@tower_bot', '/save', '@tower_bot сохрани', '/idea', '/bug', '@tower_bot добавь это в идеи']) {
    assert.match(parse(text).error, /\/save@Tower_Bot.*\/idea@Tower_Bot.*\/bug@Tower_Bot.*GitHub/)
  }
})

test('Секреты, контакты и длинные сообщения блокируются и в команде, и в ответе', () => {
  for (const value of [
    'test@example.org', '+7 (999) 222-33-44', '@someone', 'https://t.me/person',
    'tg://user?id=234', 'https://someone.t.me', '222-33-44',
    '123456789:ABCdefabcde_1234567890', 'пароль: qwerty', 'я'.repeat(4001),
  ]) {
    for (const result of [parse('/bug ' + value), parse('/idea', { reply_to_message: { message_id: 9, caption: value } })]) {
      assert.deepEqual(Object.keys(result), ['error'])
      assert.ok(!result.error.includes(value))
    }
  }
  assert.ok(parse('/idea Мост', { reply_to_message: { message_id: 9, text: 'я'.repeat(3997) } }).error)
  assert.ok(parse('/bug Контакт', { entities: [{ type: 'text_mention' }] }).error)
})

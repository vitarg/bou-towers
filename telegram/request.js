import { createHash } from 'node:crypto'

function help(username) {
  return { error: `Напишите /save@${username} и текст или ответьте на сообщение командой «@${username} сохрани». Разберу идеи и ошибки по отдельности. Для одного типа есть /idea@${username} и /bug@${username}. Записи сразу попадут в открытый репозиторий на GitHub.` }
}

function command(input, username) {
  const slash = input.match(/^\/(save|idea|bug|help)(?:@(\w+))?(?:\s+|$)/i)
  if (slash) {
    if (slash[2] && slash[2].toLowerCase() !== username) return null
    const name = slash[1].toLowerCase()
    return { kind: name === 'save' ? 'auto' : name, text: input.slice(slash[0].length) }
  }

  const mention = input.match(/^@(\w+)[,\s]+/i)
  if (!mention || mention[1].toLowerCase() !== username) return null
  const body = input.slice(mention[0].length)
  const action = body.split('\n', 1)[0].match(/^(?:добавь|запиши|сохрани|занеси)(?:\s+это)?(?:\s+в)?\s+(идею|идеи|баги?|ошибку|ошибки)(?=$|[\s:,.!—–-])[\s:,.!—–-]*/iu)
  if (action) return { kind: /^иде/iu.test(action[1]) ? 'idea' : 'bug', text: body.slice(action[0].length).trimStart() }
  const save = body.match(/^сохрани(?=$|[\s:,.!—–-])[\s:,.!—–-]*/iu)
  return save ? { kind: 'auto', text: body.slice(save[0].length) } : null
}

export function privateData(text, message) {
  const entities = message?.entities ?? message?.caption_entities ?? []
  return entities.some(entity => ['phone_number', 'email', 'text_mention'].includes(entity.type))
    || /@\w+|\b(?:t\.me|telegram\.(?:me|dog))(?=\/|\?|$)|tg:\/\//i.test(text)
    || /(?:\d[\s()+.-]*){7,}/.test(text)
    || /\d{5,}:[\w-]{15,}|[\w-]{32,}|(?:token|токен|пароль|password|api[_ -]?key|bearer)\s*[:= ]\s*\S+/iu.test(text)
}

export function parseRequest(message, { chatId, username }) {
  if (message?.chat?.id !== chatId || !['group', 'supergroup'].includes(message.chat.type)
    || message.from?.is_bot !== false || message.sender_chat || message.via_bot
    || message.forward_origin || message.forward_date || message.is_automatic_forward) return null

  const input = (message.text ?? message.caption ?? '').trim()
  const request = command(input, username.toLowerCase())
  if (!request) return null
  const { kind, text } = request
  if (kind === 'help') return help(username)

  const source = message.reply_to_message
  const reply = (source?.text ?? source?.caption ?? '').trim()
  const id = reply ? source.message_id : message.message_id
  if (!Number.isSafeInteger(id) || id <= 0 || (source?.chat && source.chat.id !== chatId)) return null
  if (!text && !reply) return help(username)
  if (text.length + reply.length > 4000) return { error: 'Сократите текст вместе с исходным сообщением до 4000 символов.' }
  if (privateData(text, message) || privateData(reply, source)) {
    return { error: 'Уберите контакты, ссылки на Telegram, пароли и токены из обоих сообщений.' }
  }

  const key = createHash('sha256').update(chatId + ':' + kind + ':' + id).digest('hex').slice(0, 32)
  return { kind, text, reply, key }
}

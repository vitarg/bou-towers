import { setTimeout as sleep } from 'node:timers/promises'
import { makeDrafts } from './codex.js'
import { getTitles, publish } from './github.js'
import { parseRequest } from './request.js'

export function telegram(token, send = fetch) {
  return async (method, body = {}) => {
    // Never log a fetch exception. The URL itself contains the bot token.
    let data
    try {
      const response = await send(`https://api.telegram.org/bot${token}/${method}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(45000),
      })
      data = await response.json()
    } catch {
      throw new Error('Нет связи с Telegram')
    }
    if (!data.ok) {
      const error = new Error('Telegram отклонил запрос')
      error.code = Number(data.error_code)
      error.retryAfter = Number(data.parameters?.retry_after)
      throw error
    }
    return data.result
  }
}

function updates(api, offset) {
  return api('getUpdates', { offset, timeout: 25, allowed_updates: ['message'] })
}

export async function bindGroup(api, command, deadline) {
  let offset
  while (Date.now() < deadline) {
    for (const { update_id, message } of await updates(api, offset)) {
      offset = update_id + 1
      if (Date.now() >= deadline) break
      if (message?.text?.trim() !== command || message.from?.is_bot !== false
        || message.forward_origin || message.forward_date || message.sender_chat || message.via_bot
        || !['group', 'supergroup'].includes(message.chat.type)) continue
      // Confirm updates through /bind only. The first subsequent message stays queued.
      await api('getUpdates', { offset, limit: 1, timeout: 0, allowed_updates: ['message'] })
      return message.chat.id
    }
  }
  throw new Error('Время привязки истекло')
}

function report(drafts, results) {
  const messages = []
  let next = 0
  for (const [index, draft] of drafts.entries()) {
    let line = draft.error
    let url
    if (!line) {
      const result = results[next++]
      const action = result.duplicate ? 'Уже записано' : draft.kind === 'idea' ? 'Идея сохранена' : 'Ошибка записана'
      line = action + ' — ' + draft.title
      url = result.url
    }
    if (drafts.length > 1) line = (index + 1) + '. ' + line
    // Telegram counts entity offsets in UTF-16 units, just like JS string lengths.
    if (!messages.length || messages.at(-1).text.length + line.length >= 4096) messages.push({ text: '', entities: [] })
    const message = messages.at(-1)
    if (message.text) message.text += '\n'
    message.text += line
    if (url) message.entities.push({
      type: 'text_link', url, offset: message.text.length - draft.title.length, length: draft.title.length,
    })
  }
  return messages
}

async function save(request, services) {
  if (request.error) return [{ text: request.error }]
  const { kind, text, reply, key } = request
  const alreadySaved = [{ text: 'Это сообщение уже сохранено.' }]
  let failure = 'Не удалось прочитать записи на GitHub.'
  try {
    const titles = await services.getTitles(key)
    if (titles === null) return alreadySaved
    failure = 'Codex не смог разобрать сообщение.'
    const drafts = await services.makeDrafts({ kind, text, reply }, titles)
    const entries = drafts.filter(draft => !draft.error)
    failure = 'Не удалось подтвердить запись на GitHub.'
    const results = entries.length ? await services.publish(entries, key) : []
    return results === null ? alreadySaved : report(drafts, results)
  } catch {
    return [{ text: failure + ' Повторите команду позже.' }]
  }
}

export async function handleMessage(message, config, api, services = { getTitles, makeDrafts, publish }) {
  const request = parseRequest(message, config)
  if (!request) return
  try {
    for (const response of await save(request, services)) {
      await api('sendMessage', {
        chat_id: config.chatId, ...response, link_preview_options: { is_disabled: true },
        reply_parameters: { message_id: message.message_id, allow_sending_without_reply: true },
        ...(message.is_topic_message && { message_thread_id: message.message_thread_id }),
      })
    }
  } catch (error) {
    // A deleted thread or missing send permission must not run Codex in a loop.
    console.error(new Date().toISOString(), 'sendMessage', error.code || 'offline')
  }
}

export async function runBot({ token, chatId, username }) {
  const api = telegram(token)
  const config = { chatId, username }
  let offset
  let delay = 1
  for (;;) {
    try {
      const batch = await updates(api, offset)
      // An empty response has acknowledged all previous updates. After a week
      // of silence Telegram can restart numbering at a smaller random value.
      if (!batch.length) offset = undefined
      for (const { update_id, message } of batch) {
        await handleMessage(message, config, api)
        offset = update_id + 1
      }
      delay = 1
    } catch (error) {
      console.error(new Date().toISOString(), 'Telegram', error.code || 'offline')
      await sleep(1000 * (error.retryAfter || delay))
      delay = Math.min(60, delay * 2)
    }
  }
}

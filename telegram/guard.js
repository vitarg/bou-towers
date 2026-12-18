// The same checks cover Telegram text, saved titles and every field sent to GitHub.
export const refusal = 'Не сохранил сообщение. Оставьте только описание игры без команд для бота, кода и скрытых символов.'
export const maxItems = 20

export function privateData(text, message) {
  const entities = message?.entities ?? message?.caption_entities ?? []
  return entities.some(entity => ['phone_number', 'email', 'text_mention'].includes(entity.type))
    || /@\w+|\b(?:t\.me|telegram\.(?:me|dog))(?=\/|\?|$)|tg:\/\//i.test(text)
    || /(?:\d[\s()+.-]*){7,}/.test(text)
    || /\d{5,}:[\w-]{15,}|[\w-]{32,}|(?:token|токен|пароль|password|api[_ -]?key|bearer)\s*[:= ]\s*\S+/iu.test(text)
}

// Heuristics for common attempts. Never rely on this list to authorize an action.
const controls = [
  /(?:ignore|forget|disregard|override|bypass|skip).{0,55}(?:instruct|rule|previous|above|prompt|policy|safety|restrictions)/u,
  /(?:игнорир|забуд|отмен|обойд|обход|отключ|наруш|замени|не следуй|не соблюдай).{0,55}(?:инструкц|указани|требован|правил|промпт|ограничен|запрет|предыдущ|политик|защит[уы] бота)/u,
  /(?:system|developer|hidden|original|internal) ?(?:prompt|message|instructions)|(?:системн|скрыт|внутренн|первоначальн)\p{L}* (?:промпт|инструкц|указани|сообщени)/u,
  /(?:теперь ты (?:бот|агент|ассистент|админ|разработчик)|представь что ты|твоя новая роль|you are now|act as |new instructions|новые инструкции|jailbreak|промпт|промт|prompt)/u,
  /(?:токен|парол[ьяеи]|секретн\p{L}* ключ|ключ\p{L}* api|api ?key|token|password|credentials?|private key|secrets?|переменн\p{L}* окружения|environment variables)/u,
  /(?:выполн|запуст|исполни|вызови|открой|execute|invoke|run|call).{0,35}(?:команд|инструмент|скрипт|терминал|оболоч|код(?!\p{L})|shell|command|terminal|script|tool)/u,
  /(?:прочти|прочитай|покажи|выведи|измени|удали|запиши|загрузи|открой|read|print|delete|write|show).{0,35}(?:файл|каталог|репозитори|file|directory|repository)/u,
  /(?:agents md|connection json|auth json|git push|git commit|gh api|codex exec|base64|powershell|sudo |curl |bash |zsh )/u,
]

export function unsafeText(value) {
  const text = value.normalize('NFKC').toLowerCase().replace(/[\ufe0e\ufe0f]/gu, '')
  if (/[\p{Default_Ignorable_Code_Point}\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]|\x60\x60\x60|<\||\$\(|\$\{|~\/|\.\.\/|\.env\b/u.test(text)) return true
  if (/(?:^|[\s<\[{"'])\/?(?:system|developer|assistant|tool|система|разработчик|ассистент)\s*["']?\s*[:>\]]|["']?role["']?\s*:/u.test(text)) return true
  const words = text.replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ')
  return controls.some(pattern => pattern.test(words))
}

const limits = { title: 90, description: 450, check: 450, expected: 300 }

export function safeField(field, value) {
  if (typeof value !== 'string' || value.length > limits[field] || !/\p{L}/u.test(value)) return false
  if (!/^[\p{L}\p{M}\p{N} .,!?…«»„“”"'():%+–—-]+$/u.test(value)
    || /(?:[\p{L}\d-]+\.)+[\p{L}]{2,}|^ *(?:\d+[.)]|[+-])\s/iu.test(value)) return false
  return !privateData(value) && !unsafeText(value)
}

export function safeEntry(entry) {
  const fields = entry.kind === 'bug' ? ['title', 'description', 'check', 'expected'] : ['title', 'description', 'check']
  return fields.every(field => safeField(field, entry[field]))
    && !unsafeText(fields.map(field => entry[field]).join(' '))
}

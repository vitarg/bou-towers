import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

// The standalone bot runs outside the game checkout.
function anchor(title) {
  return title.trim().toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, '').replaceAll(' ', '-')
}

export const topics = Object.freeze([
  'animation', 'enemies', 'heroes', 'locations', 'mechanics', 'tools', 'towers', 'world',
])
const files = new Map(topics.map(topic => [topic, `docs/ideas/${topic}.md`]))
files.set('bugs', 'BUGS.md')
const query = `{ repository(owner:"vitarg", name:"bou-towers") {
  ${Array.from(files, ([name, path]) =>
    `${name}: object(expression:"refs/heads/main:${path}") { ... on Blob { oid text isTruncated } }`
  ).join('\n')}
} }`

const run = promisify(execFile)
async function github(endpoint, data) {
  const method = endpoint === 'graphql' ? 'POST' : 'PUT'
  const request = run('gh', ['api', '--hostname', 'github.com', '--method', method, endpoint, '--input', '-'],
    { timeout: 30000, maxBuffer: 8 * 1024 * 1024 })
  request.child.stdin.on('error', () => {}) // gh may exit before reading stdin.
  request.child.stdin.end(JSON.stringify(data))
  const { stdout } = await request
  return JSON.parse(stdout)
}

async function catalog(kind, key, api) {
  if (kind !== 'idea' && kind !== 'bug') throw new Error('Неизвестный тип записи')
  if (key !== undefined && (typeof key !== 'string' || !/^[a-f0-9]{32}$/i.test(key))) {
    throw new Error('Неверный ключ')
  }
  const marker = key && `<!-- telegram:${key.toLowerCase()} -->`
  const { data: { repository } } = await api('graphql', { query })
  const entries = []
  for (const [name, path] of files) {
    const blob = repository[name]
    if (!blob?.oid || typeof blob.text !== 'string' || blob.isTruncated) {
      throw new Error(`Не удалось прочитать ${path}`)
    }
    for (const section of blob.text.split(/^## /m).slice(1)) {
      const title = section.split('\n', 1)[0].trim()
      const published = marker && section.includes(marker)
      if (published || (kind === 'bug') === (name === 'bugs')) {
        entries.push({ path, title, published })
      }
    }
  }
  return { repository, entries, marker }
}

export async function getTitles(kind, key, api = github) {
  const { entries } = await catalog(kind, key, api)
  return entries.some(entry => entry.published) ? null : entries.map(entry => entry.title)
}

function url(path, title) {
  return `https://github.com/vitarg/bou-towers/blob/main/${path}#${encodeURIComponent(anchor(title))}`
}

export async function publish(entry, key, api = github) {
  const { kind, topic, title, description, check, expected } = entry
  if (!key) throw new Error('Неверный ключ')
  if (kind === 'idea' && !topics.includes(topic)) throw new Error('Неизвестная тема')
  const name = kind === 'bug' ? 'bugs' : topic
  const path = files.get(name)
  const body = kind === 'bug'
    ? `**Что происходит**\n\n${description}\n\n**Как повторить**\n\n${check}\n\n**Что ожидалось**\n\n${expected}`
    : `${description}\n\n${check}`

  for (let attempt = 1; ; attempt++) {
    const { repository, entries, marker } = await catalog(kind, key, api)
    const duplicate = entries.find(item => item.published)
      ?? entries.find(item => anchor(item.title) === anchor(title))
    if (duplicate) return { duplicate: true, url: url(duplicate.path, duplicate.title) }

    const { oid, text } = repository[name]
    const markdown = `${text.trimEnd()}\n\n## ${title}\n\n${body}\n\n${marker}\n`
    try {
      await api(`repos/vitarg/bou-towers/contents/${path}`, {
        branch: 'main', sha: oid, content: Buffer.from(markdown).toString('base64'),
        message: `main: Добавил ${kind === 'bug' ? 'описание ошибки' : 'идею'} «${title}».`,
      })
      return { duplicate: false, url: url(path, title) }
    } catch (error) {
      if (attempt >= 3 || !error.stderr?.includes('(HTTP 409)')) throw error
    }
  }
}

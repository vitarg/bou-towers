import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { maxItems, safeEntry, safeField } from './guard.js'

// The standalone bot runs outside the game checkout.
function anchor(title) {
  return title.trim().toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, '').replaceAll(' ', '-')
}

export const topics = Object.freeze([
  'animation', 'enemies', 'heroes', 'locations', 'mechanics', 'prompts', 'tools', 'towers', 'world',
])
const files = new Map(topics.map(topic => [topic, `docs/ideas/${topic}.md`]))
files.set('bugs', 'BUGS.md')
const query = `{ repository(owner:"vitarg", name:"bou-towers") {
  head: object(expression:"refs/heads/main") { ... on Commit {
    oid
    ${Array.from(files, ([name, path]) =>
      `${name}: file(path:"${path}") { object { ... on Blob { text isTruncated } } }`
    ).join('\n')}
  } }
} }`
const mutation = `mutation($input: CreateCommitOnBranchInput!) {
  createCommitOnBranch(input: $input) { commit { oid } }
}`

const run = promisify(execFile)
async function github(endpoint, data) {
  const request = run('gh', ['api', '--hostname', 'github.com', endpoint, '--input', '-'],
    { timeout: 30000, maxBuffer: 8 * 1024 * 1024 })
  request.child.stdin.on('error', () => {}) // gh may exit before reading stdin.
  request.child.stdin.end(JSON.stringify(data))
  const { stdout } = await request
  return JSON.parse(stdout)
}

async function catalog(key, api) {
  if (typeof key !== 'string' || !/^[a-f0-9]{32}$/i.test(key)) throw new Error('Неверный ключ')
  const marker = `<!-- telegram:${key.toLowerCase()} -->`
  const { data: { repository: { head } } } = await api('graphql', { query })
  if (!head?.oid) throw new Error('Не удалось прочитать main')
  const titles = { idea: [], bug: [] }
  const links = { idea: new Map(), bug: new Map() }
  for (const [name, path] of files) {
    const blob = head[name]?.object
    if (typeof blob?.text !== 'string' || blob.isTruncated) {
      throw new Error(`Не удалось прочитать ${path}`)
    }
    if (blob.text.includes(marker)) return null
    const kind = name === 'bugs' ? 'bug' : 'idea'
    for (const [, title] of blob.text.matchAll(/^## (.+)$/gm)) {
      // Old headings are also untrusted input. Keep exact deduplication local.
      if (safeField('title', title)) titles[kind].push(title.trim())
      const slug = anchor(title)
      if (!links[kind].has(slug)) links[kind].set(slug, url(path, slug))
    }
  }
  return { head, marker, titles, links }
}

export async function getTitles(key, api = github) {
  const snapshot = await catalog(key, api)
  return snapshot?.titles ?? null
}

function url(path, slug) {
  return `https://github.com/vitarg/bou-towers/blob/main/${path}#${encodeURIComponent(slug)}`
}

function section({ kind, title, description, check, expected }, marker) {
  const body = kind === 'bug'
    ? `**Что происходит**\n\n${description}\n\n**Как повторить**\n\n${check}\n\n**Что ожидалось**\n\n${expected}`
    : `${description}\n\n${check}`
  return `## ${title}\n\n${body}\n\n${marker}\n`
}

export async function publish(entries, key, api = github) {
  if (!Array.isArray(entries) || !entries.length) throw new Error('Нет записей')
  if (entries.length > maxItems) throw new Error('Слишком много записей')
  for (const entry of entries) {
    const { kind, topic } = entry
    if (kind !== 'idea' && kind !== 'bug') throw new Error('Неизвестный тип записи')
    if (!topics.includes(topic)) throw new Error('Неизвестная тема')
    if (!safeEntry(entry)) throw new Error('Недопустимый текст записи')
  }

  let snapshot = await catalog(key, api)
  for (let attempt = 1; snapshot; attempt++) {
    const { head, marker, links } = snapshot
    const changes = new Map()
    const results = entries.map(entry => {
      const { kind, topic, title } = entry
      const slug = anchor(title)
      const duplicate = links[kind].get(slug)
      if (duplicate) return { duplicate: true, url: duplicate }

      const name = kind === 'bug' ? 'bugs' : topic
      const path = files.get(name)
      const text = changes.get(path) ?? head[name].object.text
      changes.set(path, `${text.trimEnd()}\n\n${section(entry, marker)}`)
      const link = url(path, slug)
      links[kind].set(slug, link)
      return { duplicate: false, url: link }
    })
    if (!changes.size) return results

    const additions = Array.from(changes, ([path, text]) => ({
      path, contents: Buffer.from(text).toString('base64'),
    }))
    const input = {
      branch: { repositoryNameWithOwner: 'vitarg/bou-towers', branchName: 'main' },
      expectedHeadOid: head.oid,
      message: { headline: 'main: Добавил записи из Telegram.' },
      fileChanges: { additions },
    }
    try {
      const response = await api('graphql', { query: mutation, variables: { input } })
      if (!response.data?.createCommitOnBranch?.commit?.oid) throw new Error('Нет подтверждения записи')
      return results
    } catch (error) {
      if (attempt >= 3) throw error
      // Check the actual branch tip instead of parsing gh's conflict message.
      snapshot = await catalog(key, api)
      if (snapshot?.head.oid === head.oid) throw error
    }
  }
  return null
}

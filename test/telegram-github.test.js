import assert from 'node:assert/strict'
import test from 'node:test'
import { anchor, ideaCatalog, ideaHtml } from '../src/idea-catalog.js'
import { getTitles, publish, topics } from '../telegram/github.js'

const key = 'b'.repeat(32)
const idea = {
  kind: 'idea', topic: 'world', title: 'Два моста',
  description: 'Каменный мост проще отличить от деревянного.',
  check: 'Приблизь оба моста и сравни их.',
}

function fixture() {
  const repository = Object.fromEntries([...topics, 'bugs'].map(name =>
    [name, { oid: name, text: '# Раздел\n' }]))
  const writes = []
  async function api(endpoint, data) {
    if (endpoint === 'graphql') {
      assert.match(data.query, /refs\/heads\/main:BUGS.md/)
      for (const topic of topics) assert.ok(data.query.includes(`refs/heads/main:docs/ideas/${topic}.md`))
      return { data: { repository } }
    }
    writes.push({ endpoint, ...data, text: Buffer.from(data.content, 'base64').toString() })
  }
  return { api, repository, writes }
}

test('Игра показывает описание и проверку без служебного ключа', async () => {
  const { api, repository, writes } = fixture()
  const result = await publish(idea, key, api)
  assert.equal(result.duplicate, false)
  assert.equal(decodeURIComponent(result.url), `https://github.com/vitarg/bou-towers/blob/main/docs/ideas/world.md#${anchor(idea.title)}`)
  const [write] = writes
  assert.equal(write.endpoint, 'repos/vitarg/bou-towers/contents/docs/ideas/world.md')
  assert.equal(write.sha, 'world')
  assert.equal(write.branch, 'main')
  assert.equal(write.message, 'main: Добавил идею «Два моста».')
  const [card] = ideaCatalog('', { 'world.md': write.text })
  assert.equal(card.title, idea.title)
  assert.equal(ideaHtml(card.body).trim(), `<p>${idea.description}</p>\n<p>${idea.check}</p>`)
  repository.world.text = write.text
  assert.deepEqual(await getTitles('idea', undefined, api), [idea.title])
  assert.equal(await getTitles('bug', key, api), null)
  const retry = await publish({ ...idea, topic: 'heroes', title: 'Дорога' }, key, api)
  assert.deepEqual(retry, { duplicate: true, url: result.url })
  assert.equal(writes.length, 1)
})

test('Ошибка попадает только в BUGS.md, отдельно от идей', async () => {
  const { api, repository, writes } = fixture()
  const bug = { ...idea, kind: 'bug', topic: '../src', expected: 'Видны оба моста.' }
  await publish(bug, key, api)
  assert.equal(writes[0].endpoint, 'repos/vitarg/bou-towers/contents/BUGS.md')
  repository.bugs.text = writes[0].text
  for (const field of [bug.description, bug.check, bug.expected]) assert.ok(repository.bugs.text.includes(field))
  assert.deepEqual(await getTitles('bug', undefined, api), [bug.title])
  assert.deepEqual(await getTitles('idea', undefined, api), [])
})

test('После конфликта сохраняем чужие правки или находим уже добавленную идею', async () => {
  for (const duplicate of [true, false]) {
    const { api, repository, writes } = fixture()
    const result = await publish(idea, key, async (endpoint, data) => {
      const response = await api(endpoint, data)
      if (!response && writes.length === 1) {
        repository.world = { oid: 'new', text: '## Чужая идея\n\nТекст.\n' }
        if (duplicate) repository.tools.text += '## Два моста!\n'
        throw Object.assign(new Error(), { stderr: 'gh: Conflict (HTTP 409)' })
      }
      return response
    })
    assert.equal(result.duplicate, duplicate)
    assert.equal(writes.length, duplicate ? 1 : 2)
    if (!duplicate) {
      assert.equal(writes[1].sha, 'new')
      assert.ok(writes[1].text.startsWith(repository.world.text))
    }
  }
})

test('Запрещены произвольные пути, неверные ключи и перезапись неполных файлов', async () => {
  const { api, repository, writes } = fixture()
  for (const topic of ['../src', 'bugs', 'constructor']) {
    await assert.rejects(publish({ ...idea, topic }, key, api), /тема/)
  }
  await assert.rejects(publish({ ...idea, kind: 'other' }, key, api), /тип/)
  await assert.rejects(publish(idea, 'abc', api), /ключ/)
  repository.world.isTruncated = true
  await assert.rejects(publish(idea, key, api), /world.md/)
  assert.equal(writes.length, 0)
})

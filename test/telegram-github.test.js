import assert from 'node:assert/strict'
import test from 'node:test'
import { anchor, ideaCatalog, ideaHtml } from '../src/idea-catalog.js'
import { getTitles, publish, topics } from '../telegram/github.js'

const key = 'b'.repeat(32)
const marker = `<!-- telegram:${key} -->`
const idea = {
  kind: 'idea', topic: 'world', title: 'Два моста',
  description: 'Каменный мост проще отличить от деревянного.',
  check: 'Приблизь оба моста и сравни их.',
}
const bug = {
  kind: 'bug', topic: 'mechanics', title: 'Два моста',
  description: 'Пропадает один из мостов.',
  check: 'Приблизь каменный мост.', expected: 'Видны оба моста.',
}

function fixture(beforeCommit) {
  const head = { oid: 'initial' }
  for (const name of [...topics, 'bugs']) head[name] = { object: { text: '# Раздел\n' } }
  const writes = []
  async function api(endpoint, { query, variables }) {
    assert.equal(endpoint, 'graphql')
    if (!variables) {
      assert.match(query, /object\(expression:"refs\/heads\/main"\) \{ \.\.\. on Commit/)
      assert.ok(query.includes('bugs: file(path:"BUGS.md")'))
      for (const topic of topics) assert.ok(query.includes(`${topic}: file(path:"docs/ideas/${topic}.md")`))
      return { data: { repository: { head: structuredClone(head) } } }
    }
    assert.match(query, /createCommitOnBranch\(input: \$input\)/)
    const { branch, expectedHeadOid, message, fileChanges } = variables.input
    assert.deepEqual(branch, { repositoryNameWithOwner: 'vitarg/bou-towers', branchName: 'main' })
    assert.equal(expectedHeadOid, head.oid)
    assert.match(message.headline, /^main: [А-Я].+\.$/)
    assert.deepEqual(Object.keys(fileChanges), ['additions'])
    const changes = new Map(fileChanges.additions.map(({ path, contents }) =>
      [path, Buffer.from(contents, 'base64').toString()]))
    assert.equal(changes.size, fileChanges.additions.length)
    writes.push(changes)
    beforeCommit?.(head, writes.length)
    for (const [path, text] of changes) {
      const name = path === 'BUGS.md' ? 'bugs' : path.match(/^docs\/ideas\/(\w+)\.md$/)[1]
      head[name].object.text = text
    }
    head.oid = 'saved'
    return { data: { createCommitOnBranch: { commit: { oid: head.oid } } } }
  }
  return { api, head, writes }
}

test('Один коммит сохраняет идеи и ошибки по разделам в исходном порядке', async () => {
  const { api, writes } = fixture()
  const entries = [idea, bug, { ...idea, title: 'Брод' }, { ...idea, topic: 'heroes', title: 'Проводник' }]
  const results = await publish(entries, key, api)
  assert.equal(writes.length, 1)
  const [changes] = writes
  assert.deepEqual([...changes.keys()], ['docs/ideas/world.md', 'BUGS.md', 'docs/ideas/heroes.md'])
  for (const [i, { title }] of entries.entries()) {
    const path = ['docs/ideas/world.md', 'BUGS.md', 'docs/ideas/world.md', 'docs/ideas/heroes.md'][i]
    assert.equal(results[i].duplicate, false)
    assert.equal(decodeURIComponent(results[i].url), `https://github.com/vitarg/bou-towers/blob/main/${path}#${anchor(title)}`)
  }
  const bugs = changes.get('BUGS.md')
  for (const field of [bug.description, bug.check, bug.expected, marker]) assert.ok(bugs.includes(field))
  const cards = ideaCatalog('', { 'world.md': changes.get('docs/ideas/world.md') })
  assert.deepEqual(cards.map(card => card.title), ['Два моста', 'Брод'])
  for (const card of cards) {
    assert.ok(card.body.endsWith(marker))
    assert.equal(ideaHtml(card.body).trim(), `<p>${idea.description}</p>\n<p>${idea.check}</p>`)
  }
  assert.deepEqual(await getTitles('a'.repeat(32), api), {
    idea: ['Проводник', 'Два моста', 'Брод'], bug: ['Два моста'],
  })
  assert.equal(await getTitles(key, api), null)
  assert.equal(await publish([{ ...idea, title: 'Тропа' }], key, api), null)
  assert.equal(writes.length, 1)
})

test('Повторы в сообщении и каталоге ссылаются на первую запись своего типа', async () => {
  const { api, head, writes } = fixture()
  head.tools.object.text += '## Два моста!\n'
  head.world.object.text += '## Два моста\n'
  const entries = [idea, bug, { ...bug, title: 'ДВА МОСТА?' }]
  const results = await publish(entries, key, api)
  assert.deepEqual(results.map(item => item.duplicate), [true, false, true])
  assert.match(results[0].url, /tools\.md#/)
  assert.equal(results[1].url, results[2].url)
  assert.deepEqual([...writes[0].keys()], ['BUGS.md'])
  assert.equal(writes[0].get('BUGS.md').split(marker).length, 2)
  assert.equal(await getTitles(key, api), null)
  const duplicates = await publish(entries, 'a'.repeat(32), api)
  assert.ok(duplicates.every(item => item.duplicate))
  assert.equal(writes.length, 1)
})

test('После конфликта сохраняем чужие правки и заново проверяем повторы', async () => {
  const { api, writes } = fixture((head, attempt) => {
    if (attempt === 1) {
      head.oid = 'new'
      head.world.object.text += '## Чужая идея\n\nТекст.\n'
      head.bugs.object.text += '## Два моста!\n'
      throw new Error('Конфликт')
    }
  })
  const results = await publish([idea, bug], key, api)
  assert.deepEqual(results.map(item => item.duplicate), [false, true])
  assert.equal(writes.length, 2)
  assert.deepEqual([...writes[1].keys()], ['docs/ideas/world.md'])
  assert.ok(writes[1].get('docs/ideas/world.md').startsWith('# Раздел\n## Чужая идея\n\nТекст.\n'))
})

test('Повтор после потери подтверждения находит ключ даже в другом разделе', async () => {
  const { api, writes } = fixture(head => {
    head.oid = 'new'
    head.towers.object.text += `## Башни\n\n${marker}\n`
    throw new Error('Нет ответа')
  })
  assert.equal(await publish([idea], key, api), null)
  assert.equal(writes.length, 1)
})

test('При неизменной ветке не повторяем запись, при конфликтах пробуем не более трёх раз', async () => {
  for (const conflict of [false, true]) {
    const { api, writes } = fixture((head, attempt) => {
      if (conflict) head.oid = String(attempt)
      throw new Error('Сбой')
    })
    await assert.rejects(publish([idea], key, api), /Сбой/)
    assert.equal(writes.length, conflict ? 3 : 1)
  }
})

test('Ответ GitHub без созданного коммита не подтверждает сохранение', async () => {
  const { api } = fixture()
  await assert.rejects(publish([idea], key, (endpoint, data) =>
    data.variables ? { data: { createCommitOnBranch: null } } : api(endpoint, data)
  ), /Нет подтверждения/)
})

test('Неверные записи, ключи и неполные файлы запрещают публикацию всего сообщения', async () => {
  const { api, head, writes } = fixture()
  for (const topic of ['../src', 'bugs', 'constructor']) {
    await assert.rejects(publish([bug, { ...idea, topic }], key, api), /тема/)
    await assert.rejects(publish([{ ...bug, topic }], key, api), /тема/)
  }
  await assert.rejects(publish([idea, { ...idea, kind: 'other' }], key, api), /тип/)
  await assert.rejects(publish([], key, api), /Нет записей/)
  await assert.rejects(publish([idea], 'abc', api), /ключ/)
  await assert.rejects(publish([idea], undefined, api), /ключ/)
  head.world.object.isTruncated = true
  await assert.rejects(publish([bug], key, api), /world.md/)
  assert.equal(writes.length, 0)
})

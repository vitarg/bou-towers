import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import test from 'node:test'
import { ideaCatalog, ideaHtml } from '../src/idea-catalog.js'

test('Все записи и источники из копилки доступны в игре', () => {
  const index = readFileSync(new URL('../IDEAS.md', import.meta.url), 'utf8')
  const directory = new URL('../docs/ideas/', import.meta.url)
  const files = {}
  for (const file of readdirSync(directory).filter(name => name.endsWith('.md'))) {
    files[`../docs/ideas/${file}`] = readFileSync(new URL(file, directory), 'utf8')
  }
  const ideas = ideaCatalog(index, files)
  const sketches = new Set(readdirSync(new URL('sketches/', directory)))
  const titles = Object.values(files).flatMap(file => [...file.matchAll(/^## (.+)/gm)].map(match => match[1]))
  assert.ok(ideas.length > 0)
  assert.ok(ideas.every(idea => idea.body && idea.category))
  for (const {title,body} of ideas) {
    const html = ideaHtml(body)
    assert.match(html, /^<p>(?!<code>)/, `Начни «${title}» с короткого объяснения простыми словами`)
    const notes = body.split('<details>').length - 1
    assert.equal(html.split('<details>').length - 1, notes, title)
    assert.equal(html.split('</details>').length - 1, notes, title)
    const pictures = [...html.matchAll(/<img data-sketch="sketches\/([^"]+)" alt="[^"]+">/g)]
    assert.equal(pictures.length, body.match(/^!\[/gm)?.length ?? 0, `Проверь путь и описание рисунка в «${title}»`)
    for (const [,file] of pictures) assert.ok(sketches.has(file), `Нет рисунка ${file} для «${title}»`)
  }
  assert.deepEqual(ideas.map(idea => idea.title).sort(), titles.sort())
  const findings = index.split('## Находки')[1].split('\n## ')[0]
  const urls = [...findings.matchAll(/\((https?:\/\/[^)]+)\)/g)].map(match => match[1])
  assert.deepEqual(new Set(ideas.flatMap(idea => idea.sources.map(source => source.url))), new Set(urls))
})

test('Игра показывает только подписанные рисунки из папки копилки', () => {
  const body = `План башен.

![Зона "двух башен" & дорога](sketches/road-2.svg)

![Внешний файл](https://example.org/road.png)

![Другая папка](sketches/../map.webp)

![](sketches/unsigned.jpg)

![Произвольный код](sketches/page.html)`
  const html = ideaHtml(body)
  assert.deepEqual(html.match(/<img[^>]*>/g), [
    '<img data-sketch="sketches/road-2.svg" alt="Зона &quot;двух башен&quot; &amp; дорога">',
  ])
})

test('Подробности для разработчиков свёрнуты, произвольный HTML не попадает в игру', () => {
  const html = ideaHtml(`Камень падает со стуком.

<details>
<summary>Для разработчиков</summary>

Проверить **звук**.

</details>

<details open onclick="alert(1)">Текст</details>

<img src="example.png">`)
  assert.match(html, /<details>\s*<summary>Для разработчиков<\/summary>\s*<p>Проверить <strong>звук<\/strong>\.<\/p>\s*<\/details>/)
  assert.doesNotMatch(html, /onclick|<img|<details open/)
})

test('Порядок и подписи берутся из указателя, новые разделы добавляются в конец', () => {
  const index = `## Где искать
- [Второй](docs/ideas/b.md)
- [Первый](docs/ideas/a.md)

## Находки
| [Автор](https://example.org) | [Идея](docs/ideas/a.md#идея) |
| [Автор](https://example.org) | [Детали](docs/ideas/a.md#ещё-один-шаг) |
| [Источник](https://example.org/more) | [Детали](docs/ideas/a.md#ещё-один-шаг) |`
  const body = 'Описание.\n\n### Ещё один шаг!\n\n- **Проверить**'
  const ideas = ideaCatalog(index, {
    '../docs/ideas/new.md': '# Новый\n\n## Новая запись\n\nТекст',
    '../docs/ideas/a.md': `# А\n\n## Идея\n\n${body}\n`,
    '../docs/ideas/b.md': '# Б\n\n## Идея\n\nТекст',
  })
  assert.deepEqual(ideas.map(idea => idea.category), ['Второй', 'Первый', 'Новый'])
  assert.deepEqual(ideas[0].sources, [])
  assert.deepEqual(ideas[1], {
    topic: 'a', category: 'Первый', title: 'Идея', body,
    sources: [{ label: 'Автор', url: 'https://example.org' }, { label: 'Источник', url: 'https://example.org/more' }],
  })
})

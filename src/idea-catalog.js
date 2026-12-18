function section(index, name) {
  return index.split(/^## /m).find(part => part.startsWith(name + '\n')) ?? ''
}

export function anchor(title) {
  return title.trim().toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, '').replaceAll(' ', '-')
}

export function ideaCatalog(index, files) {
  index = index.replaceAll('\r\n', '\n')
  const categories = new Map()
  for (const [, label, topic] of section(index, 'Где искать').matchAll(/\[([^\]]+)\]\(docs\/ideas\/([^)]+)\.md\)/g)) {
    categories.set(topic, label)
  }

  const topics = new Map()
  for (const [path, markdown] of Object.entries(files)) {
    const topic = path.split('/').pop().slice(0, -3)
    topics.set(topic, markdown)
    if (!categories.has(topic)) categories.set(topic, markdown.match(/^# (.+)/m)?.[1] ?? topic)
  }

  const ideas = []
  const targets = new Map()
  for (const [topic, category] of categories) {
    const markdown = topics.get(topic)
    if (!markdown) continue
    for (const entry of markdown.split(/^## /m).slice(1)) {
      const [heading, ...lines] = entry.split('\n')
      const title = heading.trim()
      const body = lines.join('\n').trim()
      const sources = []
      ideas.push({ topic, category, title, body, sources })
      targets.set(`${topic}.md#${anchor(title)}`, sources)
      for (const [, subtitle] of body.matchAll(/^#{3,6} (.+)/gm)) {
        targets.set(`${topic}.md#${anchor(subtitle)}`, sources)
      }
    }
  }

  for (const row of section(index, 'Находки').split('\n')) {
    const links = [...row.matchAll(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g)]
    for (const [, target] of row.matchAll(/\(docs\/ideas\/([^)]+)\)/g)) {
      const sources = targets.get(target)
      if (!sources) continue
      for (const [, label, url] of links) {
        if (!sources.some(source => source.url === url)) sources.push({ label, url })
      }
    }
  }
  return ideas
}

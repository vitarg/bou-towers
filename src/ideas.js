import { Marked } from 'marked'
import index from '../IDEAS.md?raw'
import { anchor, ideaCatalog } from './idea-catalog.js'
import { icon } from './icons.js'
import { t } from './language.js'

const files=import.meta.glob('../docs/ideas/*.md',{query:'?raw',import:'default',eager:true})
const symbols={mechanics:'compass',heroes:'shield',towers:'tower',enemies:'swords',locations:'flag',world:'trail',animation:'start',tools:'tools'}
const normalize=text=>text.toLowerCase().replaceAll('ё','е')

// Keep the text of code references readable offline. Only web links and other ideas are clickable.
const markdown=new Marked({renderer:{
  html(){return ''},
  image(){return ''},
  link({href,tokens}){
    if(/^https?:\/\//i.test(href) || /^(?:[\w-]+\.md)?#/.test(href)) return false
    return this.parser.parseInline(tokens)
  },
}})

function entry({topic,title,body,sources},targets) {
  const row=document.createElement('details')
  row.innerHTML=`<summary><span><strong></strong><span class="idea-preview"></span></span>${icon('down')}</summary>
    <div class="idea-text">${markdown.parse(body)}</div>`
  row.querySelector('strong').textContent=title
  const text=row.querySelector('.idea-text')
  const preview=text.firstElementChild
  row.querySelector('.idea-preview').textContent=preview?.matches('table')
    ? [...preview.querySelectorAll('tbody tr td:first-child')].map(cell=>cell.textContent).join(' · ')
    : preview?.textContent
  if(sources.length) {
    const footer=document.createElement('footer')
    footer.textContent=t('Источники','Sources')
    for(const {url,label} of sources) {
      const link=document.createElement('a')
      link.href=url
      link.textContent=label
      footer.append(link)
    }
    text.append(footer)
  }
  // Marked encodes Cyrillic fragments in hrefs.
  targets.set(topic+'.md#'+encodeURI(anchor(title)),row)
  for(const heading of text.querySelectorAll('h3,h4,h5,h6')) {
    targets.set(topic+'.md#'+encodeURI(anchor(heading.textContent)),heading)
  }
  for(const link of text.querySelectorAll('a')) {
    const href=link.getAttribute('href')
    if(/^https?:\/\//i.test(href)) {
      link.target='_blank'
      link.rel='noopener noreferrer'
    } else link.dataset.idea=href.startsWith('#') ? topic+'.md'+href : href
  }
  return row
}

export function showIdeas(modal) {
  const book=document.createElement('div')
  book.className='idea-book'
  const search=t('Поиск по идеям','Search ideas')
  const sections=t('Разделы','Categories')
  book.innerHTML=`<div class="idea-heading">
      <h2 id="idea-heading" tabindex="-1">${icon('book')}${t('Копилка идей','Idea collection')}</h2>
      <label>${icon('search')}<input type="search" placeholder="${t('Поиск','Search')}" aria-label="${search}"></label>
      <select aria-label="${sections}"></select>
    </div>
    <div class="idea-topics" role="group" aria-label="${sections}"></div>
    <div class="idea-list" lang="ru" tabindex="0">
      <div class="idea-empty" role="status" hidden>
        ${t('Ничего не найдено','No ideas found')}
        <button class="minor">${t('Сбросить фильтры','Reset filters')}</button>
      </div>
    </div>`
  const input=book.querySelector('input'), select=book.querySelector('select')
  const list=book.querySelector('.idea-list'), empty=book.querySelector('.idea-empty')
  const targets=new Map(), topics=new Map()

  function addTopic(id,label) {
    const button=document.createElement('button')
    button.innerHTML=icon(symbols[id]||'book')+'<span></span><b></b>'
    button.querySelector('span').textContent=label
    button.onclick=()=>{select.value=id;filter()}
    book.querySelector('.idea-topics').append(button)
    const option=new Option(label,id)
    select.add(option)
    const group={button,option,label,rows:[]}
    if(id) {
      group.section=document.createElement('section')
      const heading=document.createElement('h3')
      heading.textContent=label
      group.section.append(heading)
      list.append(group.section)
    }
    topics.set(id,group)
    return group
  }
  const all=addTopic('',t('Все идеи','All ideas'))
  for(const idea of ideaCatalog(index,files)) {
    const group=topics.get(idea.topic) || addTopic(idea.topic,idea.category)
    const row=entry(idea,targets)
    group.section.append(row)
    const item={row,text:normalize(idea.category+' '+row.textContent)}
    group.rows.push(item)
    all.rows.push(item)
  }

  function filter() {
    const words=normalize(input.value).trim().split(/\s+/)
    for(const {row,text} of all.rows) row.hidden=!words.every(word=>text.includes(word))
    for(const [id,{button,option,label,section,rows}] of topics) {
      const count=rows.filter(({row})=>!row.hidden).length
      button.setAttribute('aria-pressed',select.value===id)
      button.querySelector('b').textContent=count
      option.textContent=label+' · '+count
      if(section) section.hidden=!count || !!select.value && select.value!==id
      if(id===select.value) empty.hidden=count>0
    }
    list.scrollTop=0
  }
  function reset() {
    input.value=select.value=''
    filter()
  }
  input.oninput=select.onchange=filter
  empty.querySelector('button').onclick=()=>{reset();input.focus()}
  book.onclick=event=>{
    // Buttons inside the reader must not trigger the game's dialog actions.
    event.stopPropagation()
    const link=event.target.closest('a[data-idea]')
    if(!link) return
    event.preventDefault()
    const target=targets.get(link.dataset.idea)
    if(!target) return
    if(target.closest('[hidden]')) reset()
    const row=target.closest('details')
    row.open=true
    row.querySelector('summary').focus({preventScroll:true})
    target.scrollIntoView({block:'start'})
  }
  filter()
  modal.append(book)
  book.querySelector('h2').focus({preventScroll:true})
}

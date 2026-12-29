import index from '../IDEAS.md?raw'
import { anchor, ideaCatalog, ideaHtml } from './idea-catalog.js'
import { icon } from './icons.js'
import { t } from './language.js'

const files=import.meta.glob('../docs/ideas/*.md',{query:'?raw',import:'default',eager:true})
const sketches=import.meta.glob('../docs/ideas/sketches/*.{svg,webp,png,jpg,jpeg}',{query:'?url',import:'default',eager:true})
const symbols={'*':'sketch',mechanics:'compass',heroes:'shield',towers:'tower',enemies:'swords',locations:'flag',world:'trail',animation:'start',tools:'tools',prompts:'nib'}
const normalize=text=>text.toLowerCase().replaceAll('ё','е')

function viewSketch(button,title) {
  const viewer=document.createElement('dialog')
  viewer.className='sketch-viewer plate'
  viewer.setAttribute('aria-label',title)
  viewer.innerHTML=`<div class="sketch-bar">
    <h3 lang="ru"></h3>
    <button aria-label="${t('Увеличить вдвое','Zoom in 2×')}">${icon('more')}</button>
    <button aria-label="${t('Закрыть рисунок','Close sketch')}" autofocus>${icon('close')}</button>
    </div><div class="sketch-frame" tabindex="0"></div><p lang="ru"></p>`
  const [zoom,close]=viewer.querySelectorAll('button')
  const frame=viewer.querySelector('.sketch-frame')
  const image=button.querySelector('img').cloneNode()
  viewer.querySelector('h3').textContent=title
  viewer.querySelector('p').textContent=image.alt
  image.alt=''
  frame.append(image)
  zoom.onclick=image.onclick=event=>{
    const x=event.target===image ? event.offsetX/image.clientWidth : .5
    const y=event.target===image ? event.offsetY/image.clientHeight : .5
    const enlarged=frame.classList.toggle('enlarged')
    zoom.innerHTML=icon(enlarged?'less':'more')
    zoom.setAttribute('aria-label',enlarged?t('Уменьшить','Zoom out'):t('Увеличить вдвое','Zoom in 2×'))
    frame.scrollTo(frame.scrollWidth*x-frame.clientWidth/2,frame.scrollHeight*y-frame.clientHeight/2)
  }
  close.onclick=()=>viewer.close()
  viewer.onclick=e=>{if(e.target===viewer) viewer.close()}
  // Escape should close just the sketch, leaving the book at its current position.
  viewer.onkeydown=e=>{if(e.key==='Escape') e.stopPropagation()}
  viewer.onclose=()=>viewer.remove()
  button.closest('.idea-book').append(viewer)
  viewer.showModal()
}

function addSketch(row,image,title) {
  const url=sketches['../docs/ideas/'+image.dataset.sketch]
  if(!url) {
    image.replaceWith(image.alt)
    return
  }
  image.src=url
  const button=document.createElement('button')
  button.className='idea-sketch'
  const label=t('Открыть крупнее','Enlarge')
  button.setAttribute('aria-label',label+'. '+image.alt)
  button.innerHTML=`<span>${icon('expand')}${label}</span>`
  button.onclick=()=>viewSketch(button,title)
  image.replaceWith(button)
  button.prepend(image)
  if(!row.querySelector('.sketch-thumb')) {
    const thumb=image.cloneNode()
    thumb.className='sketch-thumb'
    thumb.alt=''
    row.querySelector('summary .i-down').before(thumb)
    row.querySelector('strong').insertAdjacentHTML('afterbegin',icon('sketch'))
  }
}

function entry({topic,title,body,sources},targets) {
  const row=document.createElement('details')
  row.innerHTML=`<summary><span><strong></strong><span class="idea-preview"></span></span>${icon('down')}</summary>
    <div class="idea-text">${ideaHtml(body)}</div>`
  row.querySelector('strong').textContent=title
  const text=row.querySelector('.idea-text')
  row.querySelector('.idea-preview').textContent=text.firstElementChild?.textContent
  for(const image of text.querySelectorAll('img[data-sketch]')) addSketch(row,image,title)
  for(const summary of text.querySelectorAll('summary')) summary.insertAdjacentHTML('beforeend',icon('down'))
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
      <button class="idea-back" aria-label="${t('Назад','Back')}" hidden>${icon('down')}<span>${t('Назад','Back')}</span></button>
      <h2 id="idea-heading" tabindex="-1">${icon('book')}${t('Копилка идей','Idea collection')}</h2>
      <div class="idea-search">
        <label>${icon('search')}<input type="search" placeholder="${t('Поиск','Search')}" aria-label="${search}"></label>
        <button aria-label="${t('Очистить поиск','Clear search')}" hidden>${icon('close')}</button>
      </div>
      <div class="idea-select"><select aria-label="${sections}"></select>${icon('down')}</div>
    </div>
    <div class="idea-topics" role="group" aria-label="${sections}"></div>
    <div class="idea-list" lang="ru" tabindex="0">
      <div class="idea-empty" role="status" hidden>
        ${icon('search')}<strong></strong>
        <button class="minor"></button>
      </div>
    </div>`
  const input=book.querySelector('input'), select=book.querySelector('select')
  const list=book.querySelector('.idea-list'), empty=book.querySelector('.idea-empty')
  const clear=book.querySelector('.idea-search button'), back=book.querySelector('.idea-back')
  const trail=[]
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
    if(id && id!=='*') {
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
  const pictured=addTopic('*',t('Со схемами','With sketches'))
  for(const idea of ideaCatalog(index,files)) {
    const group=topics.get(idea.topic) || addTopic(idea.topic,idea.category)
    const row=entry(idea,targets)
    group.section.append(row)
    const captions=[...row.querySelectorAll('.idea-sketch img')].map(img=>img.alt)
    const item={row,text:normalize([idea.category,row.textContent,...captions].join(' ')),pictured:captions.length>0}
    if(item.pictured) pictured.rows.push(item)
    group.rows.push(item)
    all.rows.push(item)
  }

  function filter() {
    const words=normalize(input.value).trim().split(/\s+/)
    clear.hidden=!input.value
    const onlySketches=select.value==='*'
    for(const item of all.rows) {
      item.matches=words.every(word=>item.text.includes(word))
      item.row.hidden=!item.matches || onlySketches && !item.pictured
    }
    for(const [id,{button,option,label,section,rows}] of topics) {
      const count=rows.filter(item=>item.matches).length
      button.setAttribute('aria-pressed',select.value===id)
      button.querySelector('b').textContent=count
      option.textContent=label+' · '+count
      if(section) {
        const selected=!select.value || onlySketches || select.value===id
        section.hidden=!selected || rows.every(({row})=>row.hidden)
      }
      if(id===select.value) empty.hidden=count>0
    }
    if(!empty.hidden) {
      const count=all.rows.filter(item=>item.matches).length
      empty.querySelector('strong').textContent=count ? t('В этом разделе совпадений нет','No matches in this category') : t('Ничего не найдено','No ideas found')
      empty.querySelector('button').textContent=count ? t('Во всех разделах','All categories')+' · '+count : t('Сбросить фильтры','Reset filters')
    }
    list.scrollTop=0
  }
  function clearSearch() {
    input.value=''
    filter()
    input.focus()
  }
  input.oninput=select.onchange=filter
  clear.onclick=clearSearch
  input.onkeydown=event=>{
    if(event.key!=='Escape' || !input.value) return
    event.stopPropagation()
    event.preventDefault()
    clearSearch()
  }
  empty.querySelector('button').onclick=()=>{
    select.value=''
    if(all.rows.some(item=>item.matches)) {
      filter()
      list.focus()
    } else clearSearch()
  }
  back.onclick=()=>{
    const previous=trail.pop()
    back.hidden=!trail.length
    input.value=previous.query
    select.value=previous.topic
    filter()
    for(const row of list.querySelectorAll('details[open]')) row.open=false
    for(const row of previous.open) row.open=true
    list.scrollTop=previous.top
    previous.link.focus({preventScroll:true})
  }
  book.onclick=event=>{
    // Buttons inside the reader must not trigger the game's dialog actions.
    event.stopPropagation()
    const link=event.target.closest('a[data-idea]')
    if(!link) return
    event.preventDefault()
    const target=targets.get(link.dataset.idea)
    if(!target) return
    trail.push({link,query:input.value,topic:select.value,top:list.scrollTop,open:list.querySelectorAll('details[open]')})
    back.hidden=false
    if(target.closest('[hidden]')) {
      input.value=select.value=''
      filter()
    }
    for(let row=target.closest('details');row;row=row.parentElement.closest('details')) row.open=true
    const focus=target.matches('details') ? target.querySelector('summary') : target
    if(focus===target) focus.tabIndex=-1
    focus.focus({preventScroll:true})
    target.scrollIntoView({block:'start'})
  }
  filter()
  modal.append(book)
  book.querySelector('h2').focus({preventScroll:true})
}

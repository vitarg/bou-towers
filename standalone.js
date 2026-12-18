// Package the production build as a single file for opening directly from disk.
import {readFileSync, writeFileSync} from 'node:fs'
import {resolve,dirname} from 'node:path'

const read=path=>readFileSync(path,'utf8')
const licenses=['three','marked','@fontsource/pt-serif','@fontsource-variable/manrope']
  .map(name=>read('node_modules/'+name+'/LICENSE')).join('\n\n')
const html=read('dist/index.html')
  .replace(/<script [^>]+src="([^"]+)"><\/script>/,(_,path)=>{
    const js=read(resolve('dist',path)).replaceAll('</script','<\\/script')
    return `<script type="module">${js}</script>`
  })
  .replace(/<link rel="stylesheet" [^>]*href="([^"]+)">/,(_,path)=>{
    const sheet=resolve('dist',path)
    const css=read(sheet).replace(/url\(([^)]+)\)/g,(original,url)=>{
      if(url.includes('data:')) return original
      const file=resolve(dirname(sheet),url.replace(/["']/g,''))
      const data=readFileSync(file).toString('base64')
      return `url(data:font/${file.split('.').pop()};base64,${data})`
    })
    return `<style>${css}</style>`
  })
writeFileSync('dist/play.html',html+'\n<!--\n'+licenses+'\n-->\n')

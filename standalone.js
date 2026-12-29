// Build in memory so the web build in dist keeps its external assets.
import {readFileSync, writeFileSync} from 'node:fs'
import {build} from 'vite'

const {output}=await build({
  base:'./',
  build:{write:false, assetsInlineLimit:Infinity}
})
const files=new Map(output.map(file=>[file.fileName,file.type==='chunk'?file.code:file.source]))
function take(path) {
  const name=path.replace(/^\.\//,'')
  if(!files.has(name)) throw new Error('Missing standalone file: '+name)
  const content=files.get(name)
  files.delete(name)
  return content
}

const licenses=['three','marked','@fontsource/pt-serif','@fontsource-variable/manrope']
  .map(name=>readFileSync('node_modules/'+name+'/LICENSE','utf8')).join('\n\n')
const html=take('index.html')
  .replace(/<script [^>]+src="([^"]+)"><\/script>/,(_,path)=>{
    const js=take(path).replaceAll('</script','<\\/script')
    return `<script type="module">${js}</script>`
  })
  .replace(/<link rel="stylesheet" [^>]*href="([^"]+)">/,(_,path)=>`<style>${take(path)}</style>`)
if(files.size) throw new Error('Unembedded standalone files: '+[...files.keys()].join(', '))
writeFileSync('dist/play.html',html+'\n<!--\n'+licenses+'\n-->\n')

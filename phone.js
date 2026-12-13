// Share only the standalone game, without the project sources or desktop downloads.
import {readFileSync} from 'node:fs'
import {createServer} from 'node:http'
import {networkInterfaces} from 'node:os'
import {gzipSync} from 'node:zlib'

const lan=Object.values(networkInterfaces()).flat().find(({address,internal})=>
  !internal && /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(address))
if(!lan) throw new Error('Подключите компьютер и телефон к одной сети Wi-Fi.')

const html=readFileSync('dist/play.html')
const compressed=gzipSync(html)
createServer((req,res)=>{
  if(req.url!=='/' || !['HEAD','GET'].includes(req.method)) {
    res.writeHead(404).end()
    return
  }
  const gzip=req.headers['accept-encoding']?.includes('gzip')
  if(gzip) res.setHeader('Content-Encoding','gzip')
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'})
  res.end(gzip?compressed:html)
}).listen(5192,lan.address,()=>{
  console.log(`Откройте на телефоне в той же сети Wi-Fi http://${lan.address}:5192/   Остановить — Ctrl+C`)
})

import { execFile } from 'node:child_process'
import { randomInt } from 'node:crypto'
import { existsSync } from 'node:fs'
import { promisify } from 'node:util'
import { createServer, preview } from 'vite'

const run = promisify(execFile)
const dist = process.argv.includes('--dist')
const restore = process.argv.includes('--restore')
const address = { host: '127.0.0.1', port: randomInt(49152, 65536) }
let server, session
try {
  if (dist && (!existsSync('dist/index.html') || !existsSync('dist/play.html')))
    throw new Error('Сначала соберите игру командой npm run build.')
  const { stdout } = await run('playwriter', ['session', 'new', '--tab-group', 'towerswave'])
  session = stdout.match(/^(?:Session )?(\d+)(?: created\b|$)/m)?.[1]
  if (!session) throw new Error(stdout)

  server = dist ? await preview({ preview: address }) : await createServer({ server: { ...address, hmr: false } })
  if (!dist) await server.listen()
  const url = server.resolvedUrls.local[0]
  await run('playwriter', ['-s', session, '-e', `state.url = ${JSON.stringify(url)}; state.dist = ${dist}; state.restore = ${restore}`])
  const result = await run('playwriter', ['-s', session, '--timeout', '480000', '-f', 'scripts/first-wave.js'])
  console.log(result.stdout)
} catch (error) {
  const message = [error.stdout, error.stderr].filter(Boolean).join('\n') || error.message
  console.error(error.code === 'ENOENT' ? 'Нужны Playwriter CLI и расширение Playwriter в Chrome.' :
    message.split('\n    at ')[0].trim())
  process.exitCode = 1
} finally {
  await server?.close()
  if (session) await run('playwriter', ['session', 'delete', session])
}

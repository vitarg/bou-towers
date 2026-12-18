import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { bindGroup, runBot, telegram } from './bot.js'

process.umask(0o077)
const home = homedir()
const directory = join(home, 'Library/Application Support/Bou Towers/Telegram')
const config = join(directory, 'connection.json')
const label = 'com.vitarg.bou-towers.telegram'
const domain = 'gui/' + process.getuid()
const service = domain + '/' + label
const plist = join(home, 'Library/LaunchAgents', label + '.plist')
const connectScript = join(directory, 'Подключить Telegram.command')

function command(program, args, input) {
  return execFileSync(program, args, { input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }).trim()
}

function loaded() {
  try {
    return command('/bin/launchctl', ['print', service])
  } catch {
    return ''
  }
}

function unload() {
  if (loaded()) command('/bin/launchctl', ['bootout', service])
}

async function install() {
  const bin = name => dirname(command('/usr/bin/which', [name]))
  // npm may prepend a JavaScript wrapper. The sandbox only allows the native CLI.
  const standalone = join(home, '.local/bin')
  const codex = existsSync(join(standalone, 'codex')) ? standalone : bin('codex')
  const path = [codex, bin('gh'), dirname(process.execPath), '/usr/bin', '/bin', '/usr/sbin', '/sbin'].join(':')
  mkdirSync(directory, { recursive: true })
  mkdirSync(dirname(plist), { recursive: true })
  const entry = join(directory, 'mac.js')
  const agent = {
    Label: label,
    ProgramArguments: [process.execPath, entry, 'run'],
    WorkingDirectory: directory,
    EnvironmentVariables: { PATH: path },
    StandardErrorPath: join(directory, 'errors.log'),
    RunAtLoad: true, KeepAlive: { SuccessfulExit: false }, ThrottleInterval: 15,
  }
  const xml = command('/usr/bin/plutil', ['-convert', 'xml1', '-o', '-', '--', '-'], JSON.stringify(agent))
  // Avoid racing bootout and bootstrap when only the bot's code changed.
  const active = Boolean(loaded())
  const restart = active && existsSync(plist) && readFileSync(plist, 'utf8') === xml
  for (const file of ['bot.js', 'codex.js', 'editor.sb', 'github.js', 'guard.js', 'request.js', 'mac.js']) {
    copyFileSync(join(import.meta.dirname, file), join(directory, file))
  }
  writeFileSync(join(directory, 'package.json'), '{"type":"module"}\n')
  const quote = value => "'" + value.replaceAll("'", "'\\''") + "'"
  writeFileSync(connectScript, `#!/bin/zsh\nexec ${quote(process.execPath)} ${quote(entry)} connect\n`, { mode: 0o700 })
  if (restart) {
    command('/bin/launchctl', ['kickstart', '-k', service])
  } else {
    if (active) unload()
    writeFileSync(plist, xml)
    // A changed Node path needs a new registration. bootout can finish asynchronously.
    for (let attempt = 0; ; attempt++) {
      try {
        command('/bin/launchctl', ['bootstrap', domain, plist])
        break
      } catch (error) {
        if (!active || attempt >= 5) throw error
        await sleep(500)
      }
    }
  }
  console.log('Автозапуск установлен.', existsSync(config) ? 'Группа уже подключена.' : 'Для подключения откройте ' + connectScript)
}

function dialog(script) {
  return command('/usr/bin/osascript', ['-e', script])
}

async function connect() {
  if (!loaded()) throw new Error('Сначала выполните npm run bot:install')
  if (existsSync(config)) throw new Error('Группа уже подключена. Для смены сначала выполните npm run bot:disconnect')
  const token = dialog('text returned of (display dialog "Вставьте токен нового бота от @BotFather. Он останется на этом Mac." with title "Горные башни" default answer "" with hidden answer buttons {"Отмена", "Далее"} default button 2 cancel button 1)')
  if (!/^\d+:[\w-]{25,}$/.test(token)) throw new Error('Проверьте токен от @BotFather.')
  const api = telegram(token)
  const bot = await api('getMe')
  if (!bot.can_join_groups || !/^\w+$/.test(bot.username)) throw new Error('Разрешите добавлять бота в группы через @BotFather.')
  if ((await api('getWebhookInfo')).url) throw new Error('У этого бота уже настроен другой сервер. Создайте отдельного бота.')
  const bind = '/bind@' + bot.username + ' ' + randomBytes(12).toString('hex')
  const deadline = Date.now() + 600000
  const message = 'Скопируйте команду и отправьте её в свою группу в течение 10 минут. Все участники смогут сохранять идеи и ошибки в открытый GitHub. Нажмите «Ждать», чтобы продолжить.'
  dialog(`display dialog "${message}" with title "Горные башни" default answer "${bind}" buttons {"Отмена", "Ждать"} default button 2 cancel button 1`)
  console.log('Жду одноразовую команду в группе.')
  const chatId = await bindGroup(api, bind, deadline)
  writeFileSync(config + '.new', JSON.stringify({ token, username: bot.username, chatId }), { mode: 0o600 })
  renameSync(config + '.new', config)
  command('/bin/launchctl', ['kickstart', '-k', service])
  const help = `Бот подключён. Отправьте /help@${bot.username} в группу.`
  console.log(help)
  dialog(`display dialog "${help}" with title "Горные башни" buttons {"Готово"} default button 1 giving up after 60`)
}

try {
  switch (process.argv[2]) {
    case 'run':
      if (existsSync(config)) await runBot(JSON.parse(readFileSync(config, 'utf8')))
      break
    case 'install': await install(); break
    case 'connect': await connect(); break
    case 'status': {
      const state = loaded()
      console.log(!state ? 'Автозапуск выключен.' : !existsSync(config) ? 'Автозапуск установлен. Нужна привязка группы.'
        : /state = running/.test(state) ? 'Бот запущен.' : 'Процесс остановлен. Проверьте errors.log в ' + directory)
      break
    }
    case 'disconnect':
      unload()
      for (const file of [plist, config, config + '.new']) rmSync(file, { force: true })
      console.log('Бот остановлен. Автозапуск и данные подключения удалены.')
      break
    default: throw new Error('Неизвестная команда')
  }
} catch (error) {
  // Never print child process output or untrusted API responses.
  console.error(error.code === 401 ? 'Telegram не принял токен. Проверьте его в @BotFather.'
    : error.code === 409 ? 'Другой процесс уже получает сообщения этого бота.'
    : error.code || error.status !== undefined || error instanceof SyntaxError
      ? 'Действие отменено или служба недоступна. Проверьте npm run bot:status.'
    : error.message)
  process.exitCode = 1
}

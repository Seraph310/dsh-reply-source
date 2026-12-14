// Run from a disposable directory beside models.mjs and the test dependencies.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from 'playwright-core'

const root = import.meta.dirname
const cli = join(root, 'node_modules/@deepseek-ai/dsh/lib/bin.js')
const target = process.argv[2]
assert.ok(target, 'Pass an absolute bundle path or a GitHub install spec')
const tmp = await realpath(tmpdir())
const home = await mkdtemp(join(tmp, 'reply-source-test-'))
const env = { ...process.env, DSH_HOME: home, DO_NOT_TRACK: '1', CI: 'true' }
delete env.DSH_PROFILE
delete env.DSH_PROFILE_DIR
const run = (...args) => spawn(process.execPath, [cli, ...args], {
  cwd: home, env, stdio: ['ignore', 'pipe', 'pipe'],
})

async function install() {
  const child = run('plugin', '--profile', 'web', 'add', target)
  child.stdout.pipe(process.stdout, { end: false })
  child.stderr.pipe(process.stderr, { end: false })
  assert.equal((await once(child, 'exit'))[0], 0, 'Install failed')
  const profile = JSON.parse(await readFile(join(home, 'profiles/web/package.json')))
  assert.ok(profile.dsh.profile.bundles.includes('dsh-reply-source'), 'Bundle missing from web profile')
}

let server
let browser
async function start() {
  const overlay = join(home, 'test.yml')
  const adapter = join(root, 'models.mjs').replaceAll('\\', '/')
  // CI may lack an XDG Documents directory. Keep the first-use workspace
  // inside the same disposable directory as the profile on every platform.
  await writeFile(overlay, `- id: workspace-controller
  config:
    documentsDirectory: ${JSON.stringify(join(home, 'documents'))}
- id: agent-default-model
  config:
    provider: demo
    model: willow-mini
- insert:
    - id: reply-source-fixture
      name: ${JSON.stringify(adapter)}
`)
  server = run('web', '--patch', overlay, '--host', '127.0.0.1', '--port', '0', '--no-open')
  let output = ''
  server.stdout.on('data', data => { output += data })
  server.stderr.on('data', data => { output += data })
  for (let tick = 0; tick < 300; tick++) {
    const url = output.match(/http:\/\/127\.0\.0\.1:\d+[^\s]*\s/)?.[0].trim()
    if (url) return url
    if (server.exitCode !== null) break
    await delay(300)
  }
  throw Error('DSH failed to start. ' + output.slice(-1200))
}

async function exercise(url) {
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  const page = await browser.newPage({ locale: 'zh-CN', viewport: { width: 1200, height: 850 } })
  page.setDefaultTimeout(30000)
  const badges = page.locator('[data-dsh-reply-source]')
  const buttons = page.locator('button')
  const picker = label => buttons.filter({ hasText: label }).last()
  const check = async expected => {
    await badges.nth(expected.length - 1).waitFor()
    assert.deepEqual(await badges.allTextContents(), expected)
    assert.deepEqual(await badges.evaluateAll(nodes => nodes.map(el => el.title)), expected)
  }
  const send = async text => {
    await page.locator('[contenteditable="true"]:visible').first().click()
    await page.keyboard.insertText(text)
    await page.getByRole('button', { name: /^(发送消息|Send message)$/i }).click()
  }
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 })
  const notice = page.getByRole('button', { name: /^(继续|Continue)$/i })
  await notice.or(picker('Willow Mini')).first().waitFor()
  if (await notice.isVisible()) await notice.click()
  await picker('Willow Mini').waitFor()
  console.log('Demo model is ready')
  await send('选一句写月亮的诗。')
  const expected = ['demo/willow-mini']
  await check(expected)
  console.log('First reply is identified')
  await picker('Willow Mini').click()
  const cedar = page.getByText('Cedar Pro', { exact: true }).last()
  const menu = buttons.filter({ hasText: /模型|Model/i }).filter({ hasText: 'Willow Mini' }).last()
  if (!await cedar.isVisible()) {
    await menu.hover()
    try { await cedar.waitFor({ timeout: 1500 }) } catch { await menu.click() }
  }
  await cedar.click()
  await picker('Cedar Pro').waitFor()
  await send('换一位诗人呢？')
  expected.push('demo/cedar-pro')
  await check(expected)
  console.log('Both models remain associated with the correct messages')
  await page.reload({ waitUntil: 'domcontentloaded' })
  await check(expected)
  console.log('Both labels survived reload')
}

try {
  const { version } = JSON.parse(await readFile(join(root, 'node_modules/@deepseek-ai/dsh/package.json')))
  console.log('Testing DSH', version)
  await install()
  await exercise(await start())
} catch (error) {
  // A DSH login URL is short-lived but must never be printed to an Actions log.
  console.error(String(error.message).replace(/https?:\/\/\S+/g, '[URL]'))
  process.exitCode = 1
} finally {
  await browser?.close()
  if (server && server.exitCode === null && !server.signalCode) {
    const exited = once(server, 'exit')
    server.kill()
    await exited
  }
  if (dirname(await realpath(home)) === tmp && basename(home).startsWith('reply-source-test-')) {
    await rm(home, { recursive: true, force: true, maxRetries: 4 })
  }
}

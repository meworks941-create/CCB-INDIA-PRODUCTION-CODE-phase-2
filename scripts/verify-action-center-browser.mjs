import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const base = process.env.CCB_ACTION_CENTER_URL ?? 'http://localhost:3000'
const profile = await mkdtemp(join(tmpdir(), 'ccb-action-center-browser-'))
const evidenceDir = join(process.cwd(), 'docs', 'ccb-engineering', 'C16-action-center', 'verification')
await mkdir(evidenceDir, { recursive: true })
const chrome = spawn(process.env.CCB_CHROME ?? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
  '--headless=new', '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1',
  '--disable-gpu', '--disable-features=SkiaGraphite,WebGPU', '--user-data-dir=' + profile,
  '--disable-background-networking', '--no-first-run', 'about:blank',
], { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true })
let launchError
let diagnostics = ''
chrome.on('error', error => { launchError = error })
chrome.stderr.on('data', chunk => { diagnostics = (diagnostics + chunk.toString()).slice(-2000) })
let socket

async function until(action, label) {
  for (let attempt = 0; attempt < 160; attempt++) {
    if (launchError) throw launchError
    const result = await action()
    if (result) return result
    await delay(50)
  }
  throw new Error('Timed out: ' + label + '\n' + diagnostics)
}

try {
  const port = await until(async () => {
    try { return (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0].trim() }
    catch { return null }
  }, 'Chrome debugger')
  const tabs = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json()
  socket = new WebSocket(tabs.find(tab => tab.type === 'page').webSocketDebuggerUrl)
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true })
    socket.addEventListener('error', reject, { once: true })
  })

  const pending = new Map()
  const errors = [], outgoing = []
  let id = 0, checks = 0
  socket.addEventListener('message', message => {
    const event = JSON.parse(message.data)
    if (event.id && pending.has(event.id)) {
      const handlers = pending.get(event.id)
      pending.delete(event.id)
      if (event.error) handlers.reject(new Error(event.error.message))
      else handlers.resolve(event.result)
    }
    if (event.method === 'Runtime.exceptionThrown') errors.push(event.params.exceptionDetails.exception?.description ?? event.params.exceptionDetails.text)
    if (event.method === 'Runtime.consoleAPICalled' && event.params.type === 'error') errors.push(event.params.args.map(arg => arg.value ?? arg.description).join(' '))
    if (event.method === 'Network.requestWillBeSent' && /^https?:/.test(event.params.request.url) && !event.params.request.url.startsWith(base + '/')) outgoing.push(new URL(event.params.request.url).origin)
  })
  socket.addEventListener('close', () => { for (const entry of pending.values()) entry.reject(new Error('Chrome debugger disconnected: ' + diagnostics)) })
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const requestId = ++id
    const timer = setTimeout(() => { pending.delete(requestId); reject(new Error('Chrome did not respond to ' + method)) }, 8000)
    pending.set(requestId, { resolve: result => { clearTimeout(timer); resolve(result) }, reject: error => { clearTimeout(timer); reject(error) } })
    socket.send(JSON.stringify({ id: requestId, method, params }))
  })
  const js = async expression => {
    const reply = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (reply.exceptionDetails) throw new Error(reply.exceptionDetails.exception?.description ?? reply.exceptionDetails.text)
    return reply.result.value
  }
  const wait = expression => until(() => js(expression), expression)
  const check = async expression => { assert.ok(await js(expression), expression); checks++ }
  const find = (selector, label) => `[...document.querySelectorAll(${JSON.stringify(selector)})].find(x => x.getClientRects().length && x.textContent.trim() === ${JSON.stringify(label)})`
  const click = (selector, label) => js(find(selector, label) + '?.click()')
  const select = (selector, value) => js(`(() => { const el=document.querySelector(${JSON.stringify(selector)}); Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, ${JSON.stringify(value)}); el.dispatchEvent(new Event('change',{bubbles:true})); return true })()`)
  const labelInput = (text, selector = 'main label') => `${find(selector, text)}.querySelector('input').click()`
  const page = text => `document.querySelector('main')?.innerText.includes(${JSON.stringify(text)})`
  const noOverflow = async () => {
    const [width, viewport] = await js('[document.documentElement.scrollWidth, document.documentElement.clientWidth]')
    assert.ok(width <= viewport, `Page width ${width} exceeds viewport ${viewport}`)
    checks++
  }
  const width = value => send('Emulation.setDeviceMetricsOverride', { width: value, height: value < 768 ? 844 : 1050, deviceScaleFactor: 1, mobile: false })
  const capture = async name => {
    const { data } = await send('Page.captureScreenshot', { format: 'png' })
    await writeFile(join(evidenceDir, name + '.png'), Buffer.from(data, 'base64'))
  }
  const prefs = `(JSON.parse(localStorage.getItem([...Object.keys(localStorage)].find(key=>key.startsWith('ccb-india-demo-v1:account-preferences:')) ?? 'null') ?? 'null') ?? {deadlineReminders:false, reminderLeadHours:24, informationalUpdates:false, enabledCategories:['requires-attention','upcoming','awaiting-response']})`
  const actionState = `JSON.parse(localStorage.getItem([...Object.keys(localStorage)].find(key=>key.startsWith('ccb-india-demo-v1:action-center:'))))`
  const demoState = `JSON.parse(localStorage.getItem('ccb-india-demo-v1'))`

  await send('Page.enable')
  await send('Runtime.enable')
  await send('Network.enable')
  await width(1440)
  await send('Page.navigate', { url: base })
  await wait(find('.nav-group-toggle', 'Account') + ' !== undefined')
  await click('.nav-group-toggle', 'Account')
  await wait(find('.sidebar button', 'Notifications') + ' !== undefined')
  await click('.sidebar button', 'Notifications')
  await wait(page('Action Center'))
  await wait(actionState + '?.actions?.length >= 3')
  await wait(demoState + ' !== null')
  await check('document.querySelectorAll(".c16-action-row").length >= 3')
  await check(page('Your content is awaiting review'))
  await check(page('application is with the brand'))
  await noOverflow()
  await capture('c16-action-center-desktop')

  await select('select[aria-label="Filter actions by source"]', 'C11')
  await check('document.querySelectorAll(".c16-action-row").length === 2')
  await select('select[aria-label="Filter actions by status"]', 'Resolved')
  await check(page('No resolved actions to show'))
  await select('select[aria-label="Filter actions by status"]', 'Active')
  await select('select[aria-label="Filter actions by source"]', 'All')

  const waitingRow = '[...document.querySelectorAll(".c16-action-row")].find(row=>row.innerText.includes("Your content is awaiting review"))'
  await js(`[...${waitingRow}.querySelectorAll('button')].find(button=>button.textContent.trim()==='Mark read').click()`)
  await check(`${waitingRow}.innerText.includes('Read')`)
  await check(`${demoState}.content.find(item=>item.id==='post-5').approvalStatus === 'Pending review'`)
  await check(`${actionState}.actions.some(item=>item.entityId==='post-5' && item.readAt)`)
  await js(`${waitingRow}.querySelector('button').click()`)
  await wait(page('Content Studio'))
  await wait("document.querySelector('[aria-label=\"Search workspace content\"]')?.value === 'post-5'")
  await check("[...document.querySelectorAll('.content-item-row')].some(row=>row.innerText.includes('Emergency fund basics'))")
  await click('.sidebar button', 'Notifications')

  const plannedRow = '[...document.querySelectorAll(".c16-action-row")].find(row=>row.innerText.includes("A planned post is coming up"))'
  await check(`${plannedRow} !== undefined`)
  await js(`[...${plannedRow}.querySelectorAll('button')].find(button=>button.textContent.includes('Snooze 1 hour')).click()`)
  await check(`${actionState}.actions.some(item=>item.entityId==='post-4' && item.snoozedUntil)`)
  await check(`${demoState}.content.find(item=>item.id==='post-4').status === 'Scheduled'`)
  await select('select[aria-label="Filter actions by status"]', 'Snoozed')
  await check(page('A planned post is coming up'))
  await select('select[aria-label="Filter actions by status"]', 'Active')
  await click('.sidebar button', 'Settings')
  await wait(page('Account Settings'))
  await noOverflow()

  await js(labelInput('Enable deadline reminder indicators while the Action Center is open'))
  await click('.c16-notification-settings button', 'Cancel')
  await check(`!${prefs}.deadlineReminders`)
  await js(labelInput('Enable deadline reminder indicators while the Action Center is open'))
  await select('#c16-reminder-lead', '48')
  await js(labelInput('Show informational updates in notification counts'))
  await js(labelInput('Awaiting another party', '.c16-source-grid label'))
  await click('.c16-notification-settings button', 'Save notification preferences')
  await check(`${prefs}.deadlineReminders === true && ${prefs}.reminderLeadHours === 48 && ${prefs}.informationalUpdates === true`)
  await check(`!${prefs}.enabledCategories.includes('awaiting-response')`)

  await select('#c16-timezone', 'UTC')
  await click('main button', 'Save timezone')
  await wait(`${demoState}.professional.availability.timezone === 'UTC'`)
  await check(page('Timezone updated in your collaboration availability settings'))
  await send('Page.reload', { ignoreCache: true })
  await wait(find('.nav-group-toggle', 'Account') + ' !== undefined')
  await click('.nav-group-toggle', 'Account')
  await click('.sidebar button', 'Settings')
  await wait(page('Account Settings'))
  await check(`document.querySelector('#c16-timezone').value === 'UTC'`)
  await check(`${prefs}.reminderLeadHours === 48`)
  await check(`${actionState}.actions.some(item=>item.entityId==='post-4' && item.snoozedUntil)`)
  await capture('c16-account-settings-desktop')
  await width(375)
  await noOverflow()
  await capture('c16-account-settings-mobile')
  await click('main button', 'Manage privacy and sharing')
  await wait(page('Portfolio draft'))
  await check(page('Analytics sharing'))
  await width(375)
  await noOverflow()
  await width(1440)
  await click('.sidebar button', 'Notifications')
  await wait(page('Action Center'))
  await width(375)
  await noOverflow()
  await capture('c16-action-center-mobile')

  await width(1440)
  await js("document.querySelector('.account-menu summary').click()")
  await js("[...document.querySelectorAll('.account-menu button')].find(el=>el.textContent.includes('FinEdge India')).click()")
  await wait("document.querySelector('.profile-handle')?.innerText === 'FinEdge India'")
  await wait(find('.nav-group-toggle', 'Discover') + ' !== undefined')
  await js(`(() => { const button=${find('.nav-group-toggle', 'Discover')}; if(button.getAttribute('aria-expanded')!=='true') button.click(); return true })()`)
  await wait(find('.sidebar button', 'Discover Creators') + ' !== undefined')
  await check(`!${actionState}.actions.some(item=>item.ownerId!=='creator-owner')`)
  await js("document.querySelector('.account-menu summary').click()")
  await js("[...document.querySelectorAll('.account-menu button')].find(el=>el.textContent.includes('Wealthcrafter')).click()")
  await wait(find('.sidebar button', 'Notifications') + ' !== undefined')
  await click('.sidebar button', 'Notifications')
  await wait(page('Action Center'))
  await check(`${actionState}.actions.some(item=>item.entityId==='post-4' && item.snoozedUntil)`)
  assert.deepEqual(errors, [], 'Browser errors')
  assert.deepEqual(outgoing, [], 'Unexpected outbound HTTP requests')
  console.log(`${checks} focused C16 browser checks passed.`)
  console.log('Browser screenshots: ' + evidenceDir)
} finally {
  socket?.close()
  chrome.kill()
}

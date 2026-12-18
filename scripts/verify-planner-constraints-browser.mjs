import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const base = process.env.CCB_PLANNER_URL ?? 'http://127.0.0.1:3000'
const profile = await mkdtemp(join(tmpdir(), 'ccb-planner-browser-'))
const evidenceDir = join(process.cwd(), 'docs', 'ccb-engineering', 'C08-growth-planner', 'verification')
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
  const check = async expression => { assert.ok(await wait(expression), expression); checks++ }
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


  const planner = async () => {
    const business = find('.nav-group-toggle', 'Business')
    await wait(business + ' !== undefined')
    await js('(() => { let el=' + business + '; if(el.getAttribute("aria-expanded")!=="true") el.click(); return true })()')
    await wait(find('.sidebar button', 'Reports') + ' !== undefined')
    await click('.sidebar button', 'Reports')
    await wait(find('main button', 'Growth & experiments') + ' !== undefined')
    await click('main button', 'Growth & experiments')
    await wait('document.querySelector("#planner-week") !== null')
  }
  const browser = 'document.querySelector("[aria-label=\\"Eligible content browser\\"]")'
  const setInput = (selector, value) => js('(() => {const el=document.querySelector(' + JSON.stringify(selector) + '); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(el,' + JSON.stringify(value) + '); el.dispatchEvent(new Event("input",{bubbles:true})); return true })()')
  await send('Page.enable')
  await send('Runtime.enable')
  await send('Network.enable')
  await width(1440)
  await send('Page.navigate', { url: base })
  await planner()
  await click('main button', 'Create weekly plan')
  await check(page('Working times or workload limits are incomplete'))
  await js(find('main button', 'Choose content') + '.focus()')
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', text: '\r', windowsVirtualKeyCode: 13 })
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 })
  await check(browser + ' !== null')
  await check('Array.from(' + browser + '.querySelectorAll("button")).some(b=>b.disabled && b.textContent.includes("Emergency fund basics"))')
  await select('[aria-label="Eligible content browser"] select', 'Carousel')
  await check('!' + page('Budgeting for beginners'))
  await select('[aria-label="Eligible content browser"] select', 'Reel')
  await setInput('[aria-label="Eligible content browser"] input', 'scratch-nonexistent')
  await check(page('No matching content'))
  await setInput('[aria-label="Eligible content browser"] input', 'Budgeting for beginners')
  await click('[aria-label="Eligible content browser"] button', 'Budgeting for beginners · Reel')
  await check(page('Selected content: Budgeting for beginners'))
  await send('Page.reload', { ignoreCache: true })
  await planner()
  await check(page('Selected content: Budgeting for beginners'))
  await js('(() => {let s=JSON.parse(localStorage.getItem("ccb-india-demo-v1")); s.content.find(c=>c.id==="post-3").status="Draft"; localStorage.setItem("ccb-india-demo-v1",JSON.stringify(s)); return true})()')
  await send('Page.reload', { ignoreCache: true })
  await planner()
  await check(page('selected content is no longer available'))
  await click('main button', 'Remove content reference')
  await check('!' + page('selected content is no longer available'))
  await select('#planner-data', 'schedule-example')
  await click('main button', 'Create weekly plan')
  await check(page('Asia/Kolkata'))
  await check('!' + page('Working times or workload limits are incomplete'))
  await click('main button', 'Lock time')
  await check(page('Locked'))
  await click('main button', 'Update plan')
  await check(page('Locked'))
  await click('main button', 'Choose content')
  await check(page('Planning example reel'))
  await check('!' + page('How to build wealth in 2025'))
  await noOverflow()
  await js(browser + '.scrollIntoView({block:"center"})')
  await capture('c08-picker-desktop')
  await width(375)
  await noOverflow()
  await js(browser + '.scrollIntoView({block:"center"})')
  await capture('c08-picker-mobile')
  assert.deepEqual(errors, [], 'Browser errors')
  assert.deepEqual(outgoing, [], 'Unexpected outbound HTTP requests')
  console.log(checks + ' focused C08 browser checks passed.')
} finally {
  socket?.close()
  chrome.kill()
}


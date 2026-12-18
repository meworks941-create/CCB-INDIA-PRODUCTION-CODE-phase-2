import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { performance } from 'node:perf_hooks'
import { setTimeout as delay } from 'node:timers/promises'

const base = process.env.CCB_FORECAST_URL ?? 'http://127.0.0.1:3188'
const output = new URL('../docs/ccb-engineering/C08-growth-planner/screenshots/', import.meta.url)
const profile = await mkdtemp(join(tmpdir(), 'ccb-forecast-browser-'))
const chrome = spawn(process.env.CCB_CHROME ?? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
  '--headless=new', '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1',
  '--disable-gpu', '--disable-features=SkiaGraphite,WebGPU',
  '--user-data-dir=' + profile, '--disable-background-networking', '--no-first-run', 'about:blank',
], { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true })
let launchError
let chromeDiagnostics = ''
chrome.on('error', error => { launchError = error })
chrome.stderr.on('data', chunk => { chromeDiagnostics = (chromeDiagnostics + chunk.toString()).slice(-2000) })
let socket

async function until(condition, label) {
  for (let attempt = 0; attempt < 120; attempt++) {
    if (launchError) throw launchError
    const result = await condition()
    if (result) return result
    await delay(50)
  }
  throw new Error('Timed out: ' + label)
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
  const errors = [], warnings = [], outgoing = []
  let id = 0, checks = 0
  socket.addEventListener('message', message => {
    const event = JSON.parse(message.data)
    if (event.id) {
      const handlers = pending.get(event.id)
      pending.delete(event.id)
      if (event.error) handlers.reject(new Error(event.error.message))
      else handlers.resolve(event.result)
    }
    if (event.method === 'Runtime.exceptionThrown') errors.push(event.params.exceptionDetails.text)
    if (event.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(event.params.type)) {
      const list = event.params.type === 'error' ? errors : warnings
      list.push(event.params.args.map(arg => arg.value ?? arg.description).join(' '))
    }
    if (event.method === 'Network.requestWillBeSent' && /^https?:/.test(event.params.request.url) &&
        !event.params.request.url.startsWith(base + '/')) outgoing.push(new URL(event.params.request.url).origin)
  })
  socket.addEventListener('close', event => {
    for (const entry of pending.values()) entry.reject(new Error('Chrome debugger disconnected (' + event.code + '): ' + chromeDiagnostics))
  })
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const requestId = ++id
    const timer = setTimeout(() => {
      pending.delete(requestId)
      reject(new Error('Chrome did not respond to ' + method + ': ' + chromeDiagnostics))
    }, 8000)
    pending.set(requestId, {
      resolve: result => { clearTimeout(timer); resolve(result) },
      reject: error => { clearTimeout(timer); reject(error) },
    })
    socket.send(JSON.stringify({ id: requestId, method, params }))
  })
  const js = async (expression) => {
    const reply = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (reply.exceptionDetails) throw new Error(reply.exceptionDetails.exception?.description ?? reply.exceptionDetails.text)
    return reply.result.value
  }
  const wait = (expression) => until(() => js(expression), expression)
  const check = async (expression) => { assert.ok(await js(expression), expression); checks++ }
  const width = (value) => send('Emulation.setDeviceMetricsOverride', { width: value, height: value < 768 ? 844 : 1000, deviceScaleFactor: 1, mobile: false })
  const select = (field, value) => js(`(() => {
    const select = document.getElementById(${JSON.stringify(field)});
    select.value = ${JSON.stringify(String(value))};
    select.dispatchEvent(new Event('change', { bubbles: true }));
  })()`)
  const source = (value) => select('planner-data', value)
  const horizon = (value) => select('forecast-horizon', value)
  const page = (path) => send('Page.navigate', { url: base + path })
  const forecastText = "document.querySelector('[aria-label=\"Forecast summary\"]')?.innerText ?? ''"
  const capture = async (name) => {
    await js('document.fonts.ready.then(() => window.scrollTo(0, 0))')
    await js('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
    const { cssContentSize, cssLayoutViewport } = await send('Page.getLayoutMetrics')
    const captureWidth = await js('innerWidth')
    // Keep fixed workspace navigation at the bottom of the full-page evidence.
    await send('Emulation.setDeviceMetricsOverride', {
      width: captureWidth, height: cssContentSize.height, deviceScaleFactor: 1, mobile: false,
    })
    await js('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
    const image = await send('Page.captureScreenshot', {
      format: 'png', captureBeyondViewport: true,
      clip: { x: 0, y: 0, width: captureWidth, height: cssContentSize.height, scale: 1 },
    })
    await send('Emulation.setDeviceMetricsOverride', {
      width: captureWidth, height: cssLayoutViewport.clientHeight, deviceScaleFactor: 1, mobile: false,
    })
    await writeFile(new URL(name + '.png', output), Buffer.from(image.data, 'base64'))
  }

  await mkdir(output, { recursive: true })
  await Promise.all([send('Page.enable'), send('Runtime.enable'), send('Network.enable')])
  await width(1440)
  await page('/')
  await wait("Array.from(document.querySelectorAll('.nav-group-toggle')).some(x => x.textContent.trim() === 'Business')")
  await js("Array.from(document.querySelectorAll('.nav-group-toggle')).find(x => x.textContent.trim() === 'Business').click()")
  await wait("!!document.querySelector('button[aria-label=\"Reports\"]')")
  await js("document.querySelector('button[aria-label=\"Reports\"]').click()")
  await wait("Array.from(document.querySelectorAll('button')).some(x => x.textContent.includes('Growth & experiments'))")
  await js("Array.from(document.querySelectorAll('button')).find(x => x.textContent.includes('Growth & experiments')).click()")
  await wait("!!document.getElementById('planner-data')")
  await check("document.body.innerText.includes('Set your first growth goal')")
  await js("Array.from(document.querySelectorAll('button')).find(x => x.textContent === 'New goal').click()")
  const fill = (name, value) => js(`(() => {const e=document.querySelector('[aria-label="${name}"]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,${JSON.stringify(value)}); e.dispatchEvent(new Event('input',{bubbles:true})); e.dispatchEvent(new Event('change',{bubbles:true}));})()`)
  await fill('Target followers', '2500')
  await fill('Target date', '2027-12-31')
  await js("Array.from(document.querySelectorAll('button')).find(x => x.textContent === 'Create goal').click()")
  await wait("document.body.innerText.includes('Reach 2,500 followers')")
  await check("document.body.innerText.includes('1,794')")
  await js("Array.from(document.querySelectorAll('button')).find(x => x.textContent === 'Edit goal').click()")
  await fill('Target followers', '2600')
  await js("Array.from(document.querySelectorAll('button')).find(x => x.textContent === 'Save goal').click()")
  await wait("document.body.innerText.includes('Reach 2,600 followers')")
  await js("Array.from(document.querySelectorAll('button')).find(x => x.textContent === 'Create weekly plan').click()")
  await wait("document.body.innerText.includes('actions completed')")
  await check("document.body.innerText.includes('Build your growth baseline')")
  await js("document.querySelector('#planner-week').closest('section').querySelector('input[type=checkbox]').click()")
  await check("document.body.innerText.includes('1 of 3 actions completed')")
  await send('Page.reload')
  await wait("Array.from(document.querySelectorAll('.nav-group-toggle')).some(x => x.textContent.trim() === 'Business')")
  await js("Array.from(document.querySelectorAll('.nav-group-toggle')).find(x => x.textContent.trim() === 'Business').click()")
  await wait("!!document.querySelector('button[aria-label=\"Reports\"]')")
  await js("document.querySelector('button[aria-label=\"Reports\"]').click()")
  await wait("Array.from(document.querySelectorAll('button')).some(x => x.textContent.includes('Growth & experiments'))")
  await js("Array.from(document.querySelectorAll('button')).find(x => x.textContent.includes('Growth & experiments')).click()")
  await wait("document.body.innerText.includes('Reach 2,600 followers')")
  await check("document.body.innerText.includes('1 of 3 actions completed')")
  await js("document.querySelector('#planner-week').closest('section').querySelector('input[type=checkbox]').click()")
  await check("document.body.innerText.includes('0 of 3 actions completed')")
  await js("document.querySelector('#planner-week').closest('section').querySelector('input[type=checkbox]').focus()")
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 })
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 })
  await check("document.body.innerText.includes('1 of 3 actions completed')")
  await js("Array.from(document.querySelectorAll('button')).find(x => x.textContent === 'Update plan').click()")
  await check("document.body.innerText.includes('1 of 3 actions completed')")
  const newTarget = await send('Target.createTarget', { url: base + '/' })
  const targets = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json()
  const secondSocket = new WebSocket(targets.find(target => target.id === newTarget.targetId).webSocketDebuggerUrl)
  await new Promise((resolve, reject) => {
    secondSocket.addEventListener('open', resolve, { once: true })
    secondSocket.addEventListener('error', reject, { once: true })
  })
  let secondId = 0
  const secondPending = new Map()
  secondSocket.addEventListener('message', message => {
    const response = JSON.parse(message.data)
    if (response.id && secondPending.has(response.id)) {
      const done = secondPending.get(response.id)
      secondPending.delete(response.id)
      done(response)
    }
  })
  const secondJs = async expression => {
    const id = ++secondId
    const result = new Promise(resolve => secondPending.set(id, resolve))
    secondSocket.send(JSON.stringify({ id, method:'Runtime.evaluate', params:{ expression, returnByValue:true } }))
    const response = await result
    if (response.result.exceptionDetails) throw new Error(response.result.exceptionDetails.text)
    return response.result.result.value
  }
  await until(() => secondJs("Array.from(document.querySelectorAll('.nav-group-toggle')).some(x => x.textContent.trim() === 'Business')"), 'second tab')
  await secondJs("Array.from(document.querySelectorAll('.nav-group-toggle')).find(x => x.textContent.trim() === 'Business').click()")
  await until(() => secondJs("!!document.querySelector('button[aria-label=\"Reports\"]')"), 'second tab navigation')
  await secondJs("document.querySelector('button[aria-label=\"Reports\"]').click()")
  await until(() => secondJs("Array.from(document.querySelectorAll('button')).some(x => x.textContent.includes('Growth & experiments'))"), 'second tab workspace')
  await secondJs("Array.from(document.querySelectorAll('button')).find(x => x.textContent.includes('Growth & experiments')).click()")
  await until(() => secondJs("document.body.innerText.includes('1 of 3 actions completed')"), 'shared plan')
  await secondJs("document.querySelector('#planner-week').closest('section').querySelector('input[type=checkbox]').click()")
  await wait("document.body.innerText.includes('0 of 3 actions completed')")
  await check("document.body.innerText.includes('0 of 3 actions completed')")
  await send('Target.closeTarget', { targetId: newTarget.targetId })
  secondSocket.close()
  await js("Array.from(document.querySelectorAll('button')).find(x => x.textContent === 'Update plan').click()")
  await check("document.body.innerText.includes('0 of 3 actions completed')")
  await source('engagement-example')
  await wait("document.body.innerText.includes('Set your first growth goal')")
  await check("!document.body.innerText.includes('Reach 2,600 followers')")
  await js("Array.from(document.querySelectorAll('button')).find(x => x.textContent === 'Create weekly plan').click()")
  await wait("document.body.innerText.includes('Review posts people saved or shared')")
  await check("document.body.innerText.includes('per account reached')")
  await source('posting-example')
  await wait("document.body.innerText.includes('Create weekly plan')")
  await js("Array.from(document.querySelectorAll('button')).find(x => x.textContent === 'Create weekly plan').click()")
  await wait("document.body.innerText.includes('Try a supported posting window')")
  await check("document.body.innerText.includes('Asia/Kolkata')")
  await source('content-example')
  await wait("document.body.innerText.includes('Create weekly plan')")
  await js("Array.from(document.querySelectorAll('button')).find(x => x.textContent === 'Create weekly plan').click()")
  await wait("document.body.innerText.includes('Build your growth baseline')")
  await check("!document.body.innerText.includes('Try another Reels post')")
  await source('')
  await wait("document.body.innerText.includes('Reach 2,600 followers')")
  for (const screen of [320, 375, 390, 768, 1024, 1440]) {
    await width(screen)
    await wait(`innerWidth === ${screen}`)
    await check('document.documentElement.scrollWidth <= innerWidth')
    if (screen === 375 || screen === 1440) await capture('planner-' + screen)
  }
  assert.deepEqual(errors, [])
  console.log(JSON.stringify({checks, errors, warnings, outgoing:[...new Set(outgoing)]}))
} finally { socket?.close(); chrome.kill() }

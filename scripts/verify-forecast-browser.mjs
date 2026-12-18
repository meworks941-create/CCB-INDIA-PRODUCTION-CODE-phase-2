import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { performance } from 'node:perf_hooks'
import { setTimeout as delay } from 'node:timers/promises'

const base = process.env.CCB_FORECAST_URL ?? 'http://127.0.0.1:3187'
const output = new URL('../docs/ccb-engineering/C07-growth-forecasting/screenshots/', import.meta.url)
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
  const source = (value) => select('forecast-data', value)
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
  await wait("!!document.querySelector('button[aria-label=\"Growth Forecast\"]')")
  await js("document.querySelector('button[aria-label=\"Growth Forecast\"]').click()")
  await wait("document.querySelector('h1')?.textContent === 'Growth Forecast'")
  const hasChart = "!!document.querySelector('.recharts-line-curve[stroke-dasharray=\"6 4\"]')"
  const hasBand = "!!document.querySelector('.recharts-area-area')"
  const empty = "document.body.innerText.includes('Your growth forecast is not ready yet.')"
  await check(empty)
  await check("document.querySelector('.ix-root').innerText.includes('1,794') && !document.querySelector('.ix-chart') && !document.querySelector('.ix-example-tag')")
  await capture('empty-1440')
  await source('linear')
  await wait(hasChart)
  await check(`(${forecastText}).includes('2,240') && (${forecastText}).includes('2,268') && (${forecastText}).includes('+28')`)
  await check(hasBand)
  await check("document.querySelector('.ix-example-tag').textContent === 'Example data'")
  await check("document.querySelector('.recharts-line-curve[stroke=\"var(--blue)\"]') !== null")
  await capture('populated-1440')

  const pointer = async (fraction) => {
    const box = await js("(() => { const b = document.querySelector('.recharts-cartesian-grid').getBoundingClientRect(); return { left: b.left, top: b.top, width: b.width, height: b.height } })()")
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: box.left + box.width * fraction, y: box.top + box.height / 2 })
  }
  await pointer(0.999)
  await wait("document.querySelector('.recharts-tooltip-wrapper')?.innerText.includes('2,268')")
  await check("document.querySelector('.recharts-tooltip-wrapper').innerText.includes('2,296')")
  await pointer(0.001)
  await wait("document.querySelector('.recharts-tooltip-wrapper')?.innerText.includes('Recorded followers')")
  await check("document.querySelector('.recharts-tooltip-wrapper').innerText.includes('2,004')")
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 3, y: 3 })

  const cached = []
  for (const [days, projected] of [[14, '2,296'], [30, '2,360'], [7, '2,268'], [30, '2,360']]) {
    const start = performance.now()
    await horizon(days)
    await wait(`(${forecastText}).includes('${projected}') && !!document.querySelector('.recharts-line-curve')`)
    await js('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
    cached.push(performance.now() - start)
    await check(days === 7 ? hasBand : '!' + hasBand)
  }
  await check("document.body.innerText.includes('There isn’t enough past data to show a range for this horizon.')")
  await capture('no-range-1440')
  await horizon(7)
  await source('declining')
  await wait(`(${forecastText}).includes('1,799')`)
  await check(`(${forecastText}).includes('−21') && document.body.innerText.includes('Beyond the current forecast horizon.')`)
  await check("document.querySelector('.ix-root').innerText.includes('Declining')")
  await capture('negative-1440')

  await source('milestone')
  await wait(`(${forecastText}).includes('2,016')`)
  await check("document.body.innerText.includes('Projected around 11 Dec 2026.')")
  await source('stale')
  await wait("document.body.innerText.includes('12 days old')")
  await check("document.body.innerText.includes('From the last recorded count on 24 Nov 2026')")
  await source('short')
  await wait(empty)
  await check("document.body.innerText.includes('8 of 14 consecutive daily counts') && !document.querySelector('.ix-chart')")
  await source('gap')
  await horizon(14)
  await wait("document.body.innerText.includes('27 of 28 consecutive daily counts')")
  await check("!document.querySelector('.ix-chart')")
  await source('linear')
  await horizon(7)
  await wait(hasChart)

  const sizes = []
  for (const screen of [320, 375, 390, 768, 1024, 1440]) {
    await width(screen)
    await wait(`innerWidth === ${screen} && ${hasChart}`)
    await js('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
    await check('document.documentElement.scrollWidth <= innerWidth')
    await check("document.querySelector('.recharts-surface').getBoundingClientRect().width > 180")
    sizes.push([screen, await js('document.documentElement.scrollWidth')])
    if (screen === 375) await capture('populated-375')
    await source('')
    await wait(empty)
    await check("document.documentElement.scrollWidth <= innerWidth && document.querySelector('.ix-root').innerText.includes('1,794')")
    await source('linear')
    await wait(hasChart)
  }

  await source('')
  await wait(empty)
  await check("document.querySelector('.ix-root').innerText.includes('1,794') && !document.querySelector('.ix-example-tag') && !document.querySelector('.recharts-surface')")
  for (const path of ['/portfolio/askwealthcrafter', '/media-kit/askwealthcrafter']) {
    await page(path)
    await wait(`location.pathname === '${path}' && !!document.querySelector('main h1')`)
    await check("!document.querySelector('#forecast-data,[aria-label=\"Forecast summary\"]') && !document.body.innerText.includes('2,268')")
    await check("!document.body.innerText.includes('This page could not be found')")
  }
  assert.deepEqual(errors, [])
  checks++
  console.log(JSON.stringify({ checks, sizes, cacheSwitchMs: cached.map(value => Math.round(value)), errors, warnings, outgoing: [...new Set(outgoing)] }))
} finally {
  socket?.close()
  chrome.kill()
}

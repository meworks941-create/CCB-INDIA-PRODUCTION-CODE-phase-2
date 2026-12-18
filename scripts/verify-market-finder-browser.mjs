import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const base = process.env.CCB_MARKET_FINDER_URL ?? 'http://127.0.0.1:3000'
const profile = await mkdtemp(join(tmpdir(), 'ccb-market-finder-browser-'))
const evidenceDir = join(process.cwd(), 'docs', 'ccb-engineering', 'C17-market-finder', 'verification')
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

  const ready = 'document.querySelector("main h1")?.textContent==="Potential Market Finder"'
  const nav = async () => {
    await wait(find('.sidebar button', 'Potential Market Finder') + ' !== undefined')
    await click('.sidebar button', 'Potential Market Finder')
    await wait(ready)
  }
  const card = name => '[...document.querySelectorAll("main article")].find(article => article.querySelector("h3")?.innerText === ' + JSON.stringify(name) + ')'
  const cardButton = (name, text) => '[...' + card(name) + '.querySelectorAll("button")].find(button => button.textContent.trim() === ' + JSON.stringify(text) + ')'
  const state = 'JSON.parse(localStorage.getItem("ccb-india-demo-v1") ?? "{}")'
  const experiments = '(' + state + '.professional?.experimentLab?.records ?? [])'
  const byName = (name, input) => '[...document.querySelectorAll("main label")].find(el=>el.firstChild?.textContent.trim()===' + JSON.stringify(name) + ')?.querySelector(' + JSON.stringify(input) + ')'
  const byLabel = (name, value) => js('(() => { const el=' + byName(name, 'select') + '; Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),"value").set.call(el,' + JSON.stringify(value) + '); el.dispatchEvent(new Event("change",{bubbles:true})); return true })()')
  const command = async value => {
    await js('document.querySelector(".global-search-trigger").click()')
    await wait('document.querySelector("#global-command-search") !== null')
    await js('(() => { const el = document.querySelector("#global-command-search"); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(el,' + JSON.stringify(value) + '); el.dispatchEvent(new Event("input",{bubbles:true})); return true })()')
  }

  await send('Page.enable')
  await send('Runtime.enable')
  await send('Network.enable')
  await width(1440)
  await send('Page.navigate', { url: base })
  await nav()
  await wait(page('No eligible dated market evidence'))
  await check(page('No eligible dated market evidence'))
  await check('document.querySelectorAll("main article").length === 0')
  await noOverflow()
  await capture('c17-own-desktop')
  await select('#market-data', 'example')
  await wait(page('Budget recipes'))
  await check(page('Example data'))
  await check(page('CCB campaign demand'))
  await check(page('Typical interactions per reach was 6% versus 4%'))
  await check(page('Exploratory hypothesis'))
  await noOverflow()
  await byLabel('Opportunity type', 'topic')
  await check('!document.querySelector("#market-commercial")')
  await byLabel('Sort within each type', 'name')
  await check('document.querySelector("main article h3").innerText === "Budget recipes"')
  await js(card('Budget recipes') + '.querySelector("summary").click()')
  await check(page('+2 percentage points'))
  await check(page('5 recent posts and 5 earlier comparison posts'))
  await js(cardButton('Budget recipes', 'Save opportunity') + '.click()')
  await check(cardButton('Budget recipes', 'Remove saved opportunity') + '?.getAttribute("aria-pressed")==="true"')
  await js('document.querySelector("main input[type=checkbox]").click()')
  await check('document.querySelectorAll("main article").length === 1')
  await js(cardButton('Budget recipes', 'Review experiment') + '.click()')
  await check(page('Compare Budget recipes with Kitchen tips'))
  await check(experiments + '.length===0')
  await click('main button', 'Cancel review')
  await check(experiments + '.length===0')
  await js(cardButton('Budget recipes', 'Review experiment') + '.click()')
  await click('main button', 'Confirm and create experiment')
  await wait(experiments + '.length===1')
  await check(experiments + '[0].account.startsWith("ccb-market-finder-example:")')
  await check(experiments + '[0].assignments.length===0')
  await check(cardButton('Budget recipes', 'Open linked experiment') + ' !== undefined')
  await capture('c17-example-desktop')
  await js(cardButton('Budget recipes', 'Open linked experiment') + '.click()')
  await wait(page('Explore Budget recipes'))
  await check('document.querySelector("#experiment-data").value==="market"')
  await select('#experiment-data', '')
  await check('!' + page('Explore Budget recipes'))
  await send('Page.reload', { ignoreCache: true })
  await nav()
  await wait(page('No eligible dated market evidence'))
  await check(page('No eligible dated market evidence'))
  await select('#market-data', 'example')
  await wait(card('Budget recipes') + ' !== undefined')
  await check(cardButton('Budget recipes', 'Remove saved opportunity') + ' !== undefined')
  await check(cardButton('Budget recipes', 'Open linked experiment') + ' !== undefined')
  await width(375)
  await js(card('Budget recipes') + '.querySelector("summary").click()')
  await js(card('Budget recipes') + '.scrollIntoView({ block: "start" })')
  await noOverflow()
  await capture('c17-example-mobile')
  await select('#market-data', '')
  await wait(page('No eligible dated market evidence'))
  await js('window.scrollTo(0, 0)')
  await noOverflow()
  await capture('c17-own-mobile')
  await width(1440)
  await command('Budget recipes')
  await check('document.querySelector(".command-results")?.innerText.includes("No results found")')
  await js('document.querySelector(".command-close").click()')
  await command('Potential Market Finder')
  await check('document.querySelector(".command-results")?.innerText.includes("Potential Market Finder")')
  await js('document.querySelector(".command-close").click()')
  await js('document.querySelector(".account-menu summary").click()')
  await js('[...document.querySelectorAll(".account-menu button")].find(button => button.textContent.includes("FinEdge India")).click()')
  await wait('document.querySelector(".profile-handle")?.innerText==="FinEdge India"')
  await check('!document.querySelector(".sidebar").innerText.includes("Potential Market Finder")')
  await command('Potential Market Finder')
  await check('document.querySelector(".command-results")?.innerText.includes("No results found")')
  assert.deepEqual(errors, [], 'Browser errors')
  assert.deepEqual(outgoing, [], 'Unexpected outbound HTTP requests')
  console.log(checks + ' focused C17 browser checks passed.')
  console.log('Browser screenshots: ' + evidenceDir)
} finally {
  socket?.close()
  chrome.kill()
}


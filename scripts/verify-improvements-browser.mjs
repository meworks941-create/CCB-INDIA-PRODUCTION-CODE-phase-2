import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const base = process.env.CCB_IMPROVEMENTS_URL ?? 'http://127.0.0.1:3000'
const profile = await mkdtemp(join(tmpdir(), 'ccb-improvements-browser-'))
const evidenceDir = join(process.cwd(), 'docs', 'ccb-engineering', 'C18-private-improvements', 'verification')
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


  const heading = 'document.querySelector("main h1")?.textContent==="Areas to Improve"'
  const nav = async () => {
    await wait(find('.sidebar button', 'Areas to Improve') + ' !== undefined')
    await click('.sidebar button', 'Areas to Improve')
    await wait(heading)
  }
  const card = name => '[...document.querySelectorAll("main article")].find(a=>a.querySelector("h3")?.innerText===' + JSON.stringify(name) + ')'
  const button = (name, label) => '[...' + card(name) + '.querySelectorAll("button")].find(b=>b.textContent.trim()===' + JSON.stringify(label) + ')'
  const hit = (name, label) => js(button(name, label) + '.click()')
  const model = 'JSON.parse(localStorage.getItem("ccb-india-demo-v1")??"{}")'
  const plans = '(' + model + '.professional?.growthPlanner?.plans??[])'
  const experiments = '(' + model + '.professional?.experimentLab?.records??[])'
  const tracked = 'Review your tracked Reel interaction rate'
  const reels = 'Review interactions per reach for Reels'
  const command = async value => {
    await js('document.querySelector(".global-search-trigger").click()')
    await wait('document.querySelector("#global-command-search") !== null')
    await js('(() => { const el=document.querySelector("#global-command-search"); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(el,' +
      JSON.stringify(value) + '); el.dispatchEvent(new Event("input",{bubbles:true})); return true })()')
  }
  await send('Page.enable')
  await send('Runtime.enable')
  await send('Network.enable')
  await width(1440)
  await send('Page.navigate', { url: base })
  await nav()
  await check(page('No eligible dated diagnostic evidence'))
  await check('!document.querySelector("main article")')
  await click('main summary', 'Optional improvement targets')
  await js('(() => {const el=document.querySelector("main input[name=country]"); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(el,"India"); el.dispatchEvent(new Event("input",{bubbles:true})); return true})()')
  await js('(() => {const el=document.querySelector("main input[name=countryShare]"); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(el,"60"); el.dispatchEvent(new Event("input",{bubbles:true})); return true})()')
  await click('main button', 'Save improvement targets')
  await check('[...Object.keys(localStorage)].some(k => k.includes("private-improvements:") && k.endsWith(":preferences") && JSON.parse(localStorage.getItem(k)).value.country.label === "IN")')
  await noOverflow()
  await capture('c18-account-desktop')
  await select('#improvements-data', 'example')
  await check(page('Example data'))
  await check('document.querySelectorAll("main section[aria-labelledby^=improvements-] h2").length >= 8')
  await check(card(reels) + '.innerText.includes("3.4%") && ' + card(reels) + '.innerText.includes("5.2%")')
  await hit(tracked, 'Save improvement')
  await check(button(tracked, 'Remove saved improvement') + ' !== undefined')
  await hit(reels, 'Review corrective plan')
  await check(page('The follow-up depends on completing the review'))
  await check(plans + '.length===0')
  await click('[aria-label="Review corrective plan"] button', 'Cancel review')
  await check(plans + '.length===0')
  await hit(reels, 'Review corrective plan')
  await check('![...document.querySelectorAll("button")].find(b=>b.innerText==="Confirm and add to weekly plan").disabled')
  await click('[aria-label="Review corrective plan"] button', 'Confirm and add to weekly plan')
  await check(plans + '.length===1 && ' + plans + '[0].account.startsWith("improvement-example:")')
  await check(plans + '[0].actions.length===2 && ' + plans + '[0].actions[1].dependencies.length===1')
  await check(button(reels, 'Open linked weekly plan') + ' !== undefined')
  await hit(reels, 'Open linked weekly plan')
  await check(page('Review a private improvement'))
  await check(page('Complete the prerequisite before marking this activity done'))
  await nav()
  await select('#improvements-data', 'example')
  await hit(reels, 'Review corrective experiment')
  await check(experiments + '.length===0')
  await click('[aria-label="Review corrective experiment"] button', 'Cancel review')
  await check(experiments + '.length===0')
  await hit(reels, 'Review corrective experiment')
  await click('[aria-label="Review corrective experiment"] button', 'Confirm and create comparison')
  await check(experiments + '.length===1 && ' + experiments + '[0].account.startsWith("improvement-example:")')
  await check(button(reels, 'Open linked experiment') + ' !== undefined')
  await hit(reels, 'Open linked experiment')
  await check(page('Compare a corrective content variation'))
  await check('document.querySelector("#experiment-data")?.value==="improvement"')
  await select('#experiment-data', '')
  await check('!' + page('Compare a corrective content variation'))
  await send('Page.reload', { ignoreCache: true })
  await nav()
  await check(page('No eligible dated diagnostic evidence'))
  await click('main summary', 'Optional improvement targets')
  await check('document.querySelector("main input[name=countryShare]")?.value==="60"')
  await select('#improvements-data', 'followup')
  await js('document.querySelector("main input[type=checkbox]").click()')
  await check(card(tracked) + '.innerText.includes("Improving")')
  await check(card(tracked) + '.innerText.includes("+0.80 percentage points")')
  await check(button(reels, 'Open linked experiment') + ' !== undefined')
  await noOverflow()
  await capture('c18-example-desktop')
  await width(375)
  await js(card(tracked) + '.querySelector("summary").click()')
  await js(card(tracked) + '.scrollIntoView({block:"center"})')
  await noOverflow()
  await capture('c18-example-mobile')
  await select('#improvements-data', '')
  await js('document.querySelector("main input[type=checkbox]").click()')
  await check(page('No eligible dated diagnostic evidence'))
  await noOverflow()
  await js('window.scrollTo(0,0)')
  await capture('c18-account-mobile')
  await width(1440)
  await command(tracked)
  await check('document.querySelector(".command-results")?.innerText.includes("No results found")')
  await js('document.querySelector(".command-close").click()')
  await js('document.querySelector(".account-menu summary").click()')
  await js('[...document.querySelectorAll(".account-menu button")].find(b=>b.textContent.includes("FinEdge India")).click()')
  await check('document.querySelector(".profile-handle")?.innerText==="FinEdge India"')
  await check('!document.querySelector(".sidebar").innerText.includes("Areas to Improve")')
  await command('Areas to Improve')
  await check('document.querySelector(".command-results")?.innerText.includes("No results found")')
  assert.deepEqual(errors, [], 'Browser errors')
  assert.deepEqual(outgoing, [], 'Unexpected outbound HTTP requests')
  console.log(checks + ' focused C18 browser checks passed.')
} finally {
  socket?.close()
  chrome.kill()
}


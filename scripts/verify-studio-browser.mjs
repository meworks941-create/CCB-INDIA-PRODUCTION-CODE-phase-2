import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const base = process.env.CCB_STUDIO_URL ?? 'http://127.0.0.1:3191'
const output = new URL('../docs/ccb-engineering/C11-content-studio/screenshots/', import.meta.url)
const profile = await mkdtemp(join(tmpdir(), 'ccb-studio-browser-'))
const chrome = spawn(process.env.CCB_CHROME ?? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
  '--headless=new', '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1',
  '--disable-gpu', '--disable-features=SkiaGraphite,WebGPU',
  '--user-data-dir=' + profile, '--disable-background-networking', '--no-first-run', 'about:blank',
], { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true })
let launchError
let diagnostics = ''
chrome.on('error', error => { launchError = error })
chrome.stderr.on('data', chunk => { diagnostics = (diagnostics + chunk.toString()).slice(-2000) })
let socket

async function until(action, label) {
  for (let attempt = 0; attempt < 120; attempt++) {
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
    if (event.method === 'Network.requestWillBeSent' && /^https?:/.test(event.params.request.url) &&
        !event.params.request.url.startsWith(base + '/')) outgoing.push(new URL(event.params.request.url).origin)
  })
  socket.addEventListener('close', () => {
    for (const entry of pending.values()) entry.reject(new Error('Chrome debugger disconnected: ' + diagnostics))
  })
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const requestId = ++id
    const timer = setTimeout(() => {
      pending.delete(requestId)
      reject(new Error('Chrome did not respond to ' + method))
    }, 8000)
    pending.set(requestId, {
      resolve: result => { clearTimeout(timer); resolve(result) },
      reject: error => { clearTimeout(timer); reject(error) },
    })
    socket.send(JSON.stringify({ id: requestId, method, params }))
  })
  const js = async expression => {
    const reply = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (reply.exceptionDetails) throw new Error(reply.exceptionDetails.exception?.description ?? reply.exceptionDetails.text)
    return reply.result.value
  }
  const wait = expression => until(() => js(expression), expression)
  const check = async expression => { assert.ok(await js(expression), expression); checks++ }
  const noOverflow = async () => {
    const [width, viewport] = await js('[document.documentElement.scrollWidth, document.documentElement.clientWidth]')
    assert.ok(width <= viewport, 'Page width ' + width + ' exceeds viewport ' + viewport)
    checks++
  }
  const width = value => send('Emulation.setDeviceMetricsOverride', { width: value, height: value < 768 ? 844 : 1050, deviceScaleFactor: 1, mobile: false })
  const click = (label, area = 'main') => js('([...document.querySelectorAll(' + JSON.stringify(area + ' button') + ')].find(x => x.textContent.trim() === ' + JSON.stringify(label) + ')).click()')
  const page = text => "document.querySelector('main').innerText.includes(" + JSON.stringify(text) + ')'
  const select = (selector, value) => js('(() => { const el = document.querySelector(' + JSON.stringify(selector) + '); el.value = ' + JSON.stringify(value) + "; el.dispatchEvent(new Event('change',{bubbles:true})); })()")
  const fill = (selector, text) => js('(() => { const el = document.querySelector(' + JSON.stringify(selector) + '); Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),"value").set.call(el,' +
    JSON.stringify(text) + "); el.dispatchEvent(new Event('input',{bubbles:true})); })()")
  const pickPhoto = () => js("(async () => { const c = document.createElement('canvas'); c.width = c.height = 720; const ctx = c.getContext('2d'); " +
    "ctx.fillStyle = '#f7f8fc'; ctx.fillRect(0,0,720,720); ctx.fillStyle = '#6945ed'; ctx.fillRect(80,80,560,560); ctx.fillStyle = '#fff'; " +
    "ctx.font = '48px system-ui'; ctx.textAlign = 'center'; ctx.fillText('Studio example',360,375); const blob = await new Promise(resolve => c.toBlob(resolve,'image/jpeg')); " +
    "const input = document.querySelector('main input[type=file]'); const files = new DataTransfer(); files.items.add(new File([blob],'studio-fixture.jpg',{type:'image/jpeg'})); " +
    "input.files = files.files; input.dispatchEvent(new Event('change',{bubbles:true})); })()")
  const capture = async (name, selector) => {
    await js(selector ? 'document.fonts.ready.then(() => { document.querySelector(' + JSON.stringify(selector) + ').scrollIntoView({block:"center"}); })' : 'document.fonts.ready.then(() => scrollTo(0, 0))')
    await js('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
    const { data } = await send('Page.captureScreenshot', { format: 'png' })
    await writeFile(new URL(name + '.png', output), Buffer.from(data, 'base64'))
  }
  const openStudio = async () => {
    await wait("!!document.querySelector('button[aria-label=\"Create post\"]')")
    await js("document.querySelector('button[aria-label=\"Create post\"]').click()")
    await wait(page('Create, preview and publish your content.'))
  }

  await mkdir(output, { recursive: true })
  await send('Page.enable')
  await send('Runtime.enable')
  await send('Network.enable')
  await width(1440)
  await send('Page.navigate', { url: base })
  await openStudio()
  await check(page('@askwealthcrafter'))
  await check("[...document.querySelectorAll('main option')].find(el => el.value === 'Story').disabled")
  await noOverflow()

  const name = 'Budget habit demo'
  const caption = 'One small change. #Budget <img src=x onerror=alert(1)>'
  await pickPhoto()
  await wait("document.querySelector('main img[alt=\"Selected JPEG preview\"]')?.naturalWidth === 720")
  await check("document.querySelector('main img[alt=\"Selected JPEG preview\"]').src.startsWith('blob:')")
  await fill('main fieldset input[type="text"], main fieldset input:not([type])', name)
  await fill('main textarea', caption)
  await click('Save draft')
  await wait(page('Draft saved in this browser.'))
  await check("[...Object.values(localStorage)].some(v => v.includes('Budget habit demo'))")
  await check("![...Object.values(localStorage)].some(v => v.includes('studio-fixture.jpg') || v.includes('blob:') || v.includes('data:image'))")

  await send('Page.reload', { ignoreCache: true })
  await openStudio()
  await click('Drafts')
  await wait(page(name))
  await click('Open draft')
  await wait(page('Draft opened. Select your media again to publish.'))
  await check('document.querySelector("main textarea").value === ' + JSON.stringify(caption))
  await check(page('No media selected'))
  await click('Review and publish')
  await wait(page('Choose one media file.'))
  await pickPhoto()
  await wait("document.querySelector('main img[alt=\"Selected JPEG preview\"]')?.naturalWidth === 720")
  await click('Review and publish')
  await wait(page('Review publication'))
  await check(page(caption))
  await check("!document.querySelector('img[src=x]')")
  await check("!!document.querySelector('[aria-label=\"Confirm simulated publication for @askwealthcrafter\"]')")
  await check("getComputedStyle(document.querySelector('[aria-label=\"Confirm simulated publication for @askwealthcrafter\"]')).color === 'rgb(255, 255, 255)'")
  await capture('studio-review-desktop', '#studio-review')

  await js("(() => { const button = document.querySelector('[aria-label=\"Confirm simulated publication for @askwealthcrafter\"]'); button.click(); button.click(); })()")
  await wait(page('Simulated publication confirmed.'))
  await click('View published content')
  await wait(page('Publishing history'))
  await check("[...document.querySelectorAll('main h3')].filter(el => el.innerText === 'Budget habit demo').length === 1")
  await check(page('Performance information is not available'))
  await check("![...document.querySelectorAll('main a')].some(a => a.href.includes('instagram.com'))")

  await width(390)
  await noOverflow()
  await capture('studio-history-mobile')
  await select('select[aria-label="Target Instagram account"], section[aria-labelledby="studio-account"] select', 'demo:business')
  await wait(page('No publishing history'))
  await check('!' + page(name))
  await click('Create')
  await wait(page('Create content'))
  await check("[...document.querySelectorAll('main option')].some(el => el.value === 'Story' && !el.disabled)")
  await noOverflow()
  await send('Page.reload', { ignoreCache: true })
  await openStudio()
  await click('Published content')
  await wait(page(name))
  await check("[...document.querySelectorAll('main h3')].filter(el => el.innerText === 'Budget habit demo').length === 1")

  await width(1440)
  await click('Content', '.sidebar')
  await click('Content Calendar', '.sidebar')
  await wait(page('Content calendar'))
  await click('Add content')
  await check("document.querySelector('[role=dialog]').innerText.includes('Schedule') && !document.querySelector('[role=dialog]').innerText.includes('Publish now')")
  await js("document.querySelector('button[aria-label=\"Close dialog\"]').click()")
  await js("document.querySelector('.account-menu summary').click(); [...document.querySelectorAll('.account-popover button')].find(button => button.textContent.includes('FinEdge India')).click()")
  await wait("!!document.querySelector('[aria-label=\"brand workspace navigation\"] button[aria-label=\"Content Studio\"]')")
  await click('Content Studio', '.sidebar')
  await wait(page('FinEdge India Content Studio'))
  await click('Create post')
  await check("document.querySelector('[role=dialog]').innerText.includes('Publish now')")
  assert.deepEqual(errors, [], 'Browser errors')
  assert.deepEqual(outgoing, [], 'Unexpected outbound HTTP requests')
  console.log((checks + 2) + ' focused Studio browser checks passed. Desktop and mobile screenshots saved.')
} finally {
  socket?.close()
  chrome.kill()
}

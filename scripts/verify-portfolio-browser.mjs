import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const base = process.env.CCB_PORTFOLIO_URL ?? 'http://localhost:3000'
const profile = await mkdtemp(join(tmpdir(), 'ccb-portfolio-browser-'))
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
  const page = text => "document.querySelector('main').innerText.includes(" + JSON.stringify(text) + ')'

  const find = (selector, label) => "[...document.querySelectorAll(" + JSON.stringify(selector) + ")].find(x => x.textContent.trim() === " + JSON.stringify(label) + ")"
  const press = (selector, label) => js(find(selector, label) + '.click()')
  const input = (selector, value) => js('(() => { const el = document.querySelector(' + JSON.stringify(selector) + '); Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value").set.call(el,' +
    JSON.stringify(value) + '); el.dispatchEvent(new Event("input",{bubbles:true})) })()')
  const nav = label => press('.sidebar button', label)
  const keys = { portfolio: 'ccb-india-demo-v1:portfolio:v2' }
  const saved = 'JSON.parse(localStorage.getItem(' + JSON.stringify(keys.portfolio) + '))'
  const readDoc = "document.querySelector('.c14-document')?.innerText ?? ''"
  const canFind = label => find('main button', label)
  const shows = term => '(' + readDoc + ').includes(' + JSON.stringify(term) + ')'

  await send('Page.enable')
  await send('Runtime.enable')
  await send('Network.enable')
  await width(1440)
  await send('Page.navigate', { url: base })
  await wait(find('.sidebar button', 'Business') + ' !== undefined')
  await nav('Business')
  await wait(find('.sidebar button', 'My Portfolio') + ' !== undefined')
  await nav('My Portfolio')
  await wait(page('Portfolio draft'))
  await check(page('Brand preview of your draft'))
  await check('!(' + readDoc + ').includes("1,794")')
  await check('!(' + readDoc + ').includes("39,746")')
  const captureApp = async name => {
    const { data } = await send('Page.captureScreenshot', { format: 'png' })
    await writeFile(join(profile, name + '.png'), Buffer.from(data, 'base64'))
  }
  await captureApp('c14-editor-desktop')
  await width(375)
  await noOverflow()
  await check("document.querySelector('.portfolio-editor').getBoundingClientRect().top < document.querySelector('.portfolio-preview-column').getBoundingClientRect().top")
  await check("getComputedStyle(document.querySelector('.c14-publish-action')).color === 'rgb(255, 255, 255)'")
  await captureApp('c14-editor-mobile')
  await width(1440)
  await js(find('main summary', 'Portfolio sections and order') + '.click()')
  await js("[...document.querySelectorAll('main label')].find(label => label.textContent.trim() === 'Analytics').querySelector('input').click()")
  await js(find('main summary', 'Analytics sharing') + '.click()')
  await js("[...document.querySelectorAll('main .portfolio-stat-toggle')].find(label => label.querySelector('strong')?.textContent === 'Followers').querySelector('input').click()")
  await check(saved + '.disclosure.selectedMetrics.includes("followers")')
  await check(page('No dated measurements are available for your connected account.'))
  await check('!(' + readDoc + ').includes("1,794")')
  await js("[...document.querySelectorAll('main .portfolio-stat-toggle')].find(label => label.querySelector('strong')?.textContent === 'Followers').querySelector('input').click()")
  await check('!' + saved + '.disclosure.selectedMetrics.includes("followers")')
  await input('.portfolio-editor input[maxlength="100"]', 'C14 Portfolio Review')
  await wait(shows('C14 Portfolio Review'))
  const long = ('The first paragraph explains the creator\'s approach to educational content and how accessible stories make complex ideas practical. ').repeat(21) + ' Final biography marker.'
  await input('.portfolio-editor textarea[maxlength="3000"]', long)
  await wait(shows('Final biography marker.'))
  await press('main button', 'Publish portfolio')
  await wait(page('Portfolio published in this browser'))
  await check(saved + '.publishedSnapshot.name === "C14 Portfolio Review"')
  await input('.portfolio-editor input[maxlength="100"]', 'Unpublished edit marker')
  await wait(shows('Unpublished edit marker'))
  await check(saved + '.publishedSnapshot.name === "C14 Portfolio Review"')
  await check(saved + '.publishedSnapshot.bio.endsWith("Final biography marker.")')
  await press('main button', 'Open media kit')
  await wait(page('Media kit settings'))
  await check(shows('C14 Portfolio Review'))
  await check('!(' + readDoc + ').includes("Unpublished edit marker")')
  await input('.portfolio-editor input[maxlength="120"]', 'C14 export review')
  await wait(shows('C14 export review'))
  await check(saved + '.disclosure.kitTitle === "C14 export review"')
  await noOverflow()
  await width(375)
  await noOverflow()
  await width(1440)

  await js("document.querySelector('.account-menu summary').click()")
  await js("[...document.querySelectorAll('.account-menu button')].find(el => el.textContent.includes('FinEdge India')).click()")
  await wait(find('.sidebar button', 'Discover Creators') + ' !== undefined')
  await nav('Discover Creators')
  await wait(page('C14 Portfolio Review'))
  await press('main button', 'View portfolio')
  await wait(shows('C14 Portfolio Review'))
  await check('!(' + readDoc + ').includes("1,794")')
  await check('!(' + readDoc + ').includes("Unpublished edit marker")')

  // Build an intentionally long, creator-entered test document through a separate fixture snapshot.
  await js('(() => { const p = ' + saved + '; p.publishedSnapshot.projects = Array.from({length: 34}, (_, i) => "Project " + (i + 1) + ". " + "A textual collaboration example and contextual description. ".repeat(8)); localStorage.setItem(' + JSON.stringify(keys.portfolio) + ', JSON.stringify(p)) })()')
  await send('Page.navigate', { url: base + '/media-kit/askwealthcrafter' })
  await wait(shows('C14 export review'))
  await check(shows('Project 34.'))
  await check(page('Copies saved or shared outside CCB cannot be recalled.'))
  await check(canFind('Print / save as PDF') + ' !== undefined')
  await noOverflow()
  await width(375)
  await noOverflow()
  await width(1440)

  // Verify the action refreshes before printing, then use Chromium's real print compositor.
  await js('window.__c14Print = false; window.print = () => { window.__c14Print = true }')
  await press('main button', 'Print / save as PDF')
  await check('window.__c14Print')
  await js('document.fonts.ready.then(() => true)')
  const pdf = await send('Page.printToPDF', { printBackground: true, preferCSSPageSize: true, displayHeaderFooter: false })
  const pdfPath = join(profile, 'c14-media-kit.pdf')
  const pdfBytes = Buffer.from(pdf.data, 'base64')
  assert.ok((pdfBytes.toString('latin1').match(/\/Type\s*\/Page\b/g) ?? []).length >= 2, 'Expected multiple printed pages')
  checks++
  await writeFile(pdfPath, pdfBytes)
  const screenshot = await send('Page.captureScreenshot', { format: 'png' })
  await writeFile(join(profile, 'c14-desktop.png'), Buffer.from(screenshot.data, 'base64'))
  await width(375)
  const mobile = await send('Page.captureScreenshot', { format: 'png' })
  await writeFile(join(profile, 'c14-mobile.png'), Buffer.from(mobile.data, 'base64'))

  await js('(() => { const p = ' + saved + '; p.published = false; localStorage.setItem(' + JSON.stringify(keys.portfolio) + ', JSON.stringify(p)); })()')
  await js("window.dispatchEvent(new Event('focus'))")
  await wait(page('Portfolio unavailable'))
  await check('!document.querySelector(".c14-document")')
  await send('Page.reload', { ignoreCache: true })
  await wait(page('Portfolio unavailable'))
  await check('!document.querySelector(".c14-document")')
  assert.deepEqual(errors, [], 'Browser errors')
  assert.deepEqual(outgoing, [], 'Unexpected outbound HTTP requests')
  console.log((checks + 2) + ' focused C14 browser checks passed.')
  console.log('Evidence directory: ' + profile)
} finally {
  socket?.close()
  chrome.kill()
}

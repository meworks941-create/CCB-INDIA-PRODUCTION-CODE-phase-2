import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const base = process.env.CCB_CAMPAIGN_URL ?? 'http://localhost:3000'
const profile = await mkdtemp(join(tmpdir(), 'ccb-campaign-browser-'))
const chrome = spawn(process.env.CCB_CHROME ?? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
  '--headless=new', '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1',
  '--no-sandbox', '--disable-gpu', '--disable-gpu-sandbox', '--disable-features=SkiaGraphite,WebGPU',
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
  const find = (selector, label) => "[...document.querySelectorAll(" + JSON.stringify(selector) + ")].find(x => x.getClientRects().length && x.textContent.trim() === " + JSON.stringify(label) + ")"
  const click = (selector, label) => js(find(selector, label) + '.click()')
  const button = label => click('main button', label)
  const labelControl = (label, tag) => "[...document.querySelectorAll('.c15-workspace label')].find(el => el.getClientRects().length && [...el.childNodes].some(node => node.nodeType === 3 && node.textContent.trim() === " +
    JSON.stringify(label) + ")).querySelector(" + JSON.stringify(tag) + ")"
  const change = (label, tag, value) => js('(() => { const el = ' + labelControl(label, tag) + '; Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value").set.call(el,' +
    JSON.stringify(value) + '); el.dispatchEvent(new Event(el.tagName === "SELECT" ? "change" : "input",{bubbles:true})) })()')
  const toggle = label => js(labelControl(label, 'input') + '.click()')
  const has = (selector, value) => '(document.querySelector(' + JSON.stringify(selector) + ')?.innerText ?? "").includes(' + JSON.stringify(value) + ')'
  const preview = value => has('.c15-preview .c15-document', value)
  const printed = value => has('.c15-print-root .c15-document', value)
  const profileKey = "[...Object.keys(localStorage)].find(k => k.startsWith('ccb-india-demo-v1:campaign-reports:v1:') && k.includes('c15-fictional') && !k.endsWith(':selected'))"
  const openReports = async () => {
    if (!await js(find('.sidebar button', 'Reports') + ' !== undefined')) {
      await wait(find('.sidebar button', 'Business') + ' !== undefined')
      await click('.sidebar button', 'Business')
    }
    await wait(find('.sidebar button', 'Reports') + ' !== undefined')
    await click('.sidebar button', 'Reports')
    await wait(page('Campaign reports'))
  }
  async function capture(name) {
    const screenshot = await send('Page.captureScreenshot', { format: 'png' })
    await writeFile(join(profile, name + '.png'), Buffer.from(screenshot.data, 'base64'))
  }

  await send('Page.enable')
  await send('Runtime.enable')
  await send('Network.enable')
  await width(1440)
  await send('Page.navigate', { url: base })
  await openReports()
  await check(page('Analytics require verified campaign content and measurements.'))
  await check('!document.body.innerText.includes("Generate report from completed collaboration")')
  await button('Open fictional example')
  await button('New report')
  await check('!!document.querySelector(".c15-editor")')
  await change('Report title', 'input', 'C15 Cycling report')
  await click('main summary', 'Agreed KPI targets')
  await change('Target value', 'input', '20000')
  await button('Add agreed target')
  await change('Creator-recorded objective', 'textarea', 'PRIVATE OBJECTIVE MARKER')
  const commentary = Array.from({ length: 36 }, (_, i) => 'Paragraph ' + (i + 1) +
    '. The cycling campaign combined practical route guidance with accessibility notes for new riders. The creator recorded the publication decisions and reviewed the results with the participating team.').join('\n\n') +
    '\n\nFinal authorized commentary marker.'
  // Preserve the final marker within the UI length limit while exercising page breaks.
  const long = commentary.slice(0, 5900) + '\n\nFinal authorized commentary marker.'
  await change('Creator commentary', 'textarea', long)
  await button('Save and generate report')
  await wait(has('.c15-results', '25,000'))
  await check(has('.c15-results', '5.5%'))
  await check(has('.c15-results', '125% of target'))
  await check(has('.c15-results', 'PRIVATE OBJECTIVE MARKER'))
  await check('!document.querySelector(".c15-preview")')
  await change('Measurement basis', 'select', 'first-seven-days')
  await button('Save and generate report')
  await wait(has('.c15-results', '2 percentage points'))
  await check(has('.c15-results', '50% relative'))
  await check(has('.c15-results', 'not assessable'))
  await change('Measurement basis', 'select', 'interval')
  await toggle('Keep the report private')
  await toggle('Authorize external preview and printing')
  await toggle('Include delivery summary')
  await toggle('Include creator commentary')
  await change('Share one campaign metric', 'select', 'views')
  await button('Save and generate report')
  assert.deepEqual(await js('[...document.querySelectorAll(".c15-editor :invalid")].map(x => x.validationMessage || x.tagName)'), [])
  await wait(has('.c15-editor', 'Report settings saved.'))
  assert.deepEqual(await js('JSON.parse(localStorage.getItem(' + profileKey + '))[0].basis'), 'interval')
  assert.deepEqual(await js('JSON.parse(localStorage.getItem(' + profileKey + '))[0].shareMetric'), 'views')
  assert.deepEqual(await js('JSON.parse(localStorage.getItem(' + profileKey + '))[0].shared'), true)
  await wait(preview('25,000'))
  await check(preview('3 of 3 required deliverables'))
  await check(preview('Final authorized commentary marker'))
  await check('!(' + preview('PRIVATE OBJECTIVE MARKER') + ')')
  await check('!(' + preview('5.5%') + ')')
  await check('!(' + preview('Summed content reach') + ')')
  await noOverflow()
  await capture('c15-desktop')
  await width(375)
  await noOverflow()
  await js("document.querySelector('.c15-workspace').scrollIntoView({block:'start'})")
  await capture('c15-mobile')
  await width(1440)
  await js('window.__c15Prints = 0; window.print = () => { window.__c15Prints++ }')
  await button('Print / Save as PDF')
  await check('window.__c15Prints === 1')
  await send('Emulation.setEmulatedMedia', { media: 'print' })
  await check(printed('25,000'))
  await check(printed('Final authorized commentary marker'))
  await check("getComputedStyle(document.querySelector('.c15-workspace')).display === 'none'")
  await check("!document.querySelector('.c15-print-root button')")
  await js('document.fonts.ready.then(() => true)')
  const pdf = await send('Page.printToPDF', { printBackground: true, preferCSSPageSize: true, displayHeaderFooter: false })
  const pdfBytes = Buffer.from(pdf.data, 'base64')
  const pageCount = (pdfBytes.toString('latin1').match(/\/Type\s*\/Page\b/g) ?? []).length
  assert.ok(pageCount >= 2, 'Expected multiple printed pages')
  checks++
  await writeFile(join(profile, 'c15-campaign-report.pdf'), pdfBytes)
  await send('Emulation.setEmulatedMedia', { media: '' })
  await js("window.dispatchEvent(new Event('afterprint'))")
  // Change persisted consent without notifying the still-open preview. Print must check storage itself.
  await js('(() => { const key = ' + profileKey + '; window.__validC15 = localStorage.getItem(key); const items = JSON.parse(window.__validC15); items[0].shared = false; localStorage.setItem(key, JSON.stringify(items)) })()')
  await button('Print / Save as PDF')
  await check('window.__c15Prints === 1')
  await check(page('Printing is unavailable. Check the current sharing settings.'))
  await js('localStorage.setItem(' + profileKey + ', window.__validC15)')
  await send('Page.reload', { ignoreCache: true })
  await openReports()
  await button('Open fictional example')
  await wait(preview('C15 Cycling report'))
  await checkedReload()
  async function checkedReload() {
    await check(preview('25,000'))
    await check(preview('Final authorized commentary marker'))
    await button('Edit report')
    await button('Revoke sharing')
    await wait('!document.querySelector(".c15-preview")')
    await check('JSON.parse(localStorage.getItem(' + profileKey + '))[0].shared === false')
    await check('!document.querySelector(".c15-print-root")')
    await check(has('.c15-results', '25,000'))
  }
  assert.deepEqual(errors, [], 'Browser errors')
  assert.deepEqual(outgoing, [], 'Unexpected outbound HTTP requests')
  console.log((checks + 2) + ' focused C15 Chromium checks passed. Printed pages: ' + pageCount)
  console.log('Evidence directory: ' + profile)
} finally {
  socket?.close()
  chrome.kill()
}

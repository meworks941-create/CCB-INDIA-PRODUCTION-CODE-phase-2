import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

export async function verifyBrandBrowser(moduleName, scenario, {commandTimeoutMs = 10_000} = {}) {
  const base = process.env.CCB_BRAND_DASHBOARD_URL ?? 'http://127.0.0.1:3000'
  const profile = await mkdtemp(join(tmpdir(), 'ccb-brand-dashboard-browser-'))
  const evidenceDir = join(process.cwd(), 'docs', 'ccb-engineering', moduleName, 'verification')
  await mkdir(evidenceDir, { recursive: true })
  const chrome = spawn(process.env.CCB_CHROME ?? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
    '--headless=new', '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1',
    '--no-sandbox', '--disable-gpu', '--disable-gpu-sandbox', '--disable-features=SkiaGraphite,WebGPU', '--user-data-dir=' + profile,
    '--disable-background-networking', '--no-first-run', 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true })
  let launchError
  let diagnostics = ''
  chrome.on('error', error => { launchError = error })
  chrome.stderr.on('data', chunk => { diagnostics = (diagnostics + chunk.toString()).slice(-2000) })
  let socket

  async function until(action, label) {
    for (let attempt = 0; attempt < 180; attempt++) {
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
      if (process.env.CCB_F03_DIAGNOSTICS==='1' && event.method==='Runtime.consoleAPICalled' && ['warn','error'].includes(event.params.type)) {
        const message=event.params.args.map(a=>a.value??'').join(' ')
        if(/same key|unique "key"|hydrat/i.test(message)){
          const frames=event.params.stackTrace?.callFrames??[]
          console.log('React identity warning',message.includes('same key')?'duplicate':message.includes('hydrat')?'hydration':'missing', frames.filter(f=>/^[A-Z][A-Za-z]+$/.test(f.functionName)).slice(0,6).map(f=>f.functionName),message.match(/(?:[\w-]+\.tsx|at [A-Z][a-zA-Z]+)/g)?.slice(0,5))
        }
      }
      if (event.method === 'Runtime.consoleAPICalled' && event.params.type === 'error') errors.push(event.params.args.map(arg => arg.value ?? arg.description).join(' '))
      if (event.method === 'Network.requestWillBeSent' && /^https?:/.test(event.params.request.url) && !event.params.request.url.startsWith(base + '/')) outgoing.push(new URL(event.params.request.url).origin)
    })
    socket.addEventListener('close', () => { for (const entry of pending.values()) entry.reject(new Error('Chrome debugger disconnected: ' + diagnostics)) })
    const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
      const requestId = ++id
      const timer = setTimeout(() => { pending.delete(requestId); reject(new Error('Chrome did not respond to ' + method)) }, commandTimeoutMs)
      pending.set(requestId, { resolve: result => { clearTimeout(timer); resolve(result) }, reject: error => { clearTimeout(timer); reject(error) } })
      socket.send(JSON.stringify({ id: requestId, method, params, ...(sessionId ? { sessionId } : {}) }))
    })
    const js = async expression => {
      const reply = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
      if (reply.exceptionDetails) throw new Error(reply.exceptionDetails.exception?.description ?? reply.exceptionDetails.text)
      return reply.result.value
    }
    const wait = expression => until(() => js(expression), expression)
    const check = async expression => { assert.ok(await wait(expression), expression); checks++ }
    const findButton = (selector, label) => `[...document.querySelectorAll(${JSON.stringify(selector)})].find(x=>x.getClientRects().length&&x.innerText.trim().includes(${JSON.stringify(label)}))`
    const click = async (selector, label) => { assert.ok(await js(`(()=>{const x=${findButton(selector, label)};if(!x)return false;x.click();return true})()`), `button: ${label}`); checks++ }
    const width = value => send('Emulation.setDeviceMetricsOverride', { width: value, height: value < 768 ? 844 : 1050, deviceScaleFactor: 1, mobile: value < 768 })
    const noOverflow = async () => {
      const [scrollWidth, clientWidth] = await js('[document.documentElement.scrollWidth,document.documentElement.clientWidth]')
      assert.ok(scrollWidth <= clientWidth, `Horizontal overflow: ${scrollWidth}px > ${clientWidth}px`)
      checks++
    }
    const capture = async filename => {
      const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
      await writeFile(join(evidenceDir, filename), Buffer.from(data, 'base64'))
    }
    const brandButton = brand => `(()=>[...document.querySelectorAll('.account-popover button')].find(x=>x.innerText.includes(${JSON.stringify(brand)})))()`
    await scenario({ base, js, send, wait, check, click, noOverflow, capture, width, brandButton })
    assert.deepEqual([...new Set(outgoing)], [], 'Unexpected external HTTP requests')
    assert.deepEqual(errors, [], 'Chromium reported JavaScript errors')
    console.log(moduleName + ' Chromium checks passed: ' + (checks + 2))
  } finally {
    socket?.close()
    chrome.kill()
  }

}

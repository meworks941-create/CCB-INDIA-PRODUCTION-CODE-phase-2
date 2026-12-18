import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { performance } from 'node:perf_hooks'
import { setTimeout as delay } from 'node:timers/promises'

const base = process.env.CCB_EXPERIMENT_URL ?? 'http://127.0.0.1:3189'
const output = new URL('../docs/ccb-engineering/C09-content-experiment-lab/screenshots/', import.meta.url)
const profile = await mkdtemp(join(tmpdir(), 'ccb-experiment-browser-'))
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

  const lab = "document.getElementById('content-experiment-lab').closest('section')"
  const within = (expression) => js(`(() => { const lab = ${lab}; return ${expression} })()`)
  const click = label => within(`[...lab.querySelectorAll('button')].find(button => button.innerText.trim() === ${JSON.stringify(label)}).click()`)
  const fill = (name, value) => within(`(() => { const el = lab.querySelector('[name="${name}"]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,${JSON.stringify(value)});
    el.dispatchEvent(new Event('input',{bubbles:true})); })()`)
  const assertText = async value => {
    await wait(`${lab}.innerText.includes(${JSON.stringify(value)})`)
    await check(`${lab}.innerText.includes(${JSON.stringify(value)})`)
  }
  const openLab = async () => {
    await wait("[...document.querySelectorAll('.nav-group-toggle')].some(x => x.textContent.trim() === 'Business')")
    await js("[...document.querySelectorAll('.nav-group-toggle')].find(x => x.textContent.trim() === 'Business').click()")
    await wait("!!document.querySelector('button[aria-label=\"Reports\"]')")
    await js("document.querySelector('button[aria-label=\"Reports\"]').click()")
    await wait("[...document.querySelectorAll('button')].some(x => x.textContent.includes('Growth & experiments'))")
    await js("[...document.querySelectorAll('button')].find(x => x.textContent.includes('Growth & experiments')).click()")
    await wait("!!document.getElementById('experiment-data')")
  }
  const capture = async name => {
    await js("document.fonts.ready.then(() => { const section = document.getElementById('content-experiment-lab').closest('section'); scrollTo(0, scrollY + section.getBoundingClientRect().top - 75) })")
    await js('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
    const { data } = await send('Page.captureScreenshot', {format:'png'})
    await writeFile(new URL(name + '.png', output), Buffer.from(data, 'base64'))
  }
  const assignNext = async (wanted, group) => {
    await within(`(() => { const selects = lab.querySelector('form[aria-label]') ? [] : lab.querySelectorAll('article form select');
      const post = selects[0], variant = selects[1];
      const option = [...post.options].find(x => x.textContent.endsWith(${JSON.stringify(' · ' + wanted)}));
      if (!option) throw Error('No matching example post');
      for (const [el, value] of [[post, option.value], [variant, ${JSON.stringify(group)}]]) {
        el.value = value; el.dispatchEvent(new Event('change', { bubbles:true }));
      } })()`)
    await click('Add post')
  }
  await mkdir(output, { recursive:true })
  await Promise.all([send('Page.enable'), send('Runtime.enable'), send('Network.enable')])
  await width(1440)
  await send('Page.navigate', {url:base+'/'})
  await openLab()
  await assertText('Start a content comparison')
  await check(`getComputedStyle([... ${lab}.querySelectorAll('button')].find(x => x.innerText === 'New experiment')).color === 'rgb(255, 255, 255)'`)
  await click('New experiment')
  await check("document.activeElement.name === 'name'")
  await fill('name','Account tracking check')
  await click('Create experiment')
  await assertText('More comparable results needed')
  await check(`${lab}.innerText.includes('no verified measurement dates')`)
  await within(`(() => { const post = lab.querySelector('article form select'); post.selectedIndex = 1;
    post.dispatchEvent(new Event('change', { bubbles:true })); })()`)
  await click('Add post')
  await assertText('Assigned posts (1)')
  await select('experiment-data','posts')
  await assertText('Fictional account')
  await check(`!${lab}.innerText.includes('Account tracking check')`)
  await click('New experiment')
  await fill('name','Reels and carousels')
  await fill('start','2026-10-07')
  await click('Create experiment')
  await assertText('Reels and carousels')
  for (const [format, group] of [['Reels','A'],['Carousels','B']]) {
    for (let i=0;i<3;i++) await assignNext(format, group)
  }
  await assertText('Early result')
  await check(`${lab}.innerText.includes('1,930') && ${lab}.innerText.includes('2,177') && ${lab}.innerText.includes('12.8%')`)
  await check(`[...${lab}.querySelectorAll('dl small')].filter(x=>x.innerText === '3 eligible posts').length === 2`)
  await click('Edit experiment')
  await fill('name','Format comparison')
  await click('Save changes')
  await assertText('Format comparison')
  await assertText('Early result')
  await send('Page.reload')
  await openLab()
  await assertText('Account tracking check')
  await assertText('Assigned posts (1)')
  await check(`!${lab}.innerText.includes('Format comparison')`)
  await select('experiment-data','posts')
  await assertText('Format comparison')
  await assertText('Early result')
  await capture('desktop')
  await width(375)
  await wait('innerWidth === 375')
  await check('document.documentElement.scrollWidth <= innerWidth')
  await send('Emulation.setDeviceMetricsOverride', { width:375, height:1080, deviceScaleFactor:1, mobile:false })
  await capture('mobile')
  await click('Mark complete')
  await assertText('Completed')
  await click('Archive')
  await within("[...lab.querySelectorAll('summary')].find(x=>x.innerText==='Archived experiments').click()")
  await assertText('Archived')
  assert.deepEqual(errors, [])
  assert.deepEqual(outgoing, [])
  checks += 2
  console.log(JSON.stringify({checks, errors, warnings, outgoing}))
} finally { socket?.close(); chrome.kill() }

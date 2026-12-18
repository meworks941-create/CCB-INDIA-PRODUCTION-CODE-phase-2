import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { verifyBrandBrowser } from './brand-browser-harness.mjs'
import { accounts, agentName, agentUser, peerUser } from '../lib/trust-access/fixtures.ts'
import { agentEmail, agentPassword } from '../lib/trust-access/agent.ts'

const run = process.env.CCB_ACCOUNT_BUILD ?? 'development'
assert.ok(['development', 'optimized'].includes(run))
const J = JSON.stringify
await verifyBrandBrowser('account-entry/' + run, async ({ base, send, js, wait, check, width, noOverflow, capture }) => {
  await send('Runtime.enable')
  await send('Network.enable')
  await send('Page.enable')
  const q = selector => 'document.querySelector(' + J(selector) + ')'
  const has = (selector, text) => q(selector) + '?.innerText.includes(' + J(text) + ')'
  const button = text => '[...document.querySelectorAll("button")].find(el=>el.getClientRects().length && !el.disabled && el.textContent.trim()===' + J(text) + ')'
  const tap = async expr => {
    await wait('document.readyState==="complete" && !!(' + expr + ')')
    await delay(150)
    await js('(' + expr + ').click()')
  }
  const fill = async (selector, value) => {
    await wait('document.readyState==="complete" && !!' + q(selector))
    await delay(350)
    await js(`(()=>{const el=${q(selector)};Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set.call(el,${J(value)});el.dispatchEvent(new Event('input',{bubbles:true}))})()`)
  }
  const go = path => send('Page.navigate', { url: base + path })
  const row = title => '[...document.querySelectorAll(".account-entry-row")].find(el=>el.getClientRects().length && el.querySelector("strong")?.textContent===' + J(title) + ')'
  const signedIn = (side, label, user) => [
    q('.app-shell') + '?.dataset.workspace===' + J(side),
    q('.profile-handle') + '?.textContent===' + J(label),
    'sessionStorage.getItem("ccb:trust-access:session")===' + J(user),
  ].join(' && ')
  const menu = () => tap(q('.account-menu > summary'))
  const screen = async (size, name, identity) => {
    await check(identity)
    try { await noOverflow() } catch (error) {
      const layout = await js(`[...document.querySelectorAll('body,body *')].filter(el=>el.clientWidth>0&&el.scrollWidth>el.clientWidth+5&&getComputedStyle(el).overflowX==='visible').slice(0,20).map(el=>[el.tagName,el.getAttribute('class'),el.clientWidth,el.scrollWidth])`)
      throw new Error(name + ' ' + size + ' ' + J(layout), { cause: error })
    }
    await capture(size + '-' + name + '.png')
  }
  const authCheck = '!document.body?.innerText.includes("Continue with Google") && !!' + q('.account-auth-card form')
  const visibleRows = `[...document.querySelectorAll('.account-popover .account-entry-row')].every(el=>{
    const style=getComputedStyle(el);return style.display==='grid' && el.offsetHeight>=45 && !!el.querySelector('strong')?.textContent && !!el.querySelector('small')?.textContent
  })`
  const page = (side, name) => js(`history.pushState(null,'',${J('/?workspace=' + side + '&page=' + encodeURIComponent(name))});dispatchEvent(new PopStateEvent('popstate'));window.scrollTo(0,0)`)
  const creator = signedIn('creator', '@askwealthcrafter', accounts[0].id)
  const peer = signedIn('creator', 'Ananya Rao', peerUser)
  const brand = signedIn('brand', 'FinEdge India', accounts[1].id)
  const agent = signedIn('agent', agentName, agentUser)

  for (const pixels of [1440, 375]) {
    await width(pixels)
    await go('/')
    await wait('!!' + q('.account-menu'))
    await js('localStorage.clear();sessionStorage.clear()')
    await go('/')
    await wait(creator)
    await menu()
    await check(visibleRows + ' && document.querySelectorAll(".account-popover .account-entry-row").length>=10')
    await screen(pixels, 'dropdown', creator + ' && ' + has('.account-entry-current', 'Wealthcrafter'))
    await tap(row('Wealthcrafter'))
    await check(creator)
    await go('/professional-network')
    await screen(pixels, 'creator-network', creator + ' && ' + has('.e02-workspace', 'Professional connections'))
    await menu()
    await tap(row('Ananya Rao'))
    await screen(pixels, 'creator-peer', peer + ' && ' + has('.e02-workspace', 'Professional connections'))
    await check(`(()=>{const active=document.querySelector('.e02-workspace button[aria-pressed=true]');return active.textContent==='Discover' && getComputedStyle(active).color!==getComputedStyle(active).backgroundColor})()`)
    await page('creator', 'Growth Analytics')
    await check(peer + ' && !!' + q('.e02-workspace') + ' && !' + q('.global-search-trigger'))
    if (pixels === 375) {
      await tap(q('[aria-label="Open navigation"]'))
      await screen(pixels, 'creator-peer-navigation', peer + ' && !!' + q('.sidebar.mobile-open'))
      await tap(q('.mobile-shade'))
    }
    await menu()
    await tap(row('Brand access'))
    await fill('input[type=email]', accounts[1].email)
    await tap(button('Check eligibility'))
    await screen(pixels, 'brand-auth', 'location.pathname==="/brand-access" && ' + authCheck + ' && !!' + q('input[type=password]'))
    await fill('input[type=password]', 'BrandDemo123!')
    await tap(button('Sign in to continue'))
    await tap(button('Enter Brand workspace'))
    await tap('[...document.querySelectorAll("a")].find(el=>el.textContent==="Open Brand dashboard")')
    await screen(pixels, 'brand-overview', brand + ' && !!' + q('.b01-metric-grid'))
    await page('brand', 'Campaign Analytics')
    await screen(pixels, 'brand-analytics', brand + ' && !!' + q('.toolkit-tabs'))
    await menu()
    await tap(row('Agent access'))
    await screen(pixels, 'agent-auth', 'location.pathname==="/agent-access" && ' + authCheck + ' && ' + has('h1','Agent sign-in'))
    await tap(button('Register fictional Agent'))
    await screen(pixels, 'agent-registration', 'location.pathname==="/agent-access" && ' + authCheck + ' && ' + has('h1','Register an Agent'))
    await fill('input[type=email]', agentEmail)
    await fill('input[type=password]', agentPassword)
    await tap(button('Register and enter workspace'))
    await screen(pixels, 'agent-overview', agent + ' && !!' + q('.b01-metric-grid'))
    await page('agent', 'Campaign Analytics')
    await screen(pixels, 'agent-analytics', agent + ' && !!' + q('.toolkit-tabs'))
    await page('agent', 'Connections')
    await tap(button('Brands'))
    await screen(pixels, 'agent-brand-network', agent + ' && ' + has('.e02-row', 'FinEdge India'))
    await menu()
    await tap(row('Agent access'))
    await fill('input[type=email]', agentEmail)
    await fill('input[type=password]', agentPassword)
    await tap(button('Sign in'))
    try { await check(agent) } catch (error) {
      const result = await js('({path:location.pathname, message:document.querySelector("[role=alert]")?.textContent, agent:document.querySelector(".app-shell")?.dataset.workspace})')
      throw new Error('Existing Agent sign-in ' + J(result), { cause: error })
    }
    await menu()
    await tap(row('FinEdge India'))
    await check(brand)
    await menu()
    await tap(row(agentName))
    await screen(pixels, 'agent-dropdown', agent + ' && ' + has('.b01-metric-grid','Active campaigns'))
    await menu()
    await tap(row('Log out'))
    await screen(pixels, 'creator-auth', 'location.pathname==="/" && ' + authCheck + ' && !sessionStorage.getItem("ccb:trust-access:session")')
    await fill('input[type=email]', accounts[0].email)
    await fill('input[type=password]', 'CreatorDemo123!')
    await tap(button('Sign in'))
    await check(creator)
  }
}, { commandTimeoutMs: 45_000 })

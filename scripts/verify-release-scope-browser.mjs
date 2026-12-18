import { verifyBrandBrowser } from './brand-browser-harness.mjs'

await verifyBrandBrowser('release-scope', async ({ base, send, js, wait, check, click, width, noOverflow, brandButton }) => {
  await send('Runtime.enable')
  await send('Network.enable')
  await send('Page.enable')

  const go = path => {
    console.log('Checking', path)
    return send('Page.navigate', { url: base + path })
  }
  const page = (role, name) => go('/?workspace=' + role + '&page=' + encodeURIComponent(name))
  const heading = label => '[...document.querySelectorAll("main h1")].some(h=>h.textContent.trim().includes(' + JSON.stringify(label) + '))'
  const withoutControls = (pattern, selector = 'button,a,[role=tab]') =>
    '![...document.querySelectorAll(' + JSON.stringify(selector) + ')].some(el=>el.getClientRects().length && ' + pattern + '.test((el.getAttribute("aria-label") || "") + " " + el.innerText.trim()))'
  const noPublishing = withoutControls('/review and publish|publish now|confirm demo publication|published content|simulate publication|^\\s*schedule$/i')
  const noAds = withoutControls('/meta ads|partnership ads|amplif/i')
  const emailForm = '!!document.querySelector("input[type=email]") && !!document.querySelector("input[type=password]")'
  const fill = async (selector, value) => {
    await wait('!!document.querySelector(' + JSON.stringify(selector) + ')')
    await js(`(() => {
    const input = document.querySelector(${JSON.stringify(selector)});
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value').set.call(input, ${JSON.stringify(value)});
    input.dispatchEvent(new Event('input', {bubbles:true}));
    })()`)
  }

  await width(1440)
  await page('creator', 'Content Studio')
  await check(heading('Content Studio'))
  await check(noPublishing)
  await fill('section[aria-labelledby="studio-compose"] input.form-control', 'Release scope draft')
  await click('section[aria-labelledby="studio-compose"] button', 'Save draft')
  await check('document.body.innerText.includes("Draft saved in this browser.")')
  await page('creator', 'Drafts')
  await check('!!document.querySelector("#studio-drafts") && document.body.innerText.includes("Release scope draft")')
  await page('creator', 'Published Content')
  await check(heading('Overview') + ' && !document.querySelector("#studio-history")')

  await page('creator', 'Content Calendar')
  await check(heading('Content calendar'))
  await click('.calendar-lower-grid button', 'Add content')
  await check('document.querySelector("[role=dialog]")?.innerText.includes("Planned date")')
  await check(noPublishing)
  await fill('#post-title', 'Release scope calendar plan')
  await click('[role=dialog] button', 'Save draft')
  await check('document.querySelector(".calendar-lower-grid")?.innerText.includes("Release scope calendar plan")')
  await page('creator', 'Posting Intelligence')
  await check(`!!document.querySelector('[aria-label="Publishing intelligence"]')`)
  await page('creator', 'Partnership ads & actions')
  await check(heading('Overview') + ' && ' + noAds)

  await wait('!!document.querySelector(".account-menu")')
  await js('document.querySelector(".account-menu").open=true')
  await js(brandButton('FinEdge India') + '.click()')
  await check('JSON.parse(localStorage.getItem("ccb-india-demo-v1"))?.role === "brand"')
  await page('brand', 'Campaign Analytics')
  await check(heading('Campaign Health Monitor') + ' && ' + noAds)
  for (const deferred of ['Meta ads', 'Partnership ads', 'Published Content']) {
    await page('brand', deferred)
    await check('new URLSearchParams(location.search).get("page")===' + JSON.stringify(deferred) + ' && ' + noAds + ' && ' + noPublishing)
    await check('!document.querySelector("#studio-history") && !document.querySelector("[role=tab][aria-selected=true]")')
  }
  await page('brand', 'Content Calendar')
  await check(heading('Content calendar'))
  await click('.calendar-lower-grid button', 'Add content')
  await check(noPublishing)
  await click('[role=dialog] button[aria-label="Close dialog"]', '')
  await noOverflow()

  await width(375)
  await page('brand', 'Content Calendar')
  await check(heading('Content calendar') + ' && ' + noPublishing + ' && ' + noAds)
  await noOverflow()
  await js('document.querySelector(".logout-option").click()')
  await check('!!document.querySelector(".demo-login-form") && ' + emailForm + ' && ' + withoutControls('/continue with google/i'))
  await go('/brand-access')
  await fill('input[type=email]', 'scope-check@example.com')
  await click('button', 'Check eligibility')
  await check(emailForm + ' && ' + withoutControls('/continue with google/i'))
  await go('/agent-access')
  await check(emailForm + ' && ' + withoutControls('/continue with google/i'))
  await click('button', 'Register fictional Agent')
  await check(emailForm + ' && ' + withoutControls('/continue with google/i'))
  await check(`Promise.all(['/instagram/publish','/api/instagram/publish','/auth/google'].map(path=>fetch(path).then(r=>r.status))).then(statuses=>statuses.every(status=>status===404))`)
}, { commandTimeoutMs: 45_000 })

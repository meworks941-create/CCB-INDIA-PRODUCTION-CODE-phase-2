import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { verifyBrandBrowser } from './brand-browser-harness.mjs'
import { initialPortfolio } from '../lib/portfolio-data.ts'
import { initialPortfolioSettings, publishPortfolio, unpublishPortfolio } from '../lib/portfolio-projection.ts'
import { executionFixture, url } from '../tests/fixtures/execution.mjs'

const store = 'ccb-india-demo-v1'
const releaseKey = 'ccb-india-demo-v1:portfolio:v2'
const title = 'Controlled B11 browser lifecycle'
const owner = { id: 'creator-owner', handle: initialPortfolio.handle }
const ownerPolicy = { ...initialPortfolioSettings(owner.id), selectedSections: ['expertise', 'services', 'analytics'], selectedMetrics: ['followers'] }
const publication = publishPortfolio({ ...initialPortfolio, name: 'Controlled B11 Creator', skills: ['Finance education'], services: ['Reel'] }, ownerPolicy, owner, [])
assert.ok(publication.ok)
const day = (offset) => new Date(Date.now() + offset * 86_400_000 + 19_800_000).toISOString().slice(0, 10)

await verifyBrandBrowser('B11-campaign-execution', async ({ base, send, js, wait, check, click, width, noOverflow, capture, brandButton }) => {
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable')
  await width(1440); await send('Page.navigate', { url: base })
  const q = selector => `document.querySelector(${JSON.stringify(selector)})`
  const qa = selector => `[...document.querySelectorAll(${JSON.stringify(selector)})]`
  const workspace = async (label, role) => {
    await wait(`!!${q('.account-menu summary')}`)
    await js(`${q('.account-menu')}.open=true`)
    await wait(`!!${brandButton(label)}`); await js(`${brandButton(label)}.click()`)
    await wait(`!!${q(`.sidebar[aria-label="${role} workspace navigation"]`)}`)
    const group = role === 'creator' ? 'Business' : 'Manage'
    await js(`${qa('.nav-group-toggle')}.find(button=>button.textContent.trim()===${JSON.stringify(group)}&&button.getAttribute("aria-expanded")==="false")?.click()`)
  }
  const nav = label => click('.sidebar .nav-item', label)
  const fill = async (selector, value) => {
    await wait(`!!${q(selector)}`)
    await js(`(()=>{const e=${q(selector)};Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e),"value").set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event(e instanceof HTMLSelectElement?"change":"input",{bubbles:true}));})()`)
  }
  const confirmClick = async (selector, label) => {
    await wait(`${qa(selector)}.some(button=>button.getClientRects().length&&!button.disabled&&button.innerText.includes(${JSON.stringify(label)}))`)
    const clicking = click(selector, label).then(() => null, error => error)
    let confirmed = false
    for (let attempt = 0; attempt < 20 && !confirmed; attempt++) {
      await delay(100)
      try {
        await send('Page.handleJavaScriptDialog', { accept: true })
        confirmed = true
      } catch (error) {
        if (!String(error).includes('No dialog is showing')) throw error
      }
    }
    const failure = await clicking
    if (failure) throw failure
    if (!confirmed) throw new Error(`Confirmation unavailable for ${label}: ${await js('document.querySelector(".toast")?.innerText')}`)
  }
  const find = (selector, value) => `${qa(selector)}.find(row=>row.innerText.includes(${JSON.stringify(value)}))`
  const currentState = `JSON.parse(localStorage.getItem(${JSON.stringify(store)}))`
  const root = '[data-testid="b11-execution"]'
  const unit = '[data-testid="b11-unit"]'
  const publish = value => js(`(()=>{const key=${JSON.stringify(releaseKey)};localStorage.setItem(key,${JSON.stringify(JSON.stringify(value))});window.dispatchEvent(new StorageEvent("storage",{key}));})()`)
  await wait(`!!localStorage.getItem(${JSON.stringify(store)})`)
  await publish(publication.value)
  await send('Page.navigate', { url: base })
  await workspace('FinEdge India', 'brand'); await nav('Campaigns')
  await click('header button[aria-label="Create campaign"]', 'Create Campaign')
  await fill('#campaign-title', title); await fill('#campaign-category', 'Finance'); await fill('#campaign-objective', 'Awareness')
  await fill('#campaign-city', 'Hyderabad'); await fill('#campaign-description', 'Controlled browser lifecycle for an educational Reel.')
  const next = () => click('.campaign-wizard-actions button', 'Continue')
  await next(); await fill('#campaign-country', 'India'); await next(); await next()
  await js(`${find('.campaign-choice-options label', 'Reel')}.querySelector("input").click()`)
  await fill('#campaign-slots', '2'); await fill('#campaign-due-reel', day(5)); await next()
  await fill('#campaign-budget', '100000'); await fill('#campaign-deadline', day(2)); await fill('#campaign-start', day(3)); await fill('#campaign-end', day(8)); await next()
  await click('.campaign-wizard-actions button', 'Review and publish')
  await wait(`${currentState}.campaigns.some(row=>row.title===${JSON.stringify(title)}&&row.status==="Open")`)
  const campaignId = await js(`${currentState}.campaigns.find(row=>row.title===${JSON.stringify(title)}).id`)
  const app = `${currentState}.applications.find(row=>row.campaignId===${JSON.stringify(campaignId)})`
  const deal = `${currentState}.professional.deals.find(row=>row.campaignId===${JSON.stringify(campaignId)})`
  await workspace('Wealthcrafter', 'creator'); await nav('Brand Opportunities')
  const listing = find('.opportunity-discovery-card', title)
  await wait(`!!(${listing})`)
  await js(`(${listing}).querySelector("button.primary").click()`)
  await click('.opportunity-detail-drawer button', 'Review & apply')
  await fill('#opportunity-proposed-fee', '20000')
  await js(`${q('.opportunity-acknowledgement input')}?.click()`)
  await click('.opportunity-detail-drawer button', 'Submit application')
  await wait(`(${app})?.status==="Under review"`)
  await workspace('FinEdge India', 'brand'); await nav('Applications')
  await fill('.b09-review select', campaignId)
  await wait(`!!${q('.b09-applicant details')}`); await js(`${q('.b09-applicant details')}.open=true`)
  await check(`${q('.b09-applicant details')}.open&&${q('.b09-applicant')}.innerText.includes("View profile and evaluation")`)
  await click('.b09-applicant button', 'View profile and evaluation')
  await check(`${q('.b05-heading h2')}?.innerText.includes("Controlled B11 Creator")`)
  await nav('Applications'); await fill('.b09-review select', campaignId)
  await wait(`!!${q('.b09-applicant details')}`); await js(`${q('.b09-applicant details')}.open=true`)
  await click('.b09-applicant button', 'Shortlist applicant')
  await click('.b09-confirmation button', 'Confirm decision')
  await wait(`(${app})?.status==="Shortlisted"`)
  await click('.b09-applicant button', 'Select applicant')
  if (!await js(`!!${q('.b09-confirmation[open]')}`)) throw new Error(await js(`${q('.b09-review [role="status"]')}.innerText`))
  await click('.b09-confirmation button', 'Confirm decision')
  await wait(`(${app})?.status==="Accepted"&&!!(${deal})`)
  await check(`!(${deal}).workflow.negotiation.agreement`)
  await nav('Collaborations')
  const relationship = find('[class*="relationship"]', title)
  await wait(`!!(${relationship})`); await js(`(${relationship}).click()`)
  await fill('[name="unitAmount-0"]', '20000'); await fill('[name="requirements-0"]', 'Educational Reel about budgeting')
  await fill('[name="revisionAllowance"]', '2'); await fill('[name="contentInstructions"]', 'Follow the agreed controlled brief')
  await fill('[name="expiresAt"]', day(2) + 'T18:00')
  await js(`${q('[name="publication-0"]')}.click()`)
  await click('[class*="offerForm"] button', 'Send version 1')
  await wait(`(${deal}).workflow.negotiation.offers.length===1`)
  await confirmClick('[class*="offerCard"] button', 'Explicitly accept revision 1')
  await workspace('Wealthcrafter', 'creator'); await nav('Collaborations')
  await wait(`!!(${relationship})`); await js(`(${relationship}).click()`)
  await js(`${qa('[class*="offerCard"] input[type="checkbox"]')}.forEach(input=>{if(!input.checked)input.click()})`)
  await confirmClick('[class*="offerCard"] button', 'Explicitly accept revision 1')
  await wait(`!!(${deal}).workflow.negotiation.agreement`)
  const selectRecord = async name => {
    await wait(`!!${q(root + ' select')}`)
    const value = await js(`${qa(root + ' select:first-of-type option')}.find(option=>option.textContent.includes(${JSON.stringify(name)}))?.value`)
    assert.ok(value, `Could not select ${name}: ${await js(`${q(root + ' select')}.innerText`)}`)
    await fill(root + ' select', value)
    await wait(`${q(root + ' h3')}?.innerText===${JSON.stringify(name)}`)
  }
  await selectRecord(title)
  await check(`${q(root)}.innerText.includes("Performance unavailable") || ${q(root)}.innerText.includes("performance unavailable")`)
  await click(root + ' button', 'Start execution')
  await check(`${q(root)}.innerText.includes("Execution in progress")&&${q(unit + ' input')}.labels.length===1`)
  await check(`${qa(root + ' button')}.find(button=>button.innerText==="Complete collaboration").disabled`)
  await check(`!/(1,00,000|100,000|100000)/.test(${q(root)}.innerText)`)
  const submitVersion = async (version) => {
    await fill(unit + ' [name="reference"]', url('browser-draft-' + version))
    await fill(unit + ' [name="description"]', 'Controlled caption v' + version)
    await click(unit + ' button', version === 1 ? 'Submit for delivery' : 'Submit revised version')
    await check(`${q(unit)}.innerText.includes(${JSON.stringify('Current submission v' + version)})`)
  }
  await submitVersion(1)
  await workspace('FinEdge India', 'brand'); await nav('Overview')
  await check(`${qa('.b01-action')}.some(button=>button.innerText.includes("Review 1 creator submission")&&button.innerText.includes(${JSON.stringify(title)}))`)
  const brandReview = async () => { await workspace('FinEdge India', 'brand'); await nav('Content Approvals'); await selectRecord(title) }
  const creatorWork = async () => { await workspace('Wealthcrafter', 'creator'); await nav('Collaborations'); await selectRecord(title) }
  for (let version = 1; version <= 2; version++) {
    await brandReview()
    await fill(unit + ' [name="feedback"]', 'Controlled revision round ' + version)
    await confirmClick(unit + ' button', 'Request revision')
    await check(`${q(unit)}.innerText.includes("Awaiting Creator revision")`)
    await creatorWork()
    await check(`${q(unit)}.innerText.includes(${JSON.stringify('Controlled revision round ' + version)})`)
    await submitVersion(version + 1)
  }
  await brandReview()
  await check(`${q(unit + ' button[value="changes-requested"]')}.disabled&&!${q(unit + ' button[value="approved"]')}.disabled`)
  await js(`${q(unit + ' summary')}.click()`)
  await check(`${q(unit)}.innerText.includes("v1 Submitted")&&${q(unit)}.innerText.includes("v3 Resubmitted")`)
  await check(`${qa(unit + ' button[value="approved"]')}.length===1&&${q(unit + ' button[value="approved"]')}.innerText==="Approve v3"`)
  await js(`${q(unit + ' textarea')}.focus()`)
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 })
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 })
  await check(`document.activeElement.matches('button[value="approved"]:focus-visible')`)
  await noOverflow(); await capture('execution-desktop.png')
  await confirmClick(unit + ' button', 'Approve v3')
  await check(`${q(unit)}.innerText.includes("Awaiting publication reference")`)
  await creatorWork(); await fill(unit + ' [name="publication"]', url('browser-publication'))
  await confirmClick(unit + ' button', 'Record creator-reported publication')
  await check(`${q(root)}.innerText.includes("Ready for Creator completion")`)
  await confirmClick(root + ' button', 'Complete collaboration')
  await check(`${q(root)}.innerText.includes("Collaboration completed")&&(${app}).status==="Completed"&&(${deal}).paid===0`)
  await publish(unpublishPortfolio(publication.value, owner.id))
  await check(`${q(root)}.innerText.includes("Collaboration completed")&&!${q(root)}.innerText.includes("followers")`)
  await send('Page.navigate', { url: base })
  await brandReview(); await check(`${q(root)}.innerText.includes("Collaboration completed")&&${q(unit)}.innerText.includes("Current submission v3")`)
  await nav('Campaigns')
  const campaignButton = (name, label) => `[...(${find('.campaign-card', name)}).querySelectorAll('button')].find(button=>button.innerText===${JSON.stringify(label)})`
  await js(`${campaignButton(title, 'Close applications')}.click()`)
  await wait(`!!${campaignButton(title, 'Mark completed')}`)
  await js(`${campaignButton(title, 'Mark completed')}.click()`)
  await check(`${q('.toast')}?.innerText.includes("after its end date")`)
  await workspace('UrbanLeaf Studio', 'brand'); await nav('Content Approvals')
  await check(`${q(root)}.innerText.includes("No agreed collaborations")`)
  const overdue = executionFixture({ id: 'browser-overdue', single: true })
  await js(`(()=>{const s=${currentState};s.campaigns.push(${JSON.stringify({ ...overdue.campaign, status: 'Active' })});s.applications.push(${JSON.stringify(overdue.application)});s.professional.deals.push(${JSON.stringify(overdue.record)});localStorage.setItem(${JSON.stringify(store)},JSON.stringify(s));})()`)
  await send('Page.navigate', { url: base })
  await workspace('FinEdge India', 'brand'); await nav('Campaigns')
  await js(`${campaignButton(overdue.campaign.title, 'Mark completed')}.click()`)
  await check(`${q('.toast')}?.innerText.includes("Complete the agreed collaborations")`)
  await creatorWork()
  await selectRecord(overdue.campaign.title); await click(root + ' button', 'Start execution')
  await check(`${q(unit)}.innerText.includes("Overdue")`)
  await width(375); await js(`${q(root)}.scrollIntoView({block:"start"})`); await noOverflow()
  await wait(`!${q('.toast')}`)
  await capture('execution-mobile.png')
  await fill(unit + ' [name="reference"]', url('mobile-overdue-reference'))
  await fill(unit + ' [name="description"]', 'Controlled mobile submission')
  await click(unit + ' button', 'Submit for delivery')
  await check(`${q(unit)}.innerText.includes("Current submission v1")`)
  await width(1440)
  await workspace('FinEdge India', 'brand'); await nav('Content Approvals'); await selectRecord(overdue.campaign.title)
  await confirmClick(unit + ' button', 'Approve v1')
  await workspace('Wealthcrafter', 'creator'); await nav('Collaborations'); await selectRecord(overdue.campaign.title)
  await confirmClick(root + ' button', 'Complete collaboration')
  await check(`${q(root)}.innerText.includes("Collaboration completed")`)
  await workspace('FinEdge India', 'brand'); await nav('Campaigns')
  await js(`${campaignButton(overdue.campaign.title, 'Mark completed')}.click()`)
  await check(`${currentState}.campaigns.find(row=>row.id===${JSON.stringify(overdue.campaign.id)}).status==="Completed"`)
})

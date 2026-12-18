import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { verifyBrandBrowser } from './brand-browser-harness.mjs'
import { initialPortfolio } from '../lib/portfolio-data.ts'
import { initialPortfolioSettings, publishPortfolio, unpublishPortfolio } from '../lib/portfolio-projection.ts'
import { emptyWorkflow } from '../lib/collaborations/workflow.ts'

const storage = 'ccb-india-demo-v1'
const releaseKey = 'ccb-india-demo-v1:portfolio:v2'
const brand = 'FinEdge India'
const creatorId = 'creator-owner'
const now = new Date().toISOString()
const makeCampaign = ({ id, title, budget, creators = 4 }) => ({
  id, title, brand, category: 'Finance', city: 'Hyderabad', description: 'Controlled B10 browser fixture.', objective: 'Awareness',
  budget, totalBudget: { currency: 'INR', minorUnits: budget * 100 }, maximumPerCreator: { currency: 'INR', minorUnits: 5_000_000 },
  perDeliverableRate: { currency: 'INR', minorUnits: 2_000_000 }, creators, status: 'Open', deadline: '2027-01-30',
  startDate: '2026-12-10', endDate: '2027-01-30', timezone: 'Asia/Kolkata', revision: 1, requirementsRevision: 1,
  requiredLanguages: ['Telugu'], requiredFormats: ['Reel', 'Story'], deliverableCount: 5,
  deliverableRequirements: [
    { id: 'b10-reels', format: 'reel', quantityPerCreator: 2, dueDate: '2027-01-20', description: 'Two educational Reels' },
    { id: 'b10-stories', format: 'story', quantityPerCreator: 3, dueDate: '2027-01-22', description: 'Three supporting Stories' },
  ],
})
const invitation = (id, campaign) => ({
  id, campaignId: campaign.id, campaign: campaign.title, brand, creatorId, creator: 'Anil Kumar Reddy', rate: 0, status: 'Invited',
  invitation: { version: 1, state: 'pending', eligibility: 'eligible', invitedAt: now, expiresAt: '2027-01-10T09:00:00.000Z', campaignRevision: 1, requirementsRevision: 1 },
  stageHistory: [{ status: 'Invited', at: now, note: 'Controlled B10 browser fixture.' }],
})
const acceptedApplication = (id, campaign) => ({
  id, campaignId: campaign.id, campaign: campaign.title, brand, creatorId, creator: 'Anil Kumar Reddy', rate: 0, status: 'Accepted',
  stageHistory: [{ status: 'Accepted', at: now, note: 'B09 selection fixture; no terms accepted.' }],
})
function b09Record(application, campaign) {
  return {
    id: `deal-${application.id}`, applicationId: application.id, campaignId: campaign.id, title: campaign.title, description: campaign.description, brand,
    contact: 'Campaign contact', contactEmail: '', category: campaign.category, deliverables: 'Proposed scope: 5 deliverables · confirmation pending',
    format: 'Reel + Story', source: 'CCB India', status: 'Negotiating', proposed: 0, negotiated: 0, agreed: 0, paid: 0, expenses: 0, hours: 0,
    paymentTerms: 'To be agreed', startDate: '', endDate: '', draftDue: '', publishDue: '', reportingDue: '', usageRights: 'To be agreed', exclusivity: 'None', revisionLimit: 1,
    notes: 'B09 selection is not commercial acceptance.', creatorReported: false,
    workflow: emptyWorkflow({ ownerCreatorId: creatorId, sourceKind: 'internal', brandId: brand, opportunityId: campaign.id, provenance: 'accepted-application', at: now }),
  }
}

await verifyBrandBrowser('B10-invitations-negotiations-agreements', async ({ base, send, js, wait, check, click, noOverflow, capture, width, brandButton }) => {
  await send('Page.enable'); await send('Network.enable'); await send('Runtime.enable'); await width(1440)
  await send('Page.navigate', { url: base })
  await wait(`!!localStorage.getItem(${JSON.stringify(storage)})`)
  const inviteCampaign = makeCampaign({ id: 'b10-browser-invite', title: 'B10 browser invite and agreement', budget: 100_000 })
  const declineCampaign = makeCampaign({ id: 'b10-browser-decline', title: 'B10 browser decline invitation', budget: 75_000 })
  const budgetCampaign = makeCampaign({ id: 'b10-browser-budget', title: 'B10 B09 budget handoff', budget: 30_000 })
  const declineApp = invitation('b10-browser-decline-app', declineCampaign)
  const b09App = acceptedApplication('b10-browser-b09-app', budgetCampaign)
  const b09Deal = b09Record(b09App, budgetCampaign)
  const owner = { id: creatorId, handle: initialPortfolio.handle }
  const settings = { ...initialPortfolioSettings(owner.id), selectedSections: ['expertise', 'services'], selectedMetrics: [] }
  const published = publishPortfolio({ ...initialPortfolio, name: 'Anil Kumar Reddy', skills: ['Finance education'], services: ['Reel', 'Story'] }, settings, owner, [])
  if (!published.ok) throw new Error('Could not publish the controlled C14 creator profile.')
  await js(`(()=>{const key=${JSON.stringify(storage)},state=JSON.parse(localStorage.getItem(key));state.applications=[];state.professional.deals=[];state.campaigns.push(...${JSON.stringify([inviteCampaign, declineCampaign, budgetCampaign])});state.applications.push(${JSON.stringify(declineApp)},${JSON.stringify(b09App)});state.professional.deals.push(${JSON.stringify(b09Deal)});localStorage.setItem(key,JSON.stringify(state));localStorage.setItem(${JSON.stringify(releaseKey)},${JSON.stringify(JSON.stringify(published.value))})})()`)
  await send('Page.navigate', { url: base })

  const q = (selector) => `document.querySelector(${JSON.stringify(selector)})`
  const qa = (selector) => `document.querySelectorAll(${JSON.stringify(selector)})`
  const switchWorkspace = async (name, role) => {
    await wait('!!document.querySelector(".account-menu summary")')
    await js('document.querySelector(".account-menu").open=true')
    await wait(`${brandButton(name)}!==undefined`)
    await js(`${brandButton(name)}.click()`)
    await wait(`!!${q(`.sidebar[aria-label="${role} workspace navigation"]`)}`)
  }
  const navigate = (label) => click('.sidebar .nav-item', label)
  const openBusinessGroup = async () => {
    const group = `[...${qa('.nav-group-toggle')}].find(button=>button.textContent.trim()==="Business")`
    await wait(`!!(${group})`)
    if (!(await js(`${group}.getAttribute("aria-expanded")==="true"`))) await js(`${group}.click()`)
  }
  const fill = async (selector, value) => js(`(()=>{const el=${q(selector)};if(!el)return false;const proto=el instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,"value").set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}));return true})()`)
  const selectValue = async (selector, value) => js(`(()=>{const el=${q(selector)};if(!el)return false;el.value=${JSON.stringify(value)};el.dispatchEvent(new Event("change",{bubbles:true}));return true})()`)
  const relationship = (title) => `[...${qa('[class*="relationship"]')}].find(row=>row.innerText.includes(${JSON.stringify(title)}))`
  const openRelationship = async (title) => { await wait(`!!(${relationship(title)})`); await js(`(${relationship(title)}).click()`) }
  const confirmClick = async (selector, label) => {
    const pending = click(selector, label)
    await delay(160)
    await send('Page.handleJavaScriptDialog', { accept: true })
    await pending
  }
  const fillOffer = async (reelPrice, storyPrice) => {
    assert.equal(await fill('[class*="offerForm"] input[name="unitAmount-0"]', String(reelPrice)), true)
    assert.equal(await fill('[class*="offerForm"] input[name="unitAmount-1"]', String(storyPrice)), true)
    assert.equal(await fill('[class*="offerForm"] input[name="revisionAllowance"]', '2'), true)
    assert.equal(await fill('[class*="offerForm"] textarea[name="contentInstructions"]', 'Use the agreed financial education brief.'), true)
    assert.equal(await fill('[class*="offerForm"] input[name="expiresAt"]', '2026-12-11T18:00'), true)
  }
  const clickAll = async (selector) => js(`(()=>{const inputs=[...${qa(selector)}];for(const input of inputs)if(!input.checked)input.click();return inputs.length})()`)

  await switchWorkspace(brand, 'brand')
  await navigate('Discover Creators')
  await wait(`!!${q('.b02-search input[aria-label="Search creators"]')}`)
  assert.equal(await selectValue('.b02-search select[aria-label="Campaign for creator invitations"]', inviteCampaign.id), true)
  assert.equal(await fill('.b02-search input[aria-label="Search creators"]', 'Anil Kumar Reddy'), true)
  await click('.creator-card-actions-buttons button', 'View portfolio')
  await wait(`!!${q('.creator-profile-drawer .c14-invite-form')}`)
  await check(`${q('.c14-invite-form')}.innerText.includes("No profile rate or commercial offer is included")`)
  await click('.c14-invite-form button', 'Invite to selected campaign')
  await wait(`JSON.parse(localStorage.getItem(${JSON.stringify(storage)})).applications.some(item=>item.campaignId===${JSON.stringify(inviteCampaign.id)}&&item.creatorId===${JSON.stringify(creatorId)}&&item.status==="Invited")`)
  await check(`(()=>{const state=JSON.parse(localStorage.getItem(${JSON.stringify(storage)})),app=state.applications.find(item=>item.campaignId===${JSON.stringify(inviteCampaign.id)}&&item.creatorId===${JSON.stringify(creatorId)});return app.rate===0&&app.invitation.state==="pending"&&state.professional.deals.every(deal=>deal.applicationId!==app.id)})()`)
  await navigate('Collaborations')
  await openRelationship(inviteCampaign.title)
  await check(`${q('[class*="detail"]')}.innerText.includes("Invitation pending")`)

  await switchWorkspace('Wealthcrafter', 'creator')
  await openBusinessGroup()
  await navigate('Collaborations')
  await openRelationship(declineCampaign.title)
  await confirmClick('[class*="detail"] [class*="actions"] button', 'Decline invitation')
  await wait(`JSON.parse(localStorage.getItem(${JSON.stringify(storage)})).applications.find(item=>item.id===${JSON.stringify(declineApp.id)}).invitation.state==="declined"`)
  await openRelationship(inviteCampaign.title)
  await confirmClick('[class*="detail"] [class*="actions"] button', 'Accept invitation')
  await wait(`(()=>{const state=JSON.parse(localStorage.getItem(${JSON.stringify(storage)})),app=state.applications.find(item=>item.campaignId===${JSON.stringify(inviteCampaign.id)}&&item.creatorId===${JSON.stringify(creatorId)});return app?.status==="Accepted"&&app.invitation.state==="accepted"&&state.professional.deals.some(deal=>deal.applicationId===app.id&&deal.workflow?.negotiation?.offers.length===0)})()`)
  await openRelationship(budgetCampaign.title)
  await check(`(()=>{const state=JSON.parse(localStorage.getItem(${JSON.stringify(storage)})),app=state.applications.find(item=>item.id===${JSON.stringify(b09App.id)}),deal=state.professional.deals.find(item=>item.applicationId===app.id);return app.status==="Accepted"&&app.rate===0&&!!deal&&deal.workflow.negotiation.agreement===undefined})()`)

  await switchWorkspace(brand, 'brand')
  await navigate('Collaborations')
  await openRelationship(inviteCampaign.title)
  await check(`${q('[class*="offerForm"] input[name="unitAmount-0"]')}.validity.valueMissing&&${q('[class*="offerForm"] textarea[name="contentInstructions"]')}.validity.valueMissing`)
  await click('[class*="offerForm"] button', 'Send version 1')
  await check(`(()=>{const state=JSON.parse(localStorage.getItem(${JSON.stringify(storage)})),app=state.applications.find(item=>item.campaignId===${JSON.stringify(inviteCampaign.id)}),deal=state.professional.deals.find(item=>item.applicationId===app.id);return deal.workflow.negotiation.offers.length===0})()`)
  await fillOffer(13_500, 2_000)
  await js(`${q('[class*="offerForm"] input[name="unitAmount-0"]')}.focus()`)
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 })
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 })
  await check(`!!${q(':focus-visible')}&&${q(':focus-visible')}.labels?.length>0`)
  await click('[class*="offerForm"] button', 'Send version 1')
  await wait(`${q('[class*="offerCard"]')}?.innerText.includes("33,000")`)
  await check(`${q('[class*="offerCard"]')}.innerText.includes("revision 1")`)

  await switchWorkspace('Wealthcrafter', 'creator')
  await navigate('Collaborations')
  await openRelationship(inviteCampaign.title)
  await fillOffer(12_500, 2_000)
  await click('[class*="offerForm"] button', 'Send version 2')
  await wait(`${q('[class*="offerCard"]')}?.innerText.includes("31,000")`)
  await check(`(()=>{const history=${q('[class*="history"]')}.innerText;return history.includes("Revision 1")&&history.includes("superseded")&&history.includes("Revision 2")})()`)
  await check(`${q('[class*="detail"] footer')}.innerText.includes("Campaign budget and other creators' prices are not shown")`)
  await check(`!${q('[class*="detail"]')}.innerText.includes("100,000")&&!${q('[class*="detail"]')}.innerText.includes("50,000")`)
  await check(`${q('[class*="detail"] [class*="actions"] button')}.disabled`)
  assert.equal(await clickAll('[class*="offerCard"] [class*="confirm"] input[type="checkbox"]'), 1 + Number(await js(`${qa('[class*="offerCard"] [class*="confirm"] input[type=checkbox]')}.length`) === 2))
  assert.equal(await js(`[...${qa('[class*="offerCard"] [class*="confirm"] input[type=checkbox]')}].every(input=>input.checked)`), true)
  await check(`!${q('[class*="detail"] [class*="actions"] button')}.disabled`)
  await check(`[...${qa('[class*="offerForm"] input, [class*="offerForm"] select, [class*="offerForm"] textarea')}].every(input=>input.labels?.length>0||input.getAttribute("aria-label"))`)

  await switchWorkspace(brand, 'brand')
  await navigate('Collaborations')
  await openRelationship(inviteCampaign.title)
  await confirmClick('[class*="detail"] [class*="actions"] button', 'Explicitly accept revision 2')
  await wait(`${q('[class*="offerCard"]')}?.innerText.includes("waiting for the other participant")`)
  await check(`(()=>{const state=JSON.parse(localStorage.getItem(${JSON.stringify(storage)})),app=state.applications.find(item=>item.campaignId===${JSON.stringify(inviteCampaign.id)}),deal=state.professional.deals.find(item=>item.applicationId===app.id);return deal.workflow.negotiation.acceptances.length===1&&!deal.workflow.negotiation.agreement})()`)
  await switchWorkspace('Wealthcrafter', 'creator')
  await navigate('Collaborations')
  await openRelationship(inviteCampaign.title)
  await clickAll('[class*="offerCard"] [class*="confirm"] input[type="checkbox"]')
  await confirmClick('[class*="detail"] [class*="actions"] button', 'Explicitly accept revision 2')
  await wait(`(()=>{const state=JSON.parse(localStorage.getItem(${JSON.stringify(storage)})),app=state.applications.find(item=>item.campaignId===${JSON.stringify(inviteCampaign.id)}),deal=state.professional.deals.find(item=>item.applicationId===app.id);return deal.workflow.negotiation.agreement?.terms.amount.minorUnits===3_100_000})()`)
  await check(`(()=>{const agreement=${q('[class*="agreement"]')}.innerText;return agreement.includes("revision 2")&&agreement.includes("31,000")})()`)
  await check(`(()=>{const state=JSON.parse(localStorage.getItem(${JSON.stringify(storage)})),app=state.applications.find(item=>item.campaignId===${JSON.stringify(inviteCampaign.id)}),deal=state.professional.deals.find(item=>item.applicationId===app.id),agreement=deal.workflow.negotiation.agreement;return agreement.offerId===deal.workflow.negotiation.offers[1].id&&agreement.offerVersion===2&&agreement.legalSignature===false&&agreement.actualPayment===false&&deal.paid===0&&deal.workflow.lifecycle==="awaiting-agreement"})()`)
  await check(`!${q('[class*="detail"]')}.innerText.includes("100,000")&&!${q('[class*="detail"]')}.innerText.includes("50,000")`)

  await switchWorkspace(brand, 'brand')
  await navigate('Overview')
  await check(`${q('[data-testid="b10-summary"]')}.innerText.includes("Agreed demo collaborations")&&${q('[data-testid="b10-summary"]')}.innerText.includes("₹31,000")`)
  await check(`${q('[data-testid="b10-summary"]')}.innerText.includes("Agreed terms only")&&${q('[data-testid="b10-summary"]')}.innerText.includes("not payment")`)
  await navigate('Collaborations')
  await openRelationship(budgetCampaign.title)
  await fillOffer(12_500, 2_000)
  await click('[class*="offerForm"] button', 'Send version 1')
  await wait(`${q('[class*="offerCard"]')}?.innerText.includes("31,000")`)
  await switchWorkspace('Wealthcrafter', 'creator')
  await navigate('Collaborations')
  await openRelationship(budgetCampaign.title)
  await clickAll('[class*="offerCard"] [class*="confirm"] input[type="checkbox"]')
  await confirmClick('[class*="detail"] [class*="actions"] button', 'Explicitly accept revision 1')
  await switchWorkspace(brand, 'brand')
  await navigate('Collaborations')
  await openRelationship(budgetCampaign.title)
  await click('[class*="detail"] [class*="actions"] button', 'Explicitly accept revision 1')
  await wait('!!document.querySelector(".toast")')
  await check(`(()=>{const state=JSON.parse(localStorage.getItem(${JSON.stringify(storage)})),app=state.applications.find(item=>item.id===${JSON.stringify(b09App.id)}),deal=state.professional.deals.find(item=>item.applicationId===app.id);return deal.workflow.negotiation.acceptances.length===1&&!deal.workflow.negotiation.agreement})()`)
  await check('document.querySelector(".toast").innerText.includes("₹31,000")&&document.querySelector(".toast").innerText.includes("No acceptance or agreement was recorded")')

  await send('Page.navigate', { url: base })
  await switchWorkspace(brand, 'brand'); await navigate('Overview')
  await wait(`!!${q('[data-testid="b10-summary"]')}`)
  await check(`${q('[data-testid="b10-summary"]')}.innerText.includes("₹31,000")`)
  await switchWorkspace('UrbanLeaf Studio', 'brand'); await navigate('Collaborations')
  await check(`!${q('[class*="workspace"]')}.innerText.includes(${JSON.stringify(inviteCampaign.title)})`)
  await switchWorkspace('Wealthcrafter', 'creator'); await openBusinessGroup(); await navigate('Collaborations'); await openRelationship(inviteCampaign.title)
  await check(`${q('[class*="agreement"]')}.innerText.includes("Mutually agreed demo collaboration")`)
  await check(`!${q('[class*="detail"]')}.innerText.includes("100,000")&&!${q('[class*="detail"]')}.innerText.includes("50,000")`)
  const revokedPortfolio = unpublishPortfolio(published.value, creatorId)
  await js(`(()=>{localStorage.setItem(${JSON.stringify(releaseKey)},${JSON.stringify(JSON.stringify(revokedPortfolio))});window.dispatchEvent(new StorageEvent("storage",{key:${JSON.stringify(releaseKey)}}))})()`)
  await wait(`JSON.parse(localStorage.getItem(${JSON.stringify(releaseKey)})).published===false`)
  await check(`${q('[class*="agreement"]')}.innerText.includes("Mutually agreed demo collaboration")&&!${q('[class*="detail"]')}.innerText.includes("followers")`)
  await js(`${q('[class*="agreement"]')}.scrollIntoView({block:"center",behavior:"instant"})`)
  await width(1440); await noOverflow(); await capture('negotiations-desktop.png')
  await width(375); await js(`${q('[class*="agreement"]')}.scrollIntoView({block:"center",behavior:"instant"})`); await noOverflow(); await capture('negotiations-mobile.png'); await width(1440)
  await noOverflow()
})

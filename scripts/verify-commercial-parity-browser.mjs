import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { verifyBrandBrowser } from './brand-browser-harness.mjs'
import { executionFixture, step, submitUnit } from '../tests/fixtures/execution.mjs'
import { accounts, agentName, agentOrg, agentUser, fixtureDirectory } from '../lib/trust-access/fixtures.ts'
import { agentEmail, agentPassword, enterAgentFixture } from '../lib/trust-access/agent.ts'
import { actorKey } from '../lib/trust-access/browser.ts'
import { ownerKey } from '../lib/entitlements/local.ts'
import { canonicalPair } from '../lib/connections/participants.ts'
import { RelationshipIndex } from '../lib/connections/model.ts'
import { Conversation } from '../lib/messaging/model.ts'
import { initialPortfolio } from '../lib/portfolio-data.ts'
import { initialPortfolioSettings, publishPortfolio } from '../lib/portfolio-projection.ts'

const J = JSON.stringify
const run = process.env.CCB_PARITY_BUILD ?? 'development'
assert.ok(['development', 'optimized'].includes(run))
const suite = 'E12-participants/parity-' + run
const organization = {
  brand: { name: 'FinEdge India', id: accounts[1].org, user: accounts[1].id },
  agent: { name: agentName, id: agentOrg, user: agentUser },
}
const pages = [
  ['Overview', '.b01-metric-grid', 'BrandOverview'],
  ['Connections', '.e02-workspace', 'Connections'],
  ['Messages', '[aria-label="Private messaging"]', 'Messaging'],
  ['Reviews', '[aria-label="Review activity"]', 'ReviewActivity'],
  ['Discover Creators', '.b02-search', 'CreatorDiscovery / CreatorSearch'],
  ['Recommended Creators', '.b03-matching', 'CreatorDiscovery / BrandMatching'],
  ['Creator Comparison', '.b04-comparison, main table', 'CreatorDiscovery / comparison'],
  ['Creator Evaluation', '.b05-evaluation', 'CreatorEvaluation'],
  ['Saved Creators', '.b06-shortlists', 'CreatorDiscovery / shortlists'],
  ['Campaigns', '.campaign-list', 'CampaignWorkspace'],
  ['Applications', '.b09-review', 'ApplicationReview'],
  ['Collaborations', '[data-testid=b11-execution]', 'NegotiationWorkspace / ExecutionWorkspace'],
  ['Campaign Planner', '[aria-label="Campaign allocation planner"]', 'BrandIntelligenceWorkspace / CampaignPlanning'],
  ['Campaign Payments', '[data-testid=e09-payments]', 'CampaignPayments'],
  ['Content Studio', '#content-format', 'CreatorContentWorkspace'],
  ['Content Calendar', '.calendar-strip', 'CreatorContentWorkspace'],
  ['Drafts', '.content-list', 'CreatorContentWorkspace'],
  ['Creator CRM', '.toolkit-tabs', 'BrandIntelligenceWorkspace / Relationships'],
  ['Content Approvals', '[data-testid=b11-execution]', 'ExecutionWorkspace'],
  ['Affiliate & Attribution', 'main .intel-metric-grid', 'UtilityWorkspace'],
  ['Campaign Analytics', '.toolkit-campaign-health-list', 'BrandIntelligenceWorkspace / Campaign health'],
  ['Reports & Finance', '.toolkit-tabs', 'BrandIntelligenceWorkspace / Campaign finance'],
  ['Notifications', '[data-testid=e11-inbox]', 'NotificationInbox'],
  ['Safety reports', '[aria-label="Safety reports"]', 'SafetyReports'],
  ['Subscription', '[aria-label="Workspace subscription"]', 'SubscriptionPage / BillingPanel'],
  ['Settings', '.settings-list', 'UtilityWorkspace'],
]
const tabs = ['Conflicts', 'Rate intelligence', 'Forecasts', 'Intelligence feed']
const slug = value => value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, '')
const day = new Date(Date.now() + 19_800_000).toISOString().slice(0, 10)
const record = side => {
  const fixture = executionFixture({ id: 'parity-' + side, commercialActor: { role: 'brand', id: organization[side].name }, single: true, publication: true })
  const work = submitUnit(step(fixture, { kind: 'start' }, 'start'), 0)
  const campaign = { ...work.campaign, title: 'Controlled parity campaign' }
  const application = { ...work.application, campaign: campaign.title }
  const candidate = { ...application, id: 'parity-review-' + side, creator: 'Ananya Rao', creatorId: 'creator-1', status: 'Under review' }
  const draft = { id: 'parity-draft-' + side, title: 'Controlled parity draft', caption: 'Planning metadata', date: day, format: 'Reel', status: 'Draft' }
  return { work, campaign, application, candidate, draft }
}
const data = Object.fromEntries(Object.keys(organization).map(side => [side, record(side)]))
const local = new Map()
enterAgentFixture(fixtureDirectory(), { getItem: key => local.get(key), setItem: (key, value) => local.set(key, value) }, agentEmail, agentPassword, true)
const graph = new RelationshipIndex()
const creator = { side: 'creator', participant: 'creator-owner', user: accounts[0].id }
const authority = { creator: () => true, organization: () => true, agent: () => true, actor: () => true }
const at = new Date(Date.now() - 3_600_000).toISOString()

for (const [side, org] of Object.entries(organization)) {
  const actor = { side, participant: org.id, user: org.user }
  const pair = canonicalPair({ side, id: org.id }, { side: creator.side, id: creator.participant })
  graph.apply(authority, creator, pair, { action: 'request', operation: side + '-request', revision: 0, attempt: null }, at)
  graph.apply(authority, actor, pair, { action: 'accept', operation: side + '-accept', revision: 1, attempt: side + '-request' }, at)
  const thread = new Conversation(pair)
  thread.send({ actor: creator, authority, relationships: graph }, { operation: side + '-message', text: 'Controlled parity message', connectionRevision: 2 }, at)
  local.set('ccb:messages:v1:' + thread.id, thread.encode())
  const owner = { workspace: side, id: org.id }
  local.set(ownerKey(owner), J({ state: { id: 'parity/' + side, owner, plan: side + '-pro', status: 'active',
    start: Date.now() - 60_000, end: Date.now() + 86_400_000, updatedAt: Date.now(), revision: 1 } }))
}
local.set('ccb:relationships:v1', J({ version: 2, entries: graph.entries }))
const profilePolicy = { ...initialPortfolioSettings(creator.participant), selectedSections: ['about', 'analytics'], selectedMetrics: ['followers'] }
const profile = publishPortfolio({ ...initialPortfolio, name: 'Controlled Creator', bio: 'Brand consent parity marker' }, profilePolicy,
  { id: creator.participant, handle: initialPortfolio.handle }, [])
assert.ok(profile.ok)
local.set('ccb-india-demo-v1:portfolio:v2', J(profile.value))

const report = []
await verifyBrandBrowser(suite, async ({ base, send, js, wait, check, width, noOverflow, capture }) => {
  await send('Runtime.enable'); await send('Network.enable'); await send('Page.enable')
  const q = selector => 'document.querySelector(' + J(selector) + ')'
  const buttons = label => '[...document.querySelectorAll("button")].find(e=>e.textContent.trim()===' + J(label) + ' && !e.disabled)'
  const tap = async expression => {
    await wait('!!(' + expression + ')')
    await js('(' + expression + ').click()')
  }
  const snapshot = 'JSON.parse(localStorage.getItem("ccb-india-demo-v1"))'
  const open = async (side, name) => {
    await js(`history.pushState(null,'',${J('/?workspace=' + side + '&page=' + encodeURIComponent(name))}); dispatchEvent(new PopStateEvent('popstate')); window.scrollTo(0,0)`)
    const expected = name === 'Creator matching' ? 'Recommended Creators' : name
    await wait(q('.mobile-page-label') + '?.textContent===' + J(expected === 'Overview' ? organization[side].name + ' overview' : expected))
  }
  const capturePage = async (side, pixels, name, selector, component) => {
    try {
      await check('!!' + q(selector) + ' && !' + q('main [data-entitlement="permission-denied"], main [data-entitlement="plan-denied"]'))
      await noOverflow()
    } catch (error) {
      const view = await js('(document.querySelector("main")?.innerText ?? "").slice(0,650)')
      const overflow = await js(`[...document.body.querySelectorAll('*')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0 && r.right>document.documentElement.clientWidth+1}).slice(0,15).map(e=>[e.tagName,e.getAttribute('class'),Math.ceil(e.getBoundingClientRect().right)])`)
      const sizes = await js(`[innerWidth, scrollX, visualViewport.width, ...[...document.querySelectorAll('body,body *')].filter(e=>e.clientWidth>0 && e.scrollWidth>e.clientWidth+5 && getComputedStyle(e).overflowX==='visible').slice(0,25).map(e=>[e.tagName,e.getAttribute('class'),e.scrollWidth,e.clientWidth,e.getBoundingClientRect().right])]`)
      throw new Error([side, pixels, name, view, J(overflow), J(sizes)].join('\n'), { cause: error })
    }
    const filename = [pixels, slug(name), side].join('-') + '.png'
    const shape = await js(`(()=>{const root=${q(selector)};const boundary=root.closest('[role=dialog]')||${q('main')};
      return {mainWidth:document.querySelector('main').clientWidth, tables:boundary.querySelectorAll('table').length,
      charts:boundary.querySelectorAll('.recharts-wrapper,[role=img][aria-label],.toolkit-rate-bars,.toolkit-dual-progress,.toolkit-forecast-grid,progress').length,
      headings:[...boundary.querySelectorAll('h1,h2,h3')].slice(0,24).map(h=>h.textContent.trim())}})()`)
    await capture(filename)
    report.push({ side, pixels, name, component, selector, filename, ...shape })
  }
  const full = async side => {
    await js('sessionStorage.setItem(' + J(actorKey) + ',' + J(organization[side].user) + ')')
    await send('Page.navigate', { url: base + '/?workspace=' + side + '&page=Overview' })
    await check(q('.app-shell') + '?.dataset.workspace===' + J(side) + ' && ' + q('.profile-handle') + '?.textContent===' + J(organization[side].name))
  }

  await send('Page.navigate', { url: base + '/' })
  await wait(snapshot + '?.professional')
  await js(`(() => {
    const state = ${snapshot}, pairs = ${J(data)}, organizations = ${J(organization)};
    for (const [key,value] of ${J([...local])}) localStorage.setItem(key,value);
    state.campaigns = Object.values(pairs).map(row=>row.campaign);
    state.applications = Object.values(pairs).flatMap(row=>[row.application,row.candidate]);
    state.professional.deals = Object.values(pairs).map(row=>row.work.record);
    for(const [side,row] of Object.entries(pairs)){
      const name=organizations[side].name;
      state.brandContentByBrand[name]=[row.draft];
      state.savedCreatorsByBrand[name]=['creator-1','creator-6'];
      state.comparedCreatorIdsByBrand[name]=['creator-1','creator-6'];
      state.shortlistsByBrand[name]=[{id:'parity-list-'+side, brandId:name,name:'Controlled parity shortlist',
        creatorIds:['creator-1','creator-6'],campaignId:row.campaign.id}];
    }
    localStorage.setItem('ccb-india-demo-v1',JSON.stringify(state));
  })()`)

  const navBySide = {}
  for (const side of Object.keys(organization)) {
    await full(side)
    await width(1440)
    await js(`(()=>{
      document.querySelectorAll('.nav-group-toggle[aria-expanded=false]').forEach(button=>button.click());
      return true})()`)
    await wait('document.querySelectorAll(".nav-item").length===' + pages.length)
    navBySide[side] = await js('[...document.querySelectorAll(".nav-item")].map(el=>el.getAttribute("aria-label"))')
    assert.deepEqual(navBySide[side], pages.map(row => row[0]))
    for (const pixels of [1440, 375]) {
      console.log(run, side, pixels)
      await width(pixels)
      for (const [name, selector, component] of pages) {
        await open(side, name)
        await capturePage(side, pixels, name, selector, component)
        if (name === 'Overview') {
          await tap(q('.topbar-copilot'))
          await capturePage(side, pixels, 'Copilot drawer', '[aria-labelledby="copilot-title"]', 'CcbApp / Copilot')
          await tap(q('[aria-label="Close copilot"]'))
        }
        if (name === 'Subscription') await check(q('main') + '?.innerText.includes(' + J(side === 'brand' ? 'Brand Pro' : 'Agent Pro') + ')')
        if (name === 'Campaign Payments') await check(q('main') + '?.innerText.includes("Controlled parity campaign")')
        if (name === 'Applications') await check('![...document.querySelectorAll(".b09-review option")].some(o=>o.value===' + J(data[side === 'brand' ? 'agent' : 'brand'].campaign.id) + ')')
        if (name === 'Discover Creators') await check(q('main') + '?.innerText.includes("Controlled Creator")===' + (side === 'brand'))
        if (name === 'Connections' && side === 'agent') {
          await tap(buttons('Brands'))
          await check(q('.e02-row') + '?.innerText.includes("FinEdge India") && !' + q('.e02-workspace') + '?.innerText.includes("Ananya Rao")')
          await tap(q('.e02-row button[aria-expanded]'))
          await check(q('[aria-label="Professional profile"]') + '?.innerText.includes("FinEdge India") && !' + q('[aria-label="Professional profile"]') + '?.innerText.includes("Brand consent parity marker")')
          await capture(pixels + '-discover-brands-agent.png')
          await tap(buttons('Creators'))
          await check('!' + q('.e02-workspace') + '?.innerText.includes("FinEdge India")')
        }
        if (name === 'Messages') {
          await tap(q('[aria-label="Inbox"] button:not([disabled])'))
          await capturePage(side, pixels, 'Message thread', '[aria-label="Message history"]', 'Messaging / Thread')
        }
        if (name === 'Campaigns') {
          await tap(q('header [aria-label="Create campaign"]'))
          await capturePage(side, pixels, 'Campaign form', '.campaign-wizard', 'CampaignComposer')
          await tap(q('.campaign-wizard [aria-label="Close campaign editor"]'))
        }
        if (name === 'Campaign Planner') {
          const select = q('[aria-label="Campaign allocation planner"] select')
          await js(`(()=>{const input=${select};input.value='example';input.dispatchEvent(new Event('change',{bubbles:true}))})()`)
          await tap(buttons('Generate plan'))
          await capturePage(side, pixels, 'Worked budget allocation', '[aria-label="Planned budget utilization"]', 'CampaignPlanning / Allocation review')
        }
        if (name === 'Content Calendar') {
          await tap(buttons('Add content'))
          await capturePage(side, pixels, 'Content planning form', '[aria-labelledby="post-dialog-title"]', 'PostComposer')
          await check(`![...document.querySelectorAll('[aria-labelledby="post-dialog-title"] button')].some(el=>/^(Publish now|Schedule)$/.test(el.textContent.trim()))`)
          await tap(q('[aria-labelledby="post-dialog-title"] [aria-label="Close dialog"]'))
        }
      }
      for (const tab of tabs) {
        await open(side, tab)
        await check(q('.toolkit-tabs [aria-selected=true]') + '?.innerText===' + J(tab))
        await capturePage(side, pixels, tab, '.toolkit-tabs', 'BrandIntelligenceWorkspace')
      }
      for (const deferred of ['Published Content', 'Meta ads', 'Partnership ads']) {
        await js(`history.pushState(null,'',${J('/?workspace=' + side + '&page=' + encodeURIComponent(deferred))}); dispatchEvent(new PopStateEvent('popstate'))`)
        await check(q('.mobile-page-label') + '?.textContent===' + J(organization[side].name + ' overview'))
      }
    }
  }
  for (const brand of report.filter(row => row.side === 'brand')) {
    const agent = report.find(row => row.side === 'agent' && row.name === brand.name && row.pixels === brand.pixels)
    assert.ok(agent, brand.name)
    assert.equal(agent.component, brand.component, brand.name)
    assert.equal(agent.mainWidth, brand.mainWidth, brand.name + ' layout width')
    assert.equal(agent.tables, brand.tables, brand.name + ' table count on equivalent fixtures')
    assert.equal(agent.charts, brand.charts, brand.name + ' chart count on equivalent fixtures')
  }
  await writeFile('docs/ccb-engineering/' + suite + '/verification/results.json', J({ run, navBySide, report }, null, 2) + '\n')
}, { commandTimeoutMs: 45_000 })

import {readFile,writeFile,mkdir,readdir} from 'node:fs/promises'
import {authenticatedPages} from '../lib/foundation/workspace-navigation.ts'
const dir='docs/ccb-engineering/F02-product-design/restoration/'
await mkdir(dir,{recursive:true})
const quote=v=>'"'+String(v??'').replaceAll('"','""')+'"'
const save=(name,rows)=>writeFile(dir+name+'.csv',rows.map(row=>row.map(quote).join(',')).join('\n')+'\n')
const source=await readFile('docs/ccb-engineering/F01-feature-completion/register.csv','utf8')
const [columns,...items]=source.trim().split(/\r?\n/).map(line=>line.slice(1,-1).split('","').map(x=>x.replaceAll('""','"')))
if(items.length!==72||items.some(x=>x.length!==columns.length))throw Error('Inventory drift')
const deferred=['FUN-033','FUN-034']
const roles=['creator','brand','agent']
const sessions=await Promise.all(Array.from({length:10},(_,i)=>readFile('.tmp/ig-restoration/after/'+i+'.json','utf8').then(JSON.parse).catch(()=>[])))
const evidence=(role,page)=>sessions.flat().filter(row=>row.role===role&&row.page===page)
const summary=checks=>checks.map(x=>'#'+x.account+' '+(x.pass?'rendered':'review')+' '+x[1440]?.controls+'/'+x[375]?.controls+' controls').join(' | ')||'Pending'
const aliases={'Pricing & quotes':['Pricing','Quotations'],'Reports & portfolio':['Reports'],'Earnings & invoices':['Earnings'],'My Portfolio':['Portfolio Builder'],'Deals & availability':['Collaborations','Capacity'],'Deliverable reviews':['Content Approvals','Collaborations'],'Content Approvals':['Collaborations'],'Campaign Planner':['Budget optimizer'],'Reports & Finance':['Campaign Payments'],'Opportunities':['Brand Opportunities'],'Growth & experiments':['Goal planner','Experiment lab'],'Content Studio':['Drafts'],'Content Calendar':['Drafts'],'Relationships':['Creator CRM'],'Campaign Analytics':['Health monitor']}
const routes=(row,role,page)=>row[2].toLowerCase().includes(role)&&row[3].split(' | ').some(url=>[page,...(aliases[page]??[])].includes(new URL(url,'https://example.invalid').searchParams.get('page')))
const tests=await readFile('.tmp/ig-restoration/controls.json','utf8').then(JSON.parse).catch(()=>[])
const consent=await readFile('.tmp/ig-restoration/consent.json','utf8').then(JSON.parse).catch(()=>[])
const analytics=(await Promise.all([0,1].map(i=>readFile('.tmp/ig-restoration/analytics-'+i+'.json','utf8').then(JSON.parse).catch(()=>[])))).flat()
const named=await readFile('.tmp/ig-restoration/named.json','utf8').then(JSON.parse).catch(()=>[])
const paired=named.length===7&&named.at(-1)==='Revoke approval'
const signalPages=['Overview','Growth Analytics','Engagement Analytics','Audience Intelligence','Content Analytics','Audience Quality','Content Studio','Weekly plan','Growth & experiments','Potential Market Finder','Areas to Improve','Posting Intelligence']
const checksFor=(page,role)=>{
 if(role==='creator'&&page==='Growth Forecast')return 'Both connected accounts. Changed horizons and matched rounded forecasts against the measured daily series. See measurements.md'
 if(role==='creator'&&signalPages.includes(page))return 'Both connected accounts. Desktop and mobile checks with live detail projections. See measurements.md and scripts/f02-detail-verify.mjs for exact assertions'
 const affected=analytics.filter(r=>r.page===page&&r.ok)
 if(affected.length&&role==='creator')return affected.length+' live Creator visits, '+affected.reduce((n,r)=>n+r.filters,0)+' filter checks. See analytics.md for data requirements'
 if(page==='Campaign reporting'||page==='Passport')return 'Compared three delivery metrics, verified totals, followed mobile details link'
 if(page==='Discover Brands')return 'Agent opened Brand profile. Private Creator analytics withheld'
 if(page==='Connections'&&role==='brand'&&paired)return named.join(' / ')
 if(page==='Sharing')return [...consent,...named].join(' / ')||'Verify save and withdrawal'
 if(page==='Overview'&&role==='creator')return [0,1].map(i=>'#'+i+' '+tests.filter(x=>x[0]===i).map(x=>x[1]).join(', ')).join(' | ')
 if(page==='Settings')return 'Appearance, emulated OS changes, persistence, keyboard and touch navigation'
 if(page==='Notifications')return 'Unread and category filtering. Optional preference saved and restored on Creator 04'
 if(['Campaign Payments','Earnings'].includes(page))return 'Obligation filter and no-history state'
 if(page==='Messages'||page==='Connections')return 'Rollback pair, block, delivery and isolation cases in P03/P04'
 if(['Campaigns','Applications','Recommended Creators','Budget optimizer','Discover Creators'].includes(page)&&role!=='creator')return 'F01 interactive rerun on #4 and #7. See verification notes for covered actions'
 return 'See the inherited workflow evidence and documented conditional limits in verification.md and closure.md'
}
const description={
 'Overview':'Creator daily trends, comparison, measurement inspector, rankings, audience and activity. Commercial pipeline, coverage, deadlines and discovery.',
 'Growth Analytics':'Period and metric, follower history and measured daily series, evidence drill-down',
 'Growth Forecast':'Active follower history, selectable horizon and forecast, milestone and confidence or insufficient history',
 'Content Analytics':'Period, format, ranks and comparisons, Reel attention, owned outcomes and separate collaborative counters',
 'Engagement Analytics':'Metric, period, previous period, denominator eligibility and intensity chart',
 'Audience Intelligence':'Population and breakdown, category share, geography, activity by hour',
 'Posting Intelligence':'Cadence, historical activity heatmap, eligible timing observations and objective',
 'Potential Market Finder':'Geography, audience, formats and declared topics. Group filter, saved only, explanations, private save',
 'Areas to Improve':'Priority groups, country target, evidence and tracked progress, action planning',
 'Sharing':'Metric switches, individual follower permission requests, consent save and withdrawal, publication boundary, connected and unconnected previews',
 'Connections':'Discover, sent, received, connected, blocked, relationship actions and profile',
 'Settings':'Appearance, profile editing, password recovery, privacy links and Creator connection management',
 'Notifications':'Inbox, filters, read state, optional category preferences',
 'Messages':'Thread list, participant search, history, read state and conversation preferences',
 'Collaborations':'Invitation and offer states, counter, decision, version, delivery and review',
 'Campaign reporting':'Campaign, partner and date scope, delivery progress, history, comparison and export',
 'Recommended Creators':'Campaign selector, evidence coverage, ranked results, evaluation dialog and reset',
 'Campaigns':'Creator opportunities or commercial creation drawer, lifecycle, draft protection and current revision',
 'Applications':'Selection, invitations and comparable fee review',
 'Discover Creators':'Directory filters, professional profile, evaluation, shortlist and invitation dialogs',
 'Access requests':'Brand verification form and request history. Other participants use Connections',
 'Discover Brands':'Brand directory, profile and professional relationship actions',
 'Subscription':'Coverage, entitlement gates, billing history, renewal state. Live financial execution excluded'
}
const section=page=>description[page]||aliases[page]?.map(p=>description[p]).filter(Boolean).join(' / ')
const statuses=['Verified and operational','Restored and verified','Partially available because of documented external limitations','Blocked by an explicit owner decision','Unresolved implementation defect']
const classify=r=>{
 const id=r[0]
 if(deferred.includes(id)||id==='FUN-011')return statuses[3]
 if(id==='FUN-044')return paired?statuses[1]:statuses[4]
 if(['FUN-001','FUN-002','FUN-004','FUN-042','CR04','CR08'].includes(id))return statuses[1]
 if(['FUN-003','FUN-005','FUN-006','FUN-007','FUN-017','FUN-019','FUN-021','FUN-022','FUN-023','FUN-024','FUN-045','FUN-048','CR07','C18-CR-NEW02','C17-CR-NEW01','B05','E08','E09','E10'].includes(id)&&r[16])return statuses[2]
 return statuses[0]
}
const pages=[['Workspace','Page','Route','F01 IDs','Original purpose','Expected components','Engine and service','Persistence','Access checks','Previous gap','F02 template','Evidence by internal account index (desktop/mobile)','Observed controls and interactive surfaces','Current surface','Further verification','Interactions, charts, filters and nested states','Expected action and service behavior','Prior implementation findings','Prior corrections','Focused evidence','Inherited evidence','External constraint']]
const old=(await readFile('docs/ccb-engineering/F02-product-design/authenticated-pages.csv','utf8')).split(/\r?\n/).slice(1).map(l=>l.slice(1,-1).split('","'))
for(const role of roles)for(const page of authenticatedPages(role)){
 let listed=items.filter(r=>routes(r,role,page))
 if(page==='Access requests')listed=items.filter(r=>r[0]===(role==='brand'?'E01':'E02'))
 const fields=k=>listed.map(x=>x[k]).join(' | ')
 const checks=evidence(role,page)
 pages.push([role,page,'/?participant={owner}&page='+encodeURIComponent(page),fields(0),fields(6)||page,fields(4)||'AuthenticatedWorkspacePages',fields(5),fields(10),fields(11)||'Authenticated membership and entitlement',fields(8),old.find(r=>r[0]===role&&r[1]===page)?.[2],summary(checks),JSON.stringify(checks.find(c=>c.pass)?.shape??{}),checks.some(r=>!r.pass)?'Investigate':checks.length?'Browser surface checked':'Pending','See final evidence and remaining dependency columns, closure.md and inherited verification by workflow',section(page)||fields(9),fields(6),fields(7),fields(12),checksFor(page,role),fields(15),fields(16)])
}
// Final classification describes the retained, permitted surface. Keep the old F01 columns for attribution.
const internal='Implemented and verified'
const external='Implemented but awaiting external verification'
const provider='Dependent on provider restrictions'
const owner='Dependent on explicit owner approval'
const readiness='Deferred to P17 or production readiness'
const reasons=new Map()
function limit(ids,state,why){
 for(const id of ids.split(' '))reasons.set(id,[state,why])
}
limit('FUN-011 FUN-033 FUN-034',owner,'Owner excluded automated pricing and advertising. Manual quotations remain available.')
limit('FUN-003 FUN-005 CR07',provider,'Measured populations and activity work. Suppressed breakdowns, missing hours and unsupported time zones cannot be inferred.')
limit('FUN-007',external,'Assignment and cohort rules are implemented. A mature comparable live cohort requires genuine future observations.')
limit('FUN-017 FUN-021 FUN-022 FUN-023 FUN-024 FUN-045 B05',provider,'Provider-derived commercial values stay closed. Internal UI and authorization paths are tested separately.')
limit('FUN-019 E11',external,'Internal inbox, preferences and processing exercised. External delivery and deployed supervisor require operational verification.')
limit('FUN-040',external,'Sign-in and sign-out verified. External recovery delivery and actual credential changes excluded.')
limit('FUN-048',readiness,'Deployment telemetry and its collection policy are outside internal browser verification.')
limit('E08 E09 E10',owner,'Internal non-executing flows only. Merchant activation, privileged financial actions and money movement excluded.')
const scope=id=>reasons.get(id)??[internal,'Evidence applies to the permitted scope in the role registers, prior F01 tests and acceptance report.']
const samples=await Promise.all(Array.from({length:10},(_,i)=>readFile('.tmp/ig-restoration/final/'+i+'.json','utf8').then(JSON.parse)))
if(samples.some((s,i)=>s.role!==(i<4?'creator':i<7?'brand':'agent')||!s.events.includes('light-dark-system')))throw Error('Incomplete role evidence')
const followup=(role,page)=>{
 const ids=samples.flatMap((s,i)=>s.role===role&&s.steps.includes(page)?[i]:[])
 const actions={
  'Access requests':role==='brand'?'Organization form or history and reviewer denial':'Redirect to Connections and participant-only controls',
  'Safety reports':'Filter, clear, inspect available participant case and exclude privileged actions',
  Reviews:'Report form validation and cancellation where eligible, completed or empty history otherwise',
  Notifications:'Three optional categories. Creator 04 persistence and restoration checked separately',
  Settings:'320 / 768 / 1024, reduced motion, Light, Dark and System with OS color change',
  Connections:'Role-specific request controls and private chart exclusion'
 }
 if(ids.length&&actions[page])return actions[page]+' ? '+ids.map(i=>'#'+i).join(', ')
 if(role==='creator'&&page==='Sharing')return '17 switches in four groups, two logout cycles, bulk cancel and confirm, saved-state verification and Brand request lifecycle'
 if(role==='creator'&&['Portfolio Builder','Media Kit','View as Brand','My Portfolio'].includes(page))return 'See closure.md for internal publication, withdrawal, link and private draft evidence'
 if(page==='Messages')return 'Two-session search, mute and read consent checks. See verification.md and closure.md'
 return checksFor(page,role)
}
const pageScope=(role,page)=>{
 if(['Settings'].includes(page))return scope('FUN-040')
 if(page==='Notifications')return scope('FUN-019')
 if(['Earnings','Earnings & invoices','Campaign Payments','Campaign finance','Reports & Finance','Subscription'].includes(page))return scope('E09')
 if(role!=='creator'&&['Discover Creators','Recommended Creators','Creator matching','Creator Comparison','Saved Creators','Creator Evaluation'].includes(page))return scope('B05')
 if(role==='creator'){
  if(['Audience Intelligence','Posting Intelligence','Audience Quality'].includes(page))return scope('CR07')
  if(['Reports','Reports & portfolio','Media Kit'].includes(page))return scope('FUN-017')
  if(['Experiment lab','Growth & experiments'].includes(page))return scope('FUN-007')
  if(page==='Pricing')return scope('FUN-011')
 }
 return [internal,'Within documented role evidence. Conditional states and operational exclusions are itemized in closure.md.']
}

await save('functionality',[[...columns,'Scope classification (inherited F01 + current evidence, see README)','Live route evidence','Verification boundary','F02 final classification','Remaining dependency'],...items.map(row=>[...row,classify(row),summary(sessions.flat().filter(x=>routes(row,x.role,x.page))),['FUN-002','CR08'].includes(row[0])?'Live balances and positive forecast verification supersede historical F01 limitations. See measurements.md.':row[0]==='FUN-044'?'General switches tested on Creator 04. See verification.md for named decisions. Commercial release remains prohibited.':row[17]==='Disabled by scope'?'Owner restriction retained':'Inherits F01 for previously tested branches. Current browser checks cover the specific paths in pages.csv only.',...scope(row[0])])])
const index=[['Source','Location','Scope']]
for(const d of await readdir('docs/ccb-engineering')){
 if(!/^[CBEPF]\d\d-/.test(d))continue
 const path='docs/ccb-engineering/'+d
 const files=await readdir(path).catch(()=>[])
 for(const file of files.filter(f=>/\.md$/i.test(f))){
  const text=await readFile(path+'/'+file,'utf8')
  index.push([d,path+'/'+file,text.split(/\r?\n/).filter(x=>/^#{1,3} /.test(x)).map(x=>x.replace(/^#+ /,'')).join(' | ')])
 }
}
await save('sources',index)
console.log('Roles and pages',pages.length-1,'register items',items.length,'source notes',index.length-1,'page observations',sessions.flat().length)
// These are source candidates. They include permission- and evidence-dependent controls.
const byPage={
 'Overview':'creator-dashboard live-overview workspace-pages',
 'Growth Analytics':'growth-intelligence measurement-history live-overview',
 'Audience Intelligence':'audience-intelligence live-overview',
 'Content Analytics':'content-intelligence live-overview',
 'Posting Intelligence':'publishing-intelligence live-overview',
 'Engagement Analytics':'engagement-intelligence live-overview',
 'Audience Quality':'audience-quality',
 'Growth Forecast':'growth-forecast',
 'Goal planner|Growth & experiments|Weekly plan|Experiment lab':'instagram-workspace',
 'Areas to Improve|Potential Market Finder|Reports|Reports & portfolio':'private-insights',
 'Portfolio activity|Copilot':'workspace-guide',
 'Drafts|Content Calendar|Content Studio':'instagram-workspace professional-tools',
 'Pricing|Pricing & quotes|Quotations|Profitability|Templates':'professional-tools',
 'Brand Opportunities|Opportunities':'authenticated-opportunities',
 'Campaigns':'authenticated-campaigns authenticated-opportunities',
 'My Applications|Applications':'authenticated-applications',
 'Collaborations':'authenticated-negotiations negotiation-workspace authenticated-execution',
 'Capacity|Deals & availability':'authenticated-calendar authenticated-execution',
 'Reviews|Content Approvals|Deliverable reviews|Health monitor|Campaign Analytics':'authenticated-execution',
 'Creator CRM|Relationships|Conflicts|Campaign reporting|Affiliate & Attribution|Passport|Rate intelligence|Intelligence feed':'contract-insights delivery-report',
 'Portfolio Builder|My Portfolio|Media Kit|View as Brand|Sharing':'authenticated-portfolio safe-portfolio',
 'Notifications':'canonical-notifications',
 'Settings|Access requests':'authenticated-workspace-pages appearance',
 'Connections|Discover Brands|Discover Creators':'authorized-connections authenticated-invitation',
 'Saved Creators':'authenticated-shortlists',
 'Creator Evaluation|Creator Comparison|Recommended Creators|Creator matching':'instagram-commercial',
 'Campaign Planner|Budget optimizer|Forecasts':'authenticated-planning',
 'Messages':'authenticated-messaging',
 'Safety reports':'authenticated-safety',
 'Earnings|Earnings & invoices|Campaign Payments|Campaign finance|Reports & Finance|Subscription':'authenticated-finance'
}
const links=new Map()
const detail=[['Module','Line','Containing function','Candidate control','Attributes or visible label','Potential destinations','Evidence boundary']]
const map=new Map()
for(const [names,modules] of Object.entries(byPage)){
 for(const name of names.split('|'))map.set(name,modules.split(' '))
}
for(const [role,page] of pages.slice(1)){
 const modules=map.get(page)
 if(!modules)throw Error('Unmapped route '+page)
 for(const m of modules){
  if((role!=='creator'&&['creator-dashboard','live-overview','instagram-workspace','authenticated-calendar','authenticated-opportunities'].includes(m))||
   (role==='creator'&&['workspace-pages','authenticated-campaigns'].includes(m)))continue
  if(!links.has(m))links.set(m,[])
  links.get(m).push(role+' / '+page)
 }
}
links.set('instagram-signals',signalPages.map(page=>'creator / '+page))
links.set('brand-permissions',['brand / Connections','creator / Sharing'])
const operations=new Map()
const ts=(await import('typescript')).default
for(const [module,list] of links){
 const filename='components/ccb/'+module+'.tsx'
 const src=await readFile(filename,'utf8')
 const tree=ts.createSourceFile(filename,src,ts.ScriptTarget.Latest,true)
 const imports=tree.statements.filter(n=>ts.isImportDeclaration(n)&&n.moduleSpecifier.text.startsWith('@/app/'))
 operations.set(module,imports.map(n=>n.moduleSpecifier.text+' '+(n.importClause?.namedBindings?.getText()??'')).join(' | '))
 function walk(n,fn=''){
  if(ts.isFunctionDeclaration(n))fn=n.name?.text??fn
  if(ts.isJsxOpeningElement(n)||ts.isJsxSelfClosingElement(n)){
   const tag=n.tagName.getText()
   const attrs=n.attributes.getText()
   if(/^(a|summary|details|input|form|select|textarea|dialog|button|Button|PeriodSelect|DataSelect)$|Chart|Dialog|Drawer|Picker|Modal|Tabs/.test(tag)||/role=['"](dialog|tab|switch)/.test(attrs)){
    const text=ts.isJsxElement(n.parent)?n.parent.children.filter(ts.isJsxText).map(x=>x.text.trim()).join(' '):''
    const label=[text,...attrs.match(/(?:id|type|role|name|aria-label|title|placeholder)=["'][^"']+["']/g)??[]].join(' ').trim()
    detail.push([filename,tree.getLineAndCharacterOfPosition(n.getStart()).line+1,fn,tag,label.replace(/\s+/g,' ').slice(0,125),list.join(' | '),'Source candidate. Includes shared templates, conditional variants and fallbacks.'])
   }
  }
  ts.forEachChild(n,c=>walk(c,fn))
 }
 walk(tree)
}
await save('nested-controls',detail)
const disclosures=await Promise.all(sessions.map((_,i)=>readFile('.tmp/ig-restoration/disclosures-'+i+'.json','utf8').then(JSON.parse).catch(()=>[])))
const images=await readdir('.tmp/ig-restoration/after').catch(()=>[])
pages[0].push('Candidate source modules','Server action imports in mapped modules','Current private screenshots','Acceptance boundary','Expanded disclosures checked per account (desktop/mobile)')
for(const row of pages.slice(1)){
 const [role,page]=row
 const modules=Array.from(links.keys()).filter(m=>links.get(m).includes(role+' / '+page))
 const representative={creator:1,brand:4,agent:7}[role]
 const shots=[1440,375].map(w=>representative+'-'+page.replace(/[^a-zA-Z0-9]/g,'-')+'-'+w+'.png')
 const reads=modules.map(m=>operations.get(m)).filter(Boolean)
 if(role==='creator'&&modules.some(m=>['live-overview','private-insights','growth-forecast','audience-quality','publishing-intelligence','audience-intelligence'].includes(m)))reads.unshift('@/app/instagram/actions instagramPage')
 row.push(modules.join(' | '),reads.join(' | ')||'Parent projection or navigation only. See mapped source.',shots.filter(f=>images.includes(f)).join(' | '),'Route sweep plus per-workflow evidence. See closure.md for conditional and external limits.',evidence(role,page).map(e=>{
  const match=disclosures[e.account].find(x=>x.page===page)
  if(match)return '#'+e.account+' '+(match.pass?'pass ':'review ')+match.counts.map(x=>x.toggled).join('/')
  return '#'+e.account+' '+(e.shape?.details?'pending':'none observed')
 }).join(' | '))
}
pages[0].push('F02 final classification','Remaining dependency','Targeted acceptance evidence')
for(const row of pages.slice(1))row.push(...pageScope(row[0],row[1]),followup(row[0],row[1]))
await save('pages',pages)
for(const role of roles)await save(role,[pages[0],...pages.slice(1).filter(row=>row[0]===role)])

import * as dateFormatter from '../lib/foundation/display-date.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import ts from 'typescript'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {internalInsights} from '../lib/foundation/internal-insights.ts'
import {internalHost,internalHostIssue,reviewedCatalog,releaseKeys,ownerState} from '../lib/foundation/internal-policy.ts'
import {issueReview,matchesReview} from '../lib/foundation/internal-review.ts'
import {allowed} from '../lib/finance/access.ts'
import {metricIds} from '../lib/portfolio-disclosure.ts'

const now=Date.parse('2026-12-20T09:00:00Z')
const env={NODE_ENV:'development',CCB_ENVIRONMENT:'internal_test',CCB_NEW_PROJECT_REF:'xwywyiinrwjelzcwwgyb',
 NEXT_PUBLIC_SUPABASE_URL:'https://xwywyiinrwjelzcwwgyb.supabase.co'}
const branch='internal-preview'
const local={host:'localhost:3000',origin:'http://localhost:3000'}
test('F68 requires pinned project, environment, branch and same-origin host',()=>{
 const check=(extra={},headers={},ref=branch)=>internalHost({...env,...extra},ref,new Headers({...local,...headers}))
 assert.ok(check())
 for(const patch of [{CCB_NEW_PROJECT_REF:'foreign'},{NEXT_PUBLIC_SUPABASE_URL:''},{NODE_ENV:'production'},
  {CCB_ENVIRONMENT:'prod'},{VERCEL_ENV:'production'},{VERCEL:'1'},{CCB_ENVIRONMENT:undefined}])assert.equal(check(patch),false)
 assert.equal(check({},{},'main'),false)
 for(const headers of [{host:'invalid'},{origin:'null'},{'x-forwarded-host':'attacker.test'}])assert.equal(check({},headers),false)
 const host='ccb-git-internal-preview-example.vercel.app'
 const preview={VERCEL:'1',VERCEL_ENV:'preview',VERCEL_URL:'ccb-unique-build-example.vercel.app',
  VERCEL_BRANCH_URL:host,VERCEL_GIT_COMMIT_REF:branch}
 const h={origin:'https://'+host,host,'x-forwarded-proto':'https'}
 assert.equal(check(preview,h),false)
 assert.equal(check({...preview,CCB_F05_PROTECTED_PREVIEW_HOST:host},h),true)
 assert.equal(check({...preview,CCB_F05_PROTECTED_PREVIEW_HOST:preview.VERCEL_URL},h),false)
 assert.equal(check({...preview,CCB_F05_PROTECTED_PREVIEW_HOST:host,VERCEL_BRANCH_URL:'other.vercel.app'},h),false)
 assert.equal(check({...preview,CCB_F05_PROTECTED_PREVIEW_HOST:host},{...h,origin:'https://ccb-unique-build-example.vercel.app'}),false)
})
test('F68 accepts successive builds on the pinned alias and explains rejected Preview requests',()=>{
 const alias='ccb-git-in-abc123-team.vercel.app'
 const first='ccb-build1-team.vercel.app',second='ccb-build2-team.vercel.app'
 const preview={...env,NODE_ENV:'production',VERCEL:'1',VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:branch,
  VERCEL_BRANCH_URL:alias,CCB_F05_PROTECTED_PREVIEW_HOST:alias,VERCEL_URL:first}
 const issue=(overrides={},host=alias,extra={})=>internalHostIssue({...preview,...overrides},branch,
  new Headers({host,origin:'https://'+host,'x-forwarded-host':host,'x-forwarded-proto':'https',...extra}))
 assert.equal(issue(),null)
 assert.equal(issue({VERCEL_URL:second}),null)
 assert.equal(issue({VERCEL_URL:second},second),null)
 assert.equal(issue({VERCEL_URL:second},first),'address')
 assert.equal(issue({CCB_F05_PROTECTED_PREVIEW_HOST:first},first),'configuration')
 assert.equal(issue({VERCEL_BRANCH_URL:undefined}),'configuration')
 assert.equal(issue({VERCEL_GIT_COMMIT_REF:'main'}),'environment')
 assert.equal(issue({VERCEL_ENV:'production'}),'environment')
 assert.equal(issue({},alias,{'x-forwarded-host':first}),'origin')
 assert.equal(issue({},alias,{origin:'https://'+first}),'origin')
})
test('F68 real access catalog grants both internal viewer kinds and creator features on Free and Pro',()=>{
 assert.equal(reviewedCatalog(),true)
 for(const kind of ['brand','agent','creator'])for(const free of [true,false]){
  const source={kind,owner:'unit',internal:true,plan:kind+(free?'-free':'-pro'),status:free?'free':'active',
   start:free?null:'2026-01-01',end:free?null:'2027-01-01',policy:'e07.1-internal',revision:1,now:'2026-12-20'}
  for(const page of kind==='creator'?['Overview','Sharing','Content Analytics','Engagement Analytics','Audience Intelligence']:['Discover Creators']){
   assert.ok(allowed(source,'unit',page),page)
   assert.equal(allowed(source,'other',page),false)
  }
 }
})
test('Internal selection respects legacy, entitlements, all 17 keys and incompatible families',()=>{
 assert.equal(metricIds.length,17)
 const include=()=>true
 assert.deepEqual(releaseKeys(metricIds,include),['engagementPerReach','followers','interactions','reach','views'])
 assert.deepEqual(releaseKeys(['likes','views','audienceCities'],include),['audienceCities','likes','views'])
 assert.deepEqual(releaseKeys(['views','formatViews','interactions','engagementPerReach'],include),['formatViews','interactions','views'])
 assert.deepEqual(releaseKeys(['views','formatViews','audienceCountries'],f=>f!=='Engagement Analytics'),['audienceCountries'])
 assert.deepEqual(releaseKeys(['views','formatViews','audienceCountries'],f=>f!=='Content Analytics'),['audienceCountries','views'])
 assert.deepEqual(releaseKeys(['interactions','engagementPerReach','followers','netGrowth','contentViews','completedCollaborations'],include),[])
})
test('Bound confirmation rejects changed subject, recipient, fields, binding, revision and expiry',()=>{
 const r={subject:'session',owner:'owner',audience:'brand',decision:'approve',handle:false,keys:['views'],revision:'1',binding:'a'.repeat(64)}
 const {expires,proof}=issueReview(r,now)
 assert.ok(matchesReview(r,expires,proof,now+100))
 assert.equal(matchesReview(r,expires,proof,expires),false)
 for(const patch of [{owner:'x'},{subject:'y'},{audience:'agent'},{decision:'withdraw'},{handle:true},{keys:['reach']},{revision:'2'},{binding:'b'.repeat(64)}]){
  assert.equal(matchesReview({...r,...patch},expires,proof,now),false)
 }
 assert.throws(()=>ownerState({policy:'different'}))
})
const reading=(id,value,extra={})=>({id,value,unit:({reach:'accounts',views:'views',engagementPerReach:'%'})[id]??'actions',
 start:'2026-11-20',endExclusive:'2026-12-20',period:'current',days:30,scope:'unknown',zone:'Asia/Kolkata',
 collectedAt:'2026-12-20T04:00:00Z',...extra})
const perf=(extra={})=>[reading('reach',40,extra),reading('interactions',50,extra),reading('engagementPerReach',125,extra),reading('views',300,extra)]
const prior={start:'2026-10-21',endExclusive:'2026-11-20',period:'previous'}
const daily={start:'2026-12-19',days:1,period:'day'}
const values=performance=>internalInsights({performance},'profile',now).insights?.performance[0]?.metrics??[]
test('F68 preserves aligned daily measurements, gaps, 125 percent rates and percentage point changes',()=>{
 const old=perf(prior)
 old[1].value=40;old[2].value=100
 const metrics=values([...perf(),...old,...perf(daily)])
 const rate=metrics.find(m=>m.key==='engagementPerReach')
 assert.equal(rate.value,125)
 assert.equal(rate.delta,25)
 assert.equal(rate.points.at(-1).value,125)
 assert.equal(rate.points.at(-2).value,null)
 assert.equal(metrics[1].delta,0)
 assert.match(rate.scope,/paid activity may be included/)
})
test('F68 never rebuilds hidden rates or accepts altered units, wrong scope, conflicting windows or missing denominators',()=>{
 for(const patch of [{value:0},{value:41},{scope:'organic'},{unit:'views'},{zone:'UTC'},{days:14},{endExclusive:'2026-12-21'}]){
  const rows=perf()
  Object.assign(rows[0],patch)
  assert.ok(!values(rows).some(m=>m.key==='engagementPerReach'))
 }
 assert.deepEqual(values([...perf(),reading('reach',99)]),[])
 assert.ok(!values(perf().slice(1)).some(m=>m.key==='engagementPerReach'))
 assert.deepEqual(values([reading('interactions',0),reading('likes',3)]).map(r=>r.value),[0])
 assert.equal(values([reading('views',0)])[0].value,0)
 assert.equal(internalInsights({performance:perf(daily)},'card',now).insights,undefined)
})
const distribution={id:'audienceCities',unit:'fraction',timeframe:'last_30_days',collectedAt:'2026-12-19T21:00:00Z',
 cells:[{label:'City A',share:0.6},{label:'City B',share:0.4}]}
test('F68 filters incomplete, stale, duplicate, mixed or unapproved audiences and hides raw metadata',()=>{
 const parse=d=>internalInsights({audience:[d],handle:'bad url',binding:'private'},'profile',now)
 const data=parse(distribution)
 assert.equal(data.insights.audience[0].date,'2026-12-20')
 assert.doesNotMatch(JSON.stringify(data),/binding|private|bad url/)
 for(const patch of [{id:'gender'},{unit:'count'},{collectedAt:'2026-11-20T00:00:00Z'},{cells:distribution.cells.slice(1)},
  {cells:[distribution.cells[0],{label:'city a',share:0.4}]}])assert.deepEqual(parse({...distribution,...patch}),{})
 const raw={followers:{unit:'followers',value:0,observedAt:distribution.collectedAt,collectedAt:distribution.collectedAt},audience:[distribution]}
 assert.deepEqual(internalInsights(raw,'profile',now).insights.audience,[])
})
test('F68 limits formats to approved 168-hour cohorts and cards to Reels only',()=>{
 const f={format:'reel',count:4,median:70.5,basisHours:168,publicationDays:30,unit:'views',scope:'organic',zone:'Asia/Kolkata',latestCollection:distribution.collectedAt}
 const parse=patch=>internalInsights({formats:[{...f,...patch}]},'card',now)
 assert.equal(parse({}).insights.content.formats[0].value,70.5)
 for(const patch of [{count:2},{count:3},{format:'image'},{basisHours:24},{unit:'actions'},{scope:'other'}])assert.deepEqual(parse(patch),{})
})
import * as imageHelpers from '../lib/profile-image.ts'
import * as weekHelpers from '../lib/instagram/profile-weeks.ts'
test('F68 discovery and detail markup display the approved scope and results without the paused banner',()=>{
 const require=createRequire(import.meta.url)
 const mods={'@/lib/foundation/display-date':dateFormatter,'./safe-portfolio':{SafePortfolio:()=>null}}
 mods['./audience-columns.css']={}
 mods['@/lib/profile-image']=imageHelpers
 mods['@/lib/instagram/profile-weeks']=weekHelpers
 for(const name of ['profile-media','audience-columns','creator-profile','consent-preview']){
  const source=readFileSync('components/ccb/'+name+'.tsx','utf8')
  const code=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText
  const exports={}
  new Function('require','exports',code)(id=>mods[id]??require(id),exports)
  mods['./'+name]=exports
 }
 const {DirectoryAnalytics,DirectoryHighlights}=mods['./consent-preview']
 const {CreatorCard,FullCreatorProfile}=mods['./creator-profile']
 const data=internalInsights({performance:perf()},'profile',now).insights
 const row={participant_id:'unit-creator',name:'Unit',languages:[],metrics:[],insights:data}
 for(const [shell,content] of [[CreatorCard,DirectoryHighlights],[FullCreatorProfile,DirectoryAnalytics]]){
  const html=renderToStaticMarkup(createElement(shell,{row},createElement(content,{data})))
  assert.match(html,/125%/)
  assert.match(html,/paid activity may be included/)
  assert.doesNotMatch(html,/paused|binding|consent|undefined|NaN|previous.*60/i)
 }
 const detail=reviews=>renderToStaticMarkup(createElement(FullCreatorProfile,{row:{...row,reviews}}))
 const review={rating:4,feedback:'Published feedback',completed:'2026-12-10',published:true}
 for(const reviews of [undefined,[],[{...review,published:false}],[{...review,feedback:' '}]]){
  assert.doesNotMatch(detail(reviews),/cp-reviews|Published feedback|Verified collaboration/)
 }
 assert.match(detail([review]),/4 out of 5 stars.*Published feedback.*Verified collaboration/)
 const approved=internalInsights({audience:[distribution]},'profile',now).insights
 const brand=renderToStaticMarkup(createElement(DirectoryAnalytics,{profile:{row:{...row,insights:approved}}}))
 assert.match(brand,/data-leader="true".*City A.*60%.*width:60%/)
 assert.doesNotMatch(brand,/Not reported|cp-reviews/)
 assert.match(brand,/<h4>Gender<\/h4><small>Unavailable<\/small>/)
 assert.equal(brand.match(/class="aud-value"/g)?.length,2)
 const highlights=renderToStaticMarkup(createElement(DirectoryAnalytics,{profile:{row:{...row,insights:undefined,reported:{age:'25-34',country:'IN'}}}}))
 assert.equal(highlights.match(/class="aud-column"/g)?.length,4)
 assert.match(highlights,/Audience breakdowns.*25–34.*India/)
 assert.doesNotMatch(highlights,/aud-value|%|Largest reported groups|No eligible shared measurements/)
 const withdrawn=renderToStaticMarkup(createElement(DirectoryAnalytics,{profile:{row:{...row,insights:undefined,reported:undefined}}}))
 assert.doesNotMatch(withdrawn,/Audience breakdowns|aud-column|25–34|India/)
 // A stale standalone payload must never supply another Creator's profile.
 const nextCreator={...row,participant_id:'other-creator',name:'Other creator',insights:undefined,reported:{country:'GB'}}
 const other=renderToStaticMarkup(createElement(DirectoryAnalytics,{data:approved,profile:{row:nextCreator}}))
 assert.match(other,/Other creator.*United Kingdom/)
 assert.doesNotMatch(other,/City A|City B|aud-value|60%|40%/)
 const refreshed=renderToStaticMarkup(createElement(DirectoryAnalytics,{profile:{row:{...nextCreator,insights:approved}}}))
 assert.match(refreshed,/Other creator.*City A.*60%.*City B.*40%.*United Kingdom/)
 assert.equal(refreshed.match(/aria-label="Audience breakdowns"/g)?.length,1)
 const {AudienceColumns}=mods['./audience-columns']
 const own=renderToStaticMarkup(createElement(AudienceColumns,{owner:true,groups:[
  {dimension:'city',period:'Last 30 days',rows:[...distribution.cells,{label:'Unknown share',share:null}]}
 ]}))
 assert.equal(own.match(/class="aud-column"/g)?.length,4)
 assert.equal(own.match(/Not reported/g)?.length,3)
 assert.doesNotMatch(own,/Unknown share|NaN/)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { engagement,performance,audiencePartition,followerHistory,wilson } from '../lib/creator-evaluation/statistics.ts'
import { contentFeatures } from '../lib/creator-evaluation/content.ts'
import { releaseDetails } from '../lib/creator-evaluation/disclosure.ts'
import { evaluateCreator,prepareEvaluation,benchmark,explainEvaluation } from '../lib/creator-evaluation/model.ts'
import { exampleDirectory,workedEvaluation,exampleDay as day,exampleBrand as brand } from '../lib/creator-evaluation/example.ts'
import { deliveryRates,indexDeliveries } from '../lib/creator-evaluation/delivery.ts'
import { ownedEvaluationRecords } from '../lib/brand-dashboard.ts'
import { comparisonDirectory,buildComparison } from '../lib/creator-comparison/model.ts'
import { discloseMetrics } from '../lib/portfolio-disclosure.ts'
import { initialPortfolio } from '../lib/portfolio-data.ts'
import { initialPortfolioSettings,publishPortfolio } from '../lib/portfolio-projection.ts'
import { currentPortfolio,portfolioOwner } from '../lib/portfolio-consumers.ts'
import { discoveryRows } from '../lib/discovery/projection.ts'
import { dayNumber,isoDay } from '../lib/growth/contracts.ts'
import { prepareContent,analyzeContent } from '../lib/content-intelligence/engine.ts'
import { makeContentScenario } from '../lib/content-intelligence/scenarios.ts'
import { portfolioSources,currentMediaKit } from '../lib/portfolio-consumers.ts'
import { analyzeGrowth } from '../lib/growth/engine.ts'

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6, a+' vs '+b)
const id='b05-example-0'
const model=(directory,date=day)=>evaluateCreator(prepareEvaluation(brand,directory,date),id,brand,date)
const post=(value,i,patch={})=>({id:String(i),account:'a',creator:'c',published:'2026-12-01',observed:'2026-12-08',metric:'views',
  value,ageHours:168,format:'reel',scope:'organic',zone:'UTC',...patch})
test('F01–06,39,50 · authorize and deduplicate fixed-age count units before grouping',()=>{
  const good=[0,2,4].map((v,i)=>post(v,i))
  const dirty=[...good,good[0],post(999,5,{creator:'other'}),post(999,6,{account:'other'}),post(999,7,{ageHours:48}),
    post(999,8,{published:'2026-09-01',observed:'2026-09-08'}),post(99,9,{scope:'unknown'}),post(-1,10),post(8,11),post(9,11)]
  const get=rows=>contentFeatures(rows,'c','a',day)
  assert.deepEqual(get(dirty),get(good))
  assert.deepEqual(get(dirty.reverse()),get(good))
  assert.equal(get(good).content[0].stats.min,0)
  assert.equal(get(good.slice(1)).content.length,0)
  assert.equal(get(Array.from({length:500},(_,i)=>post(i,i))).content[0].stats.median,249.5)
})
test('F07–08,12–17,21–23,49 · robust distribution, additive dependency and sensitivity',()=>{
  const p=performance([4000,5000,6000,7000,100000],true)
  assert.deepEqual([p.n,p.median,p.mean,p.max,p.q1,p.q3],[5,6000,24400,100000,5000,7000])
  const larger=performance([4000,5000,6000,7000,1000000],true)
  assert.equal(larger.median,p.median);assert.equal(larger.mean,204400)
  const v=performance([10,12,14,16,100],true)
  assert.deepEqual([v.median,v.mad,v.iqr,v.unusual],[14,2,4,1]);near(v.relativeMad,2/14)
  // With MAD=2 the positive 3.5 cutoff lies between 24 and 25 for this center.
  assert.equal(performance([10,12,14,16,24],true).unusual,0)
  assert.equal(performance([10,12,14,16,25],true).unusual,1)
  assert.equal(performance([0,0,0,1,100],true).relativeMad,null)
  assert.equal(performance([10,10,10,10,100],true).unusual,null)
  const c=performance([70,20,10],true).contribution
  near(c.top1,.7);near(c.top3,1);near(c.hhi,.54);near(c.effective,1/.54)
  near(performance([1,1,1,1],true).contribution.effective,4)
  near(performance([1,1,1,1],true).contribution.hhi,.25)
  assert.equal(performance([0,0,0],true).contribution,null)
  assert.equal(performance([10,20,30],false).contribution,null)
  assert.equal(performance([10,12],true),null)
})
test('F05,09–11 · rates pair eligible denominators and preserve their definition',()=>{
  const pair=(id,numerator,denominator,definition='interactions/reach')=>({id,numerator,denominator,definition})
  const a=pair('a',10,100), b=pair('b',10,400)
  const r=engagement([a,b,a,pair('c',500,null),pair('d',20,0),pair('a',30,90,'interactions/views')],'interactions/reach')
  assert.deepEqual([r.count,r.mean,r.median,r.weighted,r.numerator,r.denominator],[2,6.25,6.25,4,20,500])
  assert.equal(engagement([pair('s',3,2)],a.definition).weighted,150)
})
test('F18–20 · signed growth uses dated snapshots, exact deduplication, elapsed days and retention',()=>{
  const rows=[0,2,4].map(n=>({date:isoDay(dayNumber(day)-4+n),followers:100+5*n}))
  const a=followerHistory([...rows,rows[0],{date:'2025-12-09',followers:9000}],day)
  assert.deepEqual([a.slope,a.perDay,a.change,a.relative,a.n],[5,5,20,.2,3])
  const minus=followerHistory(rows.map((p,i)=>({...p,followers:120-10*i})),day)
  assert.equal(minus.slope,-5);assert.equal(minus.change,-20)
  assert.equal(followerHistory([rows[0],{...rows[0],followers:999}],day),null)
  const irregular=followerHistory([rows[0],{date:'2026-12-06',followers:105},rows[2]],day)
  assert.equal(irregular.slope,5)
})
test('F24–28 · exclusive marginals, partial unknown mass and niche concentration',()=>{
  const parts=['India','Nepal','Singapore'].map((label,i)=>({label,share:[.7,.2,.1][i]}))
  const whole=audiencePartition(parts,true);near(whole.concentration,.54);near(whole.effective,1/.54);near(whole.dominant,.7)
  const partial=audiencePartition(parts.slice(0,2),false);near(partial.unreported,.1);assert.equal(partial.concentration,null)
  assert.equal(audiencePartition([...parts,{label:' india ',share:0}],true),null)
  assert.equal(audiencePartition(parts.slice(0,2),true),null)
  const niche=audiencePartition([{label:'India',share:1}],true);assert.equal(niche.effective,1);assert.equal(niche.score,undefined)
  const a=workedEvaluation().audience;assert.deepEqual(a.map(r=>r.key),['audienceCountries'])
  assert.equal(a[0].population,'followers');assert.equal(a[0].joint,undefined)
})
test('F29–35 · only the requesting Brand, linked creator and agreed elapsed deadlines count',()=>{
  const deliverable=i=>({id:String(i),collaborationId:'deal',type:'reel',title:'Private title',dueDate:'2026-12-06',mandatory:true,
    requiresApproval:false,requiresPublication:false,state:'completed',completedAt:i<8?'2026-12-06T12:00:00Z':'2026-12-07T12:00:00Z',dependencies:[],plannedIntervals:[],submissionHistory:[]})
  const items=Array.from({length:10},(_,i)=>deliverable(i))
  items.push({...deliverable(10),state:'cancelled',scopeRemoval:{creatorConfirmed:true,brandConfirmed:true}},
    {...deliverable(11),dueDate:'2026-12-12',state:'pending'}, {...deliverable(12),dueDate:'2026-12-10',state:'in-progress'})
  const flow={ownerCreatorId:'creator',brandId:brand,opportunityId:'campaign',sourceKind:'internal',provenance:'accepted-application',version:1,
    lifecycle:'in-progress',scopeConfirmed:true,deliverables:items,history:[]}
  const record={id:'deal',brand,campaignId:'campaign',applicationId:'app',source:'CCB India',workflow:flow}
  const application={id:'app',brand,campaignId:'campaign',creator:'Creator',creatorId:'creator',status:'In progress'}
  const input={brandId:brand,campaigns:[{id:'campaign',brand,title:'Campaign',status:'Active'}],applications:[application],asOfDate:day}
  const run=records=>indexDeliveries(ownedEvaluationRecords({...input,collaborations:records}),brand,day).get('creator')
  const counts=run([record,record,{...record,brand:'foreign'}, {...record,workflow:{...flow,ownerCreatorId:'other'}}])
  assert.deepEqual(counts,{due:10,completed:10,timed:10,onTime:8,reviewed:0,revised:0})
  assert.equal(deliveryRates(counts).interval,null);assert.equal(deliveryRates(counts).punctuality,.8)
  const interval=wilson(8,10);near(interval[0],.49016247);near(interval[1],.94331785);assert.equal(wilson(0,0),null)
  assert.equal(run([{...record,brand:'foreign'}]),undefined)
  assert.equal(deliveryRates({...counts,timed:0,due:0}).punctuality,null)
  assert.equal('creatorCausedFailures' in counts,false)
  const revised=run([{...record,workflow:{...flow,deliverables:[{...items[9],dueDate:'2026-12-08',
    submissionHistory:['changes-requested','changes-requested','approved'].map(state=>({source:'brand-review',state,submittedAt:'2026-12-05T12:00:00Z'}))}]}}])
  assert.deepEqual(revised,{due:1,completed:1,timed:1,onTime:1,reviewed:1,revised:1})
})
test('F36–39,49,52 · directory-level midrank, exact window and single creator contribution',()=>{
  assert.equal(benchmark([2,4,4,8],4,4).percentile,50);assert.equal(benchmark([2,4,4,8],4),null)
  const d=exampleDirectory();const base=model(d)
  const rate=m=>m.measurements.find(r=>r.key==='engagementPerReach')
  assert.equal(rate(base).benchmark.n,12)
  const p=d.get(id);p.portfolio.metrics.push(...p.portfolio.metrics)
  assert.deepEqual(model(d),base)
  assert.deepEqual(model(new Map([...d].reverse())),base)
  for (const key of [...d.keys()].slice(1,4)) {
    const other=d.get(key),r=other.portfolio.metrics.find(r=>r.id==='engagementPerReach')
    r.window={...r.window,days:7}
  }
  assert.equal(rate(model(d)).benchmark,null)
  assert.equal(benchmark(Array(10).fill(4),4,11),null)
})
test('F40–45,48,51–53 · published C14 source through B02 and B05 including current authorization',()=>{
  const owner=portfolioOwner.id, current=new Date(day+'T12:00:00Z')
  const context={account:owner,zone:'UTC',source:'controlled',provenance:'measured'}
  const facts=Array.from({length:8},(_,i)=>{const start=isoDay(dayNumber(day)-7+i);return {...context,metric:'followers',scope:'account',version:1,
    unit:'followers',aggregation:'snapshot',availability:'available',start,end:start,observedAt:start+'T00:00:00Z',value:100+i*5}})
  const policy={...initialPortfolioSettings(owner),selectedSections:['analytics','expertise'],selectedMetrics:['netGrowth'],evaluationGrants:['growthTrend']}
  const publication=publishPortfolio(initialPortfolio,policy,portfolioOwner,[]);assert.ok(publication.ok)
  const get=(profile,rows=facts,accountId=owner,now=current)=>{
    const safe=currentPortfolio({portfolio:profile,collaborations:[],studio:null,analytics:{growth:{accountId,result:analyzeGrowth(rows,context,day,7)}}},'brand-profile',now)
    const date=now.toISOString().slice(0,10)
    const directory=comparisonDirectory(discoveryRows(brand,[],safe,portfolioOwner,date),owner,safe)
    const idx=prepareEvaluation(brand,directory,date)
    return evaluateCreator(idx,owner,brand,date)
  }
  const active=get(publication.value);assert.equal(active.growth.slope,5);assert.equal(active.growth.relative,null)
  assert.equal(active.growth.change,35);assert.match(explainEvaluation(active).join(' '),/5 per day/)
  const hidden={...publication.value,disclosure:{...policy,selectedMetrics:[],evaluationGrants:[]}}
  const empty=get(hidden)
  assert.deepEqual(get({...hidden,privateC18:{score:3}},facts.map(p=>({...p,value:9999}))),empty)
  assert.equal(empty.growth,null);assert.equal(empty.measurements.length,0);assert.equal(get({...publication.value,published:false}),null)
  assert.equal(get(publication.value,facts,'other').growth,null)
  assert.equal(get(publication.value,facts,owner,new Date('2027-03-01T12:00:00Z')).growth,null)
  assert.deepEqual(get(JSON.parse(JSON.stringify(hidden))),empty)
  const noGrant=get({...publication.value,disclosure:{...policy,evaluationGrants:[]}})
  assert.equal(noGrant.growth,null);assert.equal(noGrant.measurements[0].value,35)
  assert.equal(get({...publication.value,publishedSnapshot:{...publication.value.publishedSnapshot,evaluationGrants:[]}}).growth,null)
  assert.equal('qualityScore' in active,false)
})
test('F41–43,52 · only current selected media and account enter Brand-specific detail',()=>{
  const dir=exampleDirectory(1), p=dir.get(id), safe={...p.portfolio,handle:p.row.handle,sections:['analytics']}
  const grants=['postEngagement']
  const state={published:true,publishedSnapshot:{ownerId:id,handle:p.row.handle,evaluationGrants:grants},disclosure:{ownerId:id,evaluationGrants:grants}}
  const cohort=p.portfolio.content.map((c,i)=>({id:c.id,format:'reel',observed:true,ageHours:168,published:Date.parse(c.publishedOn),collected:Date.parse(c.publishedOn)+604800000,views:c.value,reach:100+i,interactions:20+i}))
  const source={account:id,status:'available',provenance:'measured',options:{basis:168},zone:'Asia/Kolkata',scope:'organic',cohort}
  const release=(s=state,f=source,proj=safe)=>releaseDetails(s,proj,id,day,{content:f})
  const before=release();assert.equal(before.posts.length,10)
  assert.deepEqual(release(state,{...source,cohort:[...cohort,{...cohort[0],id:'hidden',reach:999999}]}),before)
  assert.equal(release(state,{...source,account:'foreign'}),undefined)
  assert.equal(release({...state,disclosure:{ownerId:id,evaluationGrants:[]}}),undefined)
  assert.equal(release(state,source,{...safe,metrics:[]}),undefined)
  assert.equal(release(state,{...source,options:{basis:'lifetime'}}),undefined)
  assert.equal(release(state,source,{...safe,content:[]}),undefined)
})
test('F46–48,50,53–54 · isolated example and descriptive evidence do not alter existing workflows',()=>{
  const d=exampleDirectory(), refs=[...d.keys()].slice(0,2)
  const before=buildComparison(d,refs,day)
  const m=workedEvaluation()
  near(m.delivery.interval[0],.49016247);assert.equal(m.pairs[0].rates.weighted,4)
  assert.equal(m.content.find(c=>c.metric==='views').stats.mean,24400)
  assert.ok(explainEvaluation(m).some(s=>s.includes('6,000 across 5 selected reel posts')))
  assert.deepEqual(buildComparison(d,refs,day),before)
  const idx=prepareEvaluation(brand,d,day)
  assert.equal(evaluateCreator(idx,id,'wrong',day),null);assert.equal(evaluateCreator(idx,id,brand,'2026-12-10'),null)
  assert.deepEqual(evaluateCreator(idx,id,brand,day),model(d))
  assert.equal(JSON.stringify(m).includes('qualityScore'),false)
})
test('C04 fixed-age observations enter evaluation only through currently shared selected work',()=>{
  const asOf='2026-12-06', now=new Date(asOf+'T12:00:00Z'), owner=portfolioOwner.id
  const seed=makeContentScenario('Balanced content performance')
  const bind=r=>({...r,account:owner,provenance:'measured'})
  const input={...bind(seed),metadata:seed.metadata.map(bind),observations:seed.observations.map(bind)}
  const content=analyzeContent(prepareContent(input,asOf),{period:30,basis:168,scope:'organic'})
  const sources=portfolioSources([],null,now,{content})
  const ids=sources.content.map(c=>c.id)
  const policy={...initialPortfolioSettings(owner),selectedSections:['projects','analytics','expertise'],
    selectedMetrics:['contentViews'],selectedContentIds:ids,evaluationGrants:['postEngagement']}
  const publication=publishPortfolio(initialPortfolio,policy,portfolioOwner,sources.content)
  assert.ok(publication.ok)
  const state={portfolio:publication.value,collaborations:[],studio:null,analytics:{content}}
  const safe=currentPortfolio(state,'brand-profile',now)
  const directory=comparisonDirectory(discoveryRows(brand,[],safe,portfolioOwner,asOf),owner,safe)
  const m=evaluateCreator(prepareEvaluation(brand,directory,asOf),owner,brand,asOf)
  assert.ok(m.pairs.length>0);assert.ok(m.content.some(c=>c.metric==='views'));assert.ok(m.content.some(c=>c.metric==='reach'))
  for(const surface of ['media-kit','portfolio']) assert.equal(currentPortfolio(state,surface,now).evaluationDetail,undefined)
  assert.equal(currentMediaKit(state,now).evaluationDetail,undefined)
  const revoked=currentPortfolio({...state,portfolio:{...state.portfolio,disclosure:{...policy,selectedContentIds:[]}}},'brand-profile',now)
  assert.equal(revoked.evaluationDetail,undefined);assert.equal(revoked.metrics.length,0)
})

test('Released additive interaction components share a period and disclose only their own composition',()=>{
  const d=exampleDirectory(1),p=d.get(id)
  const evidence=['likes','comments'].map((metric,i)=>({metric,accountId:id,observedOn:'2026-12-08',windowStart:'2026-11-09',
    windowEndExclusive:day,windowDays:30,provenance:'measured',scope:'organic',zone:'UTC',value:i===0?80:20}))
  const release=selected=>discloseMetrics({ownerId:id,viewerRole:'brand',surface:'brand-profile',published:true,asOf:day,selected,evidence})
  p.portfolio.metrics=release(['likes','comments'])
  assert.deepEqual(model(d).composition[0].parts.map(p=>p.share).sort(),[.2,.8])
  p.portfolio.metrics=release(['likes']);assert.deepEqual(model(d).composition,[])
})


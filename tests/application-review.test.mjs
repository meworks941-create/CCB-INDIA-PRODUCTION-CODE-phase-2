import assert from 'node:assert/strict'
import test from 'node:test'
import {addCreatorApplication,allowedApplicationTransitions,creatorApplicationView} from '../lib/opportunity-applications.ts'
import {restoreApplicationRecords} from '../lib/opportunity-persistence.ts'
import {projectBrandDashboard} from '../lib/brand-dashboard.ts'
import {comparisonIds} from '../lib/creator-comparison/selection.ts'
import {prepareEvaluation,evaluateCreator} from '../lib/creator-evaluation/model.ts'
import {prepareDirectory,prepareOffers,planningSpec} from '../lib/planning/prepare.ts'
import {solve} from '../lib/planning/solver.ts'
import {applyReviewedDecision,applicantMatches,declaredFee,filterApplicants,joinApplicants,revalidatePlan,reviewIndex,reviewRevision,summarizeApplications,validateDecision} from '../lib/application-review.ts'

const brand='FinEdge India', day='2026-12-10'
const campaign={id:'b09',title:'Application review fixture',brand,category:'Finance',city:'Mumbai',description:'Controlled planning fixture',objective:'Awareness',status:'Open',budget:40000,creators:4,deadline:'2026-12-12',
  startDate:'2026-12-13',endDate:'2026-12-20',timezone:'Asia/Kolkata',requiredFormats:['Reel'],
  deliverableRequirements:[{id:'reel',format:'reel',quantityPerCreator:2}],revision:3,requirementsRevision:2}
const app=(id,status='Shortlisted',rate=10000,extra={})=>({id,campaignId:campaign.id,campaign:campaign.title,brand,creatorId:id,creator:'Creator '+id,rate,status,...extra})
const published={handle:'@a',categories:['Finance'],metrics:[]}
const profile=(id,options={})=>({row:{id,name:'Creator '+id,handle:'@'+id,source:id==='a'?'published':'sample',description:'',fields:{category:['Finance'],skill:[],service:['Reel'],language:['Hindi'],location:[],availability:[]},values:{},audience:{},...options.row},
  portfolio:id==='a'?{metrics:[]}:null,commercial:options.commercial,...options.extra})
const directory=(...ids)=>new Map(ids.map(id=>[id,profile(id)]))
const toRequest=(c,targets,next='Accepted')=>({campaignId:c.id,revision:reviewRevision(c),targets:targets.map(({id,status,rate})=>({id,status,rate})),next})
const validate=(applications,targets,extra={},next='Accepted')=>{
  const c=extra.campaign??campaign
  return validateDecision({brand,campaigns:[c],applications,day,directory:directory(...applications.map(row=>row.creatorId)),published,...extra},toRequest(c,targets,next))
}
const quote=(c=campaign)=>({quote:{amount:5000,currency:'INR',unit:'per-reel',confirmed:true},capacity:{state:'confirmed',start:c.startDate,end:c.endDate,zone:c.timezone}})

test('F01–04 ownership, ambiguous identities, canonical duplicate application rules and ownership projections',()=>{
  const own=app('a'), foreign=app('b','Shortlisted',10000,{brand:'UrbanLeaf Studio'})
  assert.deepEqual(reviewIndex(brand,[campaign],[own,foreign]).byCampaign.get(campaign.id).map(row=>row.id),['a'])
  assert.equal(reviewIndex('UrbanLeaf Studio',[campaign],[own]).byCampaign.size,0)
  assert.equal(validate([own],[own],{brand:'UrbanLeaf Studio'}).ok,false)
  assert.equal(validate([own,{...own,brand:'UrbanLeaf Studio'}],[own]).ok,false)
  assert.equal(reviewIndex(brand,[campaign,{...campaign,brand:'UrbanLeaf Studio'}],[own]).owned.length,0)
  const input={campaigns:[campaign,{...campaign,id:'different'}],applications:[],campaignId:campaign.id,creator:{id:'owner',name:'Applicant'},proposedFee:10000,today:day,submittedAt:day+'T09:00:00Z'}
  const created=addCreatorApplication(input)
  assert.equal(created.status,'added')
  assert.equal(created.application.submittedRequirementsRevision,2)
  assert.equal(addCreatorApplication({...input,applications:created.applications}).status,'duplicate')
  assert.equal(addCreatorApplication({...input,campaignId:'different',applications:created.applications}).status,'added')
})

test('F05–09 canonical transitions, actor permissions, stale revisions, dependent records and retries',()=>{
  const pending=app('a','Under review'), shortlisted={...pending,status:'Shortlisted'}, withdrawn={...pending,status:'Withdrawn'}
  assert.equal(validate([pending],[pending],{},'Shortlisted').ok,true)
  assert.equal(validate([pending],[pending]).ok,false)
  assert.deepEqual(allowedApplicationTransitions('creator','Shortlisted'),['Withdrawn'])
  assert.deepEqual(allowedApplicationTransitions('brand','Withdrawn'),[])
  assert.equal(validate([withdrawn],[withdrawn]).ok,false)
  assert.equal(validate([shortlisted],[shortlisted],{linkedApplicationIds:new Set(['a'])}).ok,false)
  const accepted={...shortlisted,status:'Accepted'}
  const retry=validate([accepted],[shortlisted]);assert.equal(retry.ok,true);assert.deepEqual(retry.targets,[])
  const request=toRequest(campaign,[shortlisted])
  assert.equal(validateDecision({brand,campaigns:[{...campaign,requirementsRevision:3}],applications:[shortlisted],day,directory:directory('a'),published},request).ok,false)
  assert.equal(validate([shortlisted],[shortlisted],{campaign:{...campaign,status:'Cancelled'}}).ok,false)
})

test('F10–15 and F37–40 shared matching, B04 limit, current B05 evidence and private-data noninterference',()=>{
  const rows=[app('a'),app('b'),app('c')]
  const c={...campaign,opportunityCriteria:{languages:{required:['Hindi']}}}
  const dir=directory('a','b','c','d','e')
  dir.set('b',profile('b',{row:{fields:{...dir.get('b').row.fields,language:['French']}}}))
  dir.set('c',profile('c',{row:{fields:{...dir.get('c').row.fields,language:[]}}}))
  const match=(profiles,release=published)=>applicantMatches(c,rows,profiles,prepareDirectory(profiles,release,day),day)
  const original=match(dir)
  assert.equal(original.byCreator.get('b').match.checks.find(check=>check.key==='language').status,'FAIL')
  assert.equal(original.byCreator.get('c').match.checks.find(check=>check.key==='language').status,'UNKNOWN')
  assert.notEqual(original.byCreator.get('c').match.group,'excluded')
  dir.set('a',{...dir.get('a'),privateC18:[99],unsharedAnalytics:{views:1000000}})
  assert.deepEqual(match(dir),original)
  assert.equal(match(dir,null).byCreator.has('a'),false)
  assert.equal(reviewIndex(brand,[campaign],rows).byCampaign.get(campaign.id).length,3)
  assert.equal(comparisonIds([...dir.keys()],dir).length,4)
  const evaluation=prepareEvaluation(brand,dir,day)
  assert.ok(evaluateCreator(evaluation,'a',brand,day))
  assert.equal(evaluateCreator(evaluation,'missing',brand,day),null)
})

test('F16–22, F26–30 slots, exact aggregate budgets, missing and incompatible prices and atomic batch validation',()=>{
  const accepted=app('a','Accepted',5000),agreed=app('d','In progress',15000)
  const candidates=[app('b'),app('c'),app('e')]
  const rows=[accepted,agreed,...candidates,app('f','Under review')]
  const result=summarizeApplications(rows,4)
  assert.equal(result.remaining,2)
  assert.equal(result.committed,1500000)
  assert.equal(validate(rows,candidates).ok,false)
  const boundary=validate(rows,candidates.slice(0,2))
  assert.equal(boundary.ok,true);assert.equal(boundary.confirmationRequired,true)
  const updated=applyReviewedDecision(rows,boundary,'Accepted',day+'T09:00:00Z')
  assert.equal(updated.filter(row=>row.status==='Accepted').length,3)
  assert.equal(updated[2].stageHistory.at(-1).requirementsRevision,2)
  const replay=validate(updated,candidates.slice(0,2))
  assert.equal(applyReviewedDecision(updated,replay,'Accepted',day+'T10:00:00Z'),updated)
  assert.equal(validate(rows,candidates.slice(0,2),{campaign:{...campaign,totalBudget:{currency:'INR',minorUnits:3999999}}}).ok,false)
  assert.equal(validate(rows,candidates.slice(0,2),{campaign:{...campaign,totalBudget:{currency:'USD',minorUnits:4000000}}}).ok,false)
  assert.equal(validate(rows,[candidates[0],candidates[0]]).ok,false)
  assert.equal(validate([...rows,app('collision','Shortlisted',10000,{creatorId:'a'})],[candidates[0]]).ok,false)
  assert.equal(declaredFee(app('z','Shortlisted',0)),null)
  assert.equal(validate([app('z','Shortlisted',0)],[app('z','Shortlisted',0)]).confirmationRequired,true)
  const confirmed=directory('b','c')
  for(const id of confirmed.keys())confirmed.set(id,profile(id,{commercial:quote()}))
  assert.equal(validate(candidates,candidates.slice(0,2),{directory:confirmed}).confirmationRequired,false)
  confirmed.set('b',profile('b',{commercial:{...quote(),quote:{...quote().quote,currency:'USD'}}}))
  assert.equal(validate(candidates,candidates.slice(0,2),{directory:confirmed}).ok,false)
  assert.equal(rows[2].status,'Shortlisted')
})

test('F23–25 live B08 plan references are rechecked by original scope, document identity, terms and evidence',()=>{
  const c={...campaign,creators:1}
  const d=new Map([['a',profile('a',{commercial:quote()})]])
  const pool=prepareDirectory(d,published,day)
  const spec=planningSpec(c,brand,day,'explicit')
  const {offers}=prepareOffers(c,spec,d,pool,new Set(['a']),day)
  const result=solve(spec,offers,'economy')
  assert.equal(result.status,'OPTIMAL')
  const reference={spec,objective:'economy',plan:result.plan,explicit:['a'],status:result.status}
  const check=(campaign=c,ref=reference,p=pool)=>revalidatePlan(ref,campaign,brand,day,d,p,[])
  assert.equal(check().length,1)
  assert.equal(check({...c,budget:39999}),null)
  assert.equal(check({...c,requirementsRevision:3}),null)
  assert.equal(check(c,{...reference,explicit:[]}),null)
  assert.equal(check(c,reference,prepareDirectory(d,null,day)),null)
  assert.equal(check(c,{...reference,plan:{...reference.plan,cost:1}}),null)
  assert.equal(check(c,{...reference,spec:{...reference.spec,owner:'fictional-studio'}}),null)
  assert.equal(app('a').status,'Shortlisted')
})

test('F18, F31–36 indexed normalization, stable sorting, zero, dashboard consistency and observed rate',()=>{
  const rows=Array.from({length:20},(_,i)=>app('n'+i,i<5?'Accepted':'Under review'))
  const dir=directory(...rows.map(row=>row.creatorId))
  const n1=dir.get('n1')
  dir.set('n1',{...n1,row:{...n1.row,source:'published',values:{followers:0}},portfolio:{metrics:[{id:'followers',value:0,observedOn:day}]}})
  const matching=applicantMatches(campaign,rows,dir,prepareDirectory(dir,{...published,handle:'@n1'},day),day)
  const joined=joinApplicants(rows,dir,matching,day)
  assert.equal(filterApplicants(joinApplicants(rows,dir,matching,'2027-04-01'),{minimumFollowers:0,sort:'followers'}).length,0)
  const revoked=new Map(dir);revoked.set('n1',{...dir.get('n1'),portfolio:{metrics:[]}})
  assert.equal(filterApplicants(joinApplicants(rows,revoked,matching,day),{minimumFollowers:0,sort:'followers'}).length,0)
  assert.equal(filterApplicants(joined,{query:' CREATOR   N1 ',sort:'recent'})[0].application.id,'n1')
  assert.equal(filterApplicants(joined,{minimumFollowers:0,sort:'followers'}).length,1)
  assert.equal(filterApplicants(joined,{minimumFollowers:1,sort:'followers'}).length,0)
  assert.deepEqual(filterApplicants(joined,{sort:'recent'}),filterApplicants([...joined].reverse(),{sort:'recent'}))
  const summary=summarizeApplications(rows,5)
  assert.equal(summary.selectionRate,.25)
  const dashboard=projectBrandDashboard({brandId:brand,campaigns:[campaign],applications:rows,savedCreatorIds:['never-applied'],knownCreatorIds:['never-applied'],asOfDate:day})
  assert.equal(dashboard.summary.receivedApplications.value,summary.received)
})

test('F41–48 allowlisted Creator serialization, reload, stale records and large pools',()=>{
  const withdrawn=app('a','Withdrawn',10000,{submittedRequirementsRevision:2,privateBudget:10000,privateRank:900,
    stageHistory:[{status:'Withdrawn',at:'2026-12-10T09:00:00Z',note:'internal note',requirementsRevision:2}]})
  const restored=restoreApplicationRecords([withdrawn])
  assert.equal(restored[0].submittedRequirementsRevision,2)
  assert.equal(restored[0].stageHistory[0].requirementsRevision,2)
  const visible=creatorApplicationView([withdrawn,app('b')],'a')
  assert.equal(visible.length,1)
  assert.equal(visible[0].status,'Withdrawn')
  assert.doesNotMatch(JSON.stringify(visible),/internal note|privateBudget|privateRank|requirementsRevision/)
  const many=Array.from({length:10000},(_,i)=>app('a'+i,'Under review'))
  const index=reviewIndex(brand,[campaign],many)
  assert.equal(summarizeApplications(index.byCampaign.get(campaign.id),4).received,10000)
  assert.equal(reviewIndex('UrbanLeaf Studio',[campaign],many).byCampaign.size,0)
})

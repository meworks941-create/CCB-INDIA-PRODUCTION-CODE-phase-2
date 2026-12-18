import assert from 'node:assert/strict'
import test from 'node:test'
import { RelationshipIndex } from '../lib/connections/model.ts'
import { brandCreatorProfile, displayPortfolio, ownerBrandPreview } from '../lib/connections/projection.ts'
import { mutateRelationship, commercialAllowed, localAuthority, readRelationships } from '../lib/connections/local.ts'
import { readBrandPreview } from '../lib/connections/preview-browser.ts'
import { initialPortfolio } from '../lib/portfolio-data.ts'
import { initialPortfolioSettings, publishPortfolio } from '../lib/portfolio-projection.ts'
import { portfolioOwner } from '../lib/portfolio-consumers.ts'
import { analyzeGrowth } from '../lib/growth/engine.ts'
import { dayNumber, isoDay } from '../lib/growth/contracts.ts'
import { actorKey } from '../lib/trust-access/browser.ts'
import { LocalMessaging } from '../lib/messaging/local.ts'
import { conversationId } from '../lib/messaging/model.ts'
import { authorizedReviews, ownerPreviewReputation, reviewKey } from '../lib/reputation/local.ts'
import { ModerationIndex } from '../lib/moderation/model.ts'
import { moderationKey } from '../lib/moderation/storage.ts'
import { participantReports } from '../lib/moderation/local.ts'
import { executionFixture, step, submitUnit, reviewUnit } from './fixtures/execution.mjs'

const day='2026-12-10', now=new Date(day+'T12:00:00Z')
const creator={user:'demo-creator',side:'creator',participant:portfolioOwner.id}
const brand={user:'demo-finedge',side:'brand',participant:'brand-demo-finedge-india'}
const pair={creator:creator.participant,org:brand.participant}
const authority={actor:(user,side,participant)=>[creator,brand].some(a=>a.user===user&&a.side===side&&a.participant===participant),
  creator:id=>id===creator.participant,organization:id=>id===brand.participant}
const action=(index,actor,kind)=>{
  const {revision,attempt}=index.get(pair)
  index.apply(authority,actor,pair,{action:kind,operation:'e06-'+revision,revision,attempt},now.toISOString())
}
const profile=(settings={},data={})=>{
  const policy={...initialPortfolioSettings(portfolioOwner.id),selectedSections:['about','expertise','analytics'],...settings}
  const result=publishPortfolio({...initialPortfolio,...data},policy,portfolioOwner,[])
  assert.ok(result.ok)
  return result.value
}
const source=(portfolio, analytics)=>({portfolio, studio:null, collaborations:[],analytics})
const view=(index,input)=>brandCreatorProfile({actor:brand,auth:authority,index},input,now)
const preview=(mode,input,auth=authority)=>ownerBrandPreview(creator,auth,creator.participant,mode,input,now)

test('F01–16,36 · typed hypothetical profile parity across real E02 states',()=>{
  const input=source(profile()), links=new RelationshipIndex()
  let actual=view(links,input), hypothetical=preview('not-connected',input)
  assert.deepEqual(hypothetical,{access:actual.access,portfolio:displayPortfolio(actual.portfolio)})
  action(links,brand,'request');action(links,creator,'accept')
  actual=view(links,input);hypothetical=preview('connected',input)
  assert.deepEqual(hypothetical,{access:actual.access,portfolio:displayPortfolio(actual.portfolio)})
  assert.equal(hypothetical.access,'connected')
  assert.equal(Object.hasOwn(hypothetical,'actor'),false)
  assert.equal(Object.hasOwn(hypothetical,'org'),false)
  assert.notEqual(links.get(pair).connectedAt,null)
  action(links,brand,'block')
  assert.equal(view(links,input),null)
  assert.deepEqual(preview('connected',input),hypothetical)
  for(const [actor,id,auth,mode] of [
    [creator,'creator-2',authority,'connected'],[brand,creator.participant,authority,'connected'],
    [creator,'',authority,'connected'],[creator,creator.participant,{...authority,actor:()=>false},'connected'],
    [creator,creator.participant,{...authority,social:()=>false},'connected'],[creator,creator.participant,authority,'unknown']]){
    assert.equal(ownerBrandPreview(actor,auth,id,mode,input,now),null)
  }
  const edited=source(profile({}, {name:'Published professional name'}))
  assert.equal(preview('connected',edited).portfolio.name,'Published professional name')
  assert.equal(view(new RelationshipIndex(),edited).portfolio.name,'Published professional name')
  assert.equal(preview('connected',source({...input.portfolio,published:false})),null)
  assert.equal(preview('connected',input).portfolio.metrics.length,0)
  assert.equal(links.entries.length,3)
})

test('F15,17–28,46–48,51–52 · same C14 grant, zero, revocation and dependency behavior',()=>{
  const factContext={account:creator.participant,zone:'UTC',source:'fixture',provenance:'measured'}
  const facts=Array.from({length:8},(_,i)=>{
    const date=isoDay(dayNumber(day)-7+i)
    return {...factContext,metric:'followers',scope:'account',version:1,unit:'followers',aggregation:'snapshot',
      availability:'available',start:date,end:date,observedAt:date+'T00:00:00Z',value:100}
  })
  const growth={accountId:creator.participant,result:analyzeGrowth(facts,factContext,day,7)}
  const published=profile({ selectedMetrics:['netGrowth'],evaluationGrants:['growthTrend'] },{
    email:'private-contact@example.test',privateGrowth:'private-growth',privateExperiments:'private-experiments',
    privateMessages:'private-thread',privateRecommendations:'private-recommendations', privateDiagnostics:'private-diagnostics',
  })
  const src=source(published,{growth})
  const visible=preview('not-connected',src)
  assert.equal(visible.portfolio.metrics.find(value=>value.id==='netGrowth').value,0)
  assert.equal(visible.portfolio.metrics.some(value=>value.id==='followers'),false)
  assert.deepEqual(visible.portfolio,preview('connected',src).portfolio)
  const links=new RelationshipIndex()
  assert.equal(view(links,src).portfolio.evaluationDetail.growth.change,0)
  const revoked=source({...published,disclosure:{...published.disclosure,selectedMetrics:[]}},{growth})
  assert.equal(preview('connected',revoked).portfolio.metrics.length,0)
  assert.equal(view(links,revoked).portfolio.evaluationDetail,undefined)
  assert.deepEqual(visible.portfolio,displayPortfolio(view(links,src).portfolio))
  const serialized=JSON.stringify(visible)
  for(const secret of ['private-contact','private-growth','private-experiments','private-thread','private-recommendations','private-diagnostics','evaluationDetail','publishedSnapshot','disclosure'])
    assert.equal(serialized.includes(secret),false)
  assert.equal(preview('not-connected',source(published,{growth:{...growth,accountId:'unrelated'}})).portfolio.metrics.length,0)
})

test('F05–08,29–45,49–50,53–55 · fresh browser session, E04/E05 parity and blocked Brand mutations',async()=>{
  const data=new Map(), sessions=new Map()
  const store=map=>({getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)})
  const window=new EventTarget();window.localStorage=store(data)
  const originals=Object.getOwnPropertyDescriptors(globalThis)
  for(const [key,value] of Object.entries({window,localStorage:window.localStorage,sessionStorage:store(sessions),navigator:{locks:{request:async(_,work)=>work()}}}))
    Object.defineProperty(globalThis,key,{configurable:true,value})
  const completed=id=>step(reviewUnit(submitUnit(step(executionFixture({id,single:true}),{kind:'start'},'start'),0),0),{kind:'finish'},'finish')
  const a=completed('e06-reputation'), b=completed('e06-pending')
  data.set('ccb-india-demo-v1',JSON.stringify({campaigns:[a.campaign,b.campaign],applications:[a.application,b.application],professional:{deals:[a.record,b.record]}}))
  const links=new RelationshipIndex()
  action(links,brand,'request');action(links,creator,'accept')
  data.set('ccb:relationships:v1',JSON.stringify({version:1,entries:links.entries}))
  const scope=party=>({side:party.side,id:party.participant})
  const key=JSON.stringify([a.record.id,'brand'])
  const mod=new ModerationIndex()
  let counter=0
  const restriction=(kind,id,expected,extra={})=>mod.change({reviewer:'fixture-reviewer'},{kind,id,actor:'fixture-reviewer',expected,
    operation:'decision-'+ ++counter,at:now.valueOf(),reason:'Controlled reviewer finding',notice:'Applicable notice',...extra})
  const report=(id,target,evidence)=>mod.submit({kind:'submit',id,operation:'submit-'+id,reporter:brand,target,proof:{party:scope(creator),evidence},
    category:'privacy',explanation:'Controlled incident',at:now.valueOf()})
  const beforeReviews=clock=>authorizedReviews(brand,clock).read().profile(scope(creator),1)
  const input=source(profile())
  try {
    sessions.set(actorKey,brand.user)
    assert.equal(readBrandPreview(creator,'connected',input,now),null)
    await authorizedReviews(brand,()=>now.valueOf()).submit(a.record.id,{rating:5,text:'Published professional feedback',operation:'e06-rating'})
    await authorizedReviews(brand,()=>now.valueOf()).submit(b.record.id,{rating:1,text:'Confidential pending feedback',operation:'e06-pending'})
    sessions.set(actorKey,creator.user)
    await authorizedReviews(creator,()=>now.valueOf()).submit(a.record.id,{rating:4,text:'Valid reciprocal review',operation:'e06-reciprocal'})
    const snapshot=JSON.stringify([...data])
    const owned=readBrandPreview(creator,'connected',input,now)
    const reputation=ownerPreviewReputation(creator,creator.participant,1,now.valueOf())
    assert.ok(owned)
    assert.equal(reputation.summary.average,5)
    assert.equal(reputation.summary.count,1)
    assert.equal(JSON.stringify(reputation).includes('Confidential pending feedback'),false)
    assert.equal(JSON.stringify([...data]),snapshot)
    await assert.rejects(()=>mutateRelationship(brand,pair,{action:'remove',revision:2,attempt:'e06-0',operation:'preview-act'}))
    await assert.rejects(()=>new LocalMessaging(brand).send(conversationId(pair),{operation:'preview',text:'Denied',connectionRevision:2}))
    await assert.rejects(()=>participantReports(brand).submit({operation:'preview-report',target:{kind:'profile',party:scope(creator)},category:'privacy',explanation:'Denied'}))
    await assert.rejects(()=>authorizedReviews(brand).submit(a.record.id,{rating:1,text:'Denied',operation:'preview-review'}))
    assert.equal(commercialAllowed('brand',creator.participant,'FinEdge India'),false)
    assert.equal(JSON.stringify([...data]),snapshot)
    sessions.set(actorKey,brand.user)
    assert.deepEqual(beforeReviews(()=>now.valueOf()),reputation)
    sessions.set(actorKey,creator.user)
    // The author is Brand. This fixture uses the Creator subject as reporting party.
    mod.submit({kind:'submit',id:'R-REVIEW',operation:'review-report',reporter:creator,target:{kind:'review',review:key},
      proof:{party:scope(brand),evidence:[{kind:'review',reference:key,fact:'Published review'}]},
      category:'inappropriate',explanation:'Controlled incident',at:now.valueOf()})
    restriction('start','R-REVIEW',1);restriction('restrict-review','R-REVIEW',2)
    data.set(moderationKey,mod.encode())
    assert.equal(ownerPreviewReputation(creator,creator.participant,1,now.valueOf()).summary.count,0)
    sessions.set(actorKey,brand.user)
    assert.equal(beforeReviews(()=>now.valueOf()).summary.count,0)
    restriction('reverse','R-REVIEW',3,{restriction:'decision-2'})
    report('R-PROFILE',{kind:'profile',party:scope(creator)},[{kind:'profile',reference:creator.participant,fact:'Canonical profile'}])
    restriction('start','R-PROFILE',1);restriction('restrict-social','R-PROFILE',2)
    data.set(moderationKey,mod.encode())
    assert.equal(brandCreatorProfile({actor:brand,auth:localAuthority(),index:readRelationships()},input,now),null)
    sessions.set(actorKey,creator.user)
    assert.equal(readBrandPreview(creator,'connected',input,now),null)
    assert.equal(ownerPreviewReputation(creator,creator.participant,1,now.valueOf()),null)
    restriction('reverse','R-PROFILE',3,{restriction:'decision-5'})
    data.set(moderationKey,mod.encode())
    assert.deepEqual(readBrandPreview(creator,'connected',input,now),owned)
    assert.deepEqual(ownerPreviewReputation(creator,creator.participant,1,now.valueOf()),reputation)
    assert.equal(data.get(reviewKey),new Map(JSON.parse(snapshot)).get(reviewKey))
    sessions.delete(actorKey)
    assert.equal(readBrandPreview(creator,'connected',input,now),null)
    assert.equal(ownerPreviewReputation(creator,creator.participant,1,now.valueOf()),null)
  } finally {
    for(const key of ['window','localStorage','sessionStorage','navigator'])if(originals[key])Object.defineProperty(globalThis,key,originals[key]);else delete globalThis[key]
  }
})

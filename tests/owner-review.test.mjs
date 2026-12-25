import {allocate,campaignFixturePolicy} from '../lib/campaign-payments/policy.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import ts from 'typescript'
import {displayDate} from '../lib/foundation/display-date.ts'
import {offerStatus,cityLabel,cityEvidence} from '../lib/foundation/review-display.ts'
import {sharingStatus} from '../lib/portfolio-sharing-controls.ts'
import {personalEvidence} from '../lib/trends/evidence.ts'
import {rank} from '../lib/trends/rank.ts'
import * as input from '../lib/foundation/social-input.ts'
import * as canonical from '../lib/campaigns/canonical-input.ts'
import * as access from '../lib/foundation/access.ts'
import * as jsx from 'react/jsx-runtime'

test('Civil dates are independent of offset. Events follow the intended zone at midnight',()=>{
 assert.equal(displayDate('2027-01-06','America/Los_Angeles'),'6 Jan 2027')
 assert.equal(displayDate('2027-01-05T18:29:59Z'),'5 Jan 2027')
 assert.equal(displayDate('2027-01-05T18:30:00Z'),'6 Jan 2027')
 assert.equal(displayDate('2027-01-06T00:30:00+05:30','UTC'),'5 Jan 2027')
 for(const ambiguous of ['06/01/2027','2027-02-29','2027-01-05T21:00:00'])assert.equal(displayDate(ambiguous),'—')
})
test('Superseded offers cannot inherit a signed agreement. Pending and completed states use the current version',()=>{
 const offer={id:'b',version:2,proposer:{role:'brand'}}
 const n={acceptances:[{offerId:'a',actor:{role:'creator'}},{offerId:'b',actor:{role:'brand'}}]}
 assert.match(offerStatus(offer,n,'brand'),/waiting/)
 assert.match(offerStatus(offer,n,'creator'),/needed/)
 n.acceptances.push({offerId:'b',actor:{role:'creator'}})
 assert.match(offerStatus(offer,n,'creator'),/Both/)
 assert.match(offerStatus(offer,{...n,agreement:{offerVersion:3}},'creator'),/Superseded/)
 assert.match(offerStatus(offer,{...n,acceptances:[],agreement:{offerVersion:2}},'creator','completed'),/Both/)
})
test('City evidence keeps known thresholds and preserves meaningful Unicode',()=>{
 for(const name of ['Delhi · remote','హైదరాబాద్','São Paulo','Ângela'])assert.equal(cityLabel('city: '+name),name)
 const a={partial:false,share:.02,count:20}
 assert.equal(cityEvidence(a),true)
 for(const patch of [{partial:true},{count:19},{share:.0199},{share:null}])assert.equal(cityEvidence({...a,...patch}),false)
})
test('All four effective combinations distinguish saved choices, unavailable reads and verified absence',()=>{
 for(const performance of [true,false])for(const audience of [true,false]){
  const effective={performance,audience}
  const data={effective,proposed:{performance:true,audience:true},authorized:effective}
  for(const k of ['performance','audience']){
   assert.equal(sharingStatus({...data,available:effective},k),effective[k]?'Sharing on':'Saved · private')
   if(effective[k]){
    assert.match(sharingStatus({...data,available:null},k),/check unavailable/)
    assert.match(sharingStatus({...data,available:{[k]:false}},k),/No eligible data/)
   }
  }
 }
})

test('Records-only agreements retain the whole amount and cannot reserve an order',async()=>{
 for(const amount of [1,5,52500,2000000]){
  const a=allocate(amount,campaignFixturePolicy)
  assert.deepEqual([a.creator,a.payerTotal,a.commission],[amount,amount,0])
 }
 const api=isolated('app/finance/actions.ts',{
  '@/lib/finance/access':{internalRuntime:()=>true},
  '@/lib/instagram/access':{accessFor:async()=>({kind:'brand'}),permits:()=>true}
 })
 const args={id:randomUUID(),revision:1,accepted:true,operation:randomUUID()}
 const workspace=randomUUID()
 assert.equal((await api.financeCommand(workspace,{...args,action:'order'})).ok,false)
 assert.equal(api.calls.length,0)
 assert.equal((await api.financeCommand(workspace,{...args,action:'dispute',reason:'other'})).ok,true)
 assert.equal(api.calls.length,1)
})

test('Content Analytics gates the actual comparison headline on comparable measured posts',async()=>{
 const modules={}
 for(const name of ['attention','contracts','engine','insights','patterns','performance','statistics','scenarios']){
  modules['@/lib/content-intelligence/'+name]=await import('../lib/content-intelligence/'+name+'.ts')
 }
 const {makeContentScenario,contentDemoAsOf,contentScenarioNames}=modules['@/lib/content-intelligence/scenarios']
 const all=makeContentScenario(contentScenarioNames[0])
 const {createElement}=await import('react')
 const {renderToStaticMarkup}=await import('react-dom/server')
 const {ContentIntelligence}=isolated('components/ccb/content-intelligence.tsx',{
  ...modules,react:await import('react'),
  '@/lib/ccb-data':{verifiedCreatorProfile:{},verifiedContentPerformance:[]},
  '@/lib/content-intelligence/adapters':{legacyContentProfile:()=>null},
  './instagram-context':{useInstagram:()=>({content:current})},
  './content-intelligence.module.css':{default:{}},
  './insight-kit':new Proxy({kolkataToday:()=>contentDemoAsOf,Headline:p=>p.title,Section:()=>null,sentence:v=>v},{get:(t,k)=>t[k]??(()=>null)})
 })
 let current
 const view=n=>{
  const metadata=all.metadata.slice(1,1+n)
  current={...all,metadata,observations:all.observations.filter(row=>metadata.some(m=>m.mediaId===row.mediaId))}
  return renderToStaticMarkup(createElement(ContentIntelligence,{period:60,onPeriod:()=>{}}))
 }
 const one=view(1)
 assert.match(one,/Not enough posts to compare/)
 assert.doesNotMatch(one,/perform evenly/)
 const two=view(2)
 assert.doesNotMatch(two,/Not enough posts to compare/)
 assert.match(two,/typical post|perform evenly/)
})

test('Market Finder renders qualified city labels and one low-evidence state',async()=>{
 const {createElement}=await import('react')
 const {renderToStaticMarkup}=await import('react-dom/server')
 let count=20
 const {PrivateInsights}=isolated('components/ccb/private-insights.tsx',{
  react:await import('react'),'@/lib/foundation/display-date':{displayDate},'@/lib/foundation/review-display':await import('../lib/foundation/review-display.ts'),
  './insight-kit':{kolkataToday:()=> '2026-12-23'},
  '@/lib/instagram/market':{declaredClassifications:()=>[],marketInterests:()=>[]},
  '@/lib/market-finder/engine':{
   evaluateMarkets:()=>({groups:[{family:'geography',label:'Geography',opportunities:[
    {id:'fixture',choice:{dimension:'city',label:'city: హైదరాబాద్'},audience:{partial:false,share:.02,count},grade:'Eligible'}
   ]}]}),explainOpportunity:()=>({facts:['Listing observation window: 2026-12-22 to before 2026-12-23.'],limitations:[]})
  }
 })
 const render=()=>renderToStaticMarkup(createElement(PrivateInsights,{page:'Potential Market Finder',workspace:'fixture',prepared:{},data:{savedMarkets:[],savedFindings:[],media:[]}}))
 const positive=render()
 assert.match(positive,/హైదరాబాద్/)
 assert.match(positive,/22 Dec 2026 to before 23 Dec 2026/)
 assert.doesNotMatch(positive,/city:|Not enough data yet/)
 count=19
 const absent=render()
 assert.equal(absent.match(/Not enough data yet/g)?.length,1)
 assert.doesNotMatch(absent,/హైదరాబాద్/)
})

test('Overview retries a lost reader once, keeps denials final and distinguishes successful zero from missing',async()=>{
 for(const code of ['read-timeout','42501']){
  let reads=0
  const api=isolated('app/commercial/actions.ts',{
   '@/lib/brand-dashboard':{projectBrandDashboard:()=>({summary:{applicationsAwaitingDecision:{},ongoing:{}}})},
   '@/lib/instagram/access':{accessFor:async()=>({}),permits:(_,page)=>page==='Overview'},
   '@/lib/foundation/reader':{reason:e=>e.code,transient:['read-timeout'],workspacePool:()=>null,
    withWorkspaceReader:async(_,__,read)=>{
     if(++reads===1)throw Object.assign(Error(),{code})
     return read({query:async()=>({rows:[{stats:{applicationsAwaitingDecision:0,campaigns:[]}}]})})
    }}
  })
  const result=await api.commercialOverview(randomUUID())
  assert.equal(reads,code==='42501'?1:2)
  assert.equal(result.ok,code!=='42501')
  if(result.ok){
   assert.equal(result.value.view.summary.applicationsAwaitingDecision.value,0)
   assert.equal(result.value.view.summary.ongoing.value,undefined)
  }
 }
})
test('A second profile category beats a higher traffic regional title without changing regional search',()=>{
 const evidence=personalEvidence({state:'disconnected'},'Travel, Sports',{},'IN',0)
 const topics=[{title:'Local notice',traffic:'100000+',id:'a'},{title:'Cricket match',traffic:'10+',id:'b'}]
 assert.deepEqual(rank(topics,'IN',evidence).map(t=>t.basis),['profile','regional'])
 assert.equal(rank(topics,'IN',evidence,false)[0].id,'a')
})

test('Content Studio renders only relevant picks, labels regional fallback and dates every check',async()=>{
 const React=await import('react')
 const {renderToStaticMarkup}=await import('react-dom/server')
 const stamp='2026-12-23T15:39:00Z'
 const topics=['Stock market','University admissions'].map((title,i)=>({
  title,id:String(i),sources:[],traffic:i?'100+':'200000+',published:stamp,entered:stamp,left:null
 }))
 const query={view:'top',text:'',category:null,presence:'current'}
 const id=JSON.stringify([query,'Content Studio','test',undefined,0])
 const render=(profile,state='fresh')=>{
  const evidence=personalEvidence({state:'disconnected'},profile,{content:true,planning:true,engagement:true},'IN',Date.parse(stamp))
  const items=state==='fresh'?rank(topics,'IN',evidence):[]
  const result={status:'ok',regions:['IN'],calendar:false,objective:false,view:{state,items,asOf:stamp,geo:'IN',total:items.length}}
  // Seed only the result hook with the server projection in this isolated render.
  let slot=0
  const {TrendExplorer}=isolated('components/ccb/trend-explorer.tsx',{
   react:{...React,useState(initial){return React.useState(++slot===5?{id,result}:initial)}},
   'lucide-react':new Proxy({},{get:()=>()=>null}),
   '@/lib/trends/topics':{categories:{finance:'Finance',education:'Education'},markets:{IN:'India'}},
   '@/lib/foundation/display-date':{displayDate},'@/lib/trends/draft':{attribution:()=>'/test'}
  })
  return renderToStaticMarkup(React.createElement(TrendExplorer,{workspace:'test',page:'Content Studio',compose:()=>{}}))
 }
 const match=render('Education')
 assert.match(match,/University admissions/)
 assert.match(match,/Profile match/)
 assert.doesNotMatch(match,/Stock market/)
 assert.match(match,/Checked 23 Dec 2026/)
 const regional=render('')
 assert.match(regional,/Showing regional searches only/)
 assert.match(regional,/Stock market/)
 assert.doesNotMatch(regional,/Profile match|Top picks/)
 const stale=render('Education','stale')
 assert.match(stale,/Last known searches/)
 assert.doesNotMatch(stale,/University admissions|Stock market/)
})

// Compile isolated components and actions without live credentials or transport.
// Every write goes to a new in-memory recorder.
function isolated(path,extras={}){
 const calls=[]
 const db={query:async(sql,args)=>{
  calls.push({sql,args})
  return {rows:[{result:{sequence:1},ref:null,data:{offers:[{}],subscriptions:[{}],obligations:[{id:'fixture'}],history:[],totals:[]},items:[]}]}
 }}
 const deps={
  'react/jsx-runtime':jsx,'@/lib/foundation/access':access,'@/lib/foundation/social-input':input,
  '@/lib/campaigns/canonical-input':canonical,'@/lib/foundation/auth.server':{verifiedSubject:async()=>({subject:'fixture'})},
  '@/lib/foundation/profile.server':{identityTransaction:(_,op)=>op(db)},
  '@/lib/foundation/reader':{workspacePool:()=>null,withWorkspaceReader:(_,__,op)=>op(db)},
  '@/lib/instagram/access':{requireFeature:async()=>({source:{manage:true}})},
  '@/lib/finance/model':{financialPages:['Campaign Payments']},...extras
 }
 const exports={}
 const code=ts.transpileModule(readFileSync(path,'utf8'),{fileName:path,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText
 new Function('require','exports',code)(key=>deps[key]??{},exports)
 return {calls,...exports}
}
test('Isolated send rejects empty text and sends one scoped message with the same operation ID',async()=>{
 const api=isolated('app/social/actions.ts'),w=randomUUID(),r=randomUUID(),id=randomUUID()
 assert.equal((await api.sendMessage(w,r,' ',id)).ok,false)
 assert.equal((await api.sendMessage(w,r,'Hello',id)).ok,true)
 assert.equal(api.calls.length,1)
 assert.match(api.calls[0].sql,/send_message/)
 assert.deepEqual(api.calls[0].args,[w,r,'Hello',id])
})
test('Isolated campaign draft and Creator invitation use separate scoped commands',async()=>{
 const api=isolated('app/commercial/actions.ts'),w=randomUUID(),c=randomUUID(),target=randomUUID()
 const fields={id:c,title:'Fixture',description:'Fixture campaign',category:'Technology',city:'Delhi',objective:'Awareness',deadline:'',
  timezone:'Asia/Kolkata',totalBudget:{currency:'INR',minorUnits:150000},creators:1,requiredFormats:['Reel'],
  deliverableRequirements:[{id:'fixture',format:'reel',quantityPerCreator:1}]}
 assert.equal((await api.saveCampaign(w,fields,'draft',randomUUID())).ok,true)
 assert.equal((await api.changeInvitation(w,c,target,1,0,'invite',randomUUID())).ok,true)
 assert.match(api.calls[0].sql,/p05_write_campaign/)
 assert.equal(api.calls[0].args[4],'save')
 assert.match(api.calls[1].sql,/p05_invitation/)
 assert.deepEqual(api.calls[1].args.slice(0,6),[w,c,target,1,0,'invite'])
})
test('Isolated campaign payments statement reads records without billing or a purchase',async()=>{
 const api=isolated('app/finance/actions.ts',{'@/lib/finance/access':{internalRuntime:()=>true}})
 const result=await api.statement(randomUUID(),'Campaign Payments',null)
 assert.equal(result.ok,true)
 assert.deepEqual(result.value.obligations,[{id:'fixture'}])
 assert.deepEqual(result.value.offers,[])
 assert.deepEqual(result.value.subscriptions,[])
 assert.equal(api.calls.length,2)
 for(const call of api.calls)assert.match(call.sql,/p14_read|f01_finance_detail/)
})
test('Isolated Instagram disconnect is scoped to the selected connection and does not request erasure',async()=>{
 const api=isolated('app/instagram/actions.ts'),w=randomUUID(),c=randomUUID()
 assert.equal((await api.changeInstagram(w,c,'disconnect')).ok,true)
 assert.equal(api.calls.length,1)
 assert.match(api.calls[0].sql,/p09_disconnect/)
 assert.deepEqual(api.calls[0].args,[w,c])
})
test('Isolated invitation-only registration handles all roles and never calls signUp',async()=>{
 for(const agenciesVisible of [true,false])for(const kind of ['creator','brand','agent']){
  const auth={signInWithPassword:async()=>({data:{session:{}}})}
  const {signIn}=isolated('app/login/actions.ts',{'@/lib/release-scope':{agenciesVisible},'next/navigation':{redirect:url=>{throw Error(url)}},'@/lib/foundation/auth.server':{serverAuth:async()=>({auth})}})
  const page=await isolated('app/register/page.tsx',{'@/lib/release-scope':{agenciesVisible},'../login/actions':{signIn},'@/components/ccb/account-entry':{AccountAuthLayout:'main'},'@/components/ui/button':{Button:'button'}}).default({searchParams:Promise.resolve({kind})})
  assert.match(page.props.description,/invitation-only/)
  const [form,request]=page.props.children
  assert.equal(form.props.action,signIn)
  assert.match(request.props.href,/^mailto:info@ccbindia\.org\?subject=/)
  const data=new FormData()
  data.set('kind',kind);data.set('email','fixture@example.invalid');data.set('password',randomUUID())
  await assert.rejects(form.props.action(data),e=>e.message===(!agenciesVisible&&kind==='agent'?'/login':'/?workspace='+kind))
 }
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {Instagram,ProviderError,retrieve,authorizationURL,grants,scopes,version,pagination,breakdown,mediaRow,count,identifier} from '../lib/instagram/provider.ts'
import {encrypt,decrypt} from '../lib/instagram/vault.ts'
import {prepare} from '../lib/instagram/prepare.ts'
import {campaignViews} from '../lib/instagram/performance.ts'
import {profile,released} from '../lib/instagram/disclosure.ts'
import {prepareForecast} from '../lib/growth-forecasting/engine.ts'
import {analyzeEngagement} from '../lib/engagement/engine.ts'
import {prepareContent} from '../lib/content-intelligence/engine.ts'
import {analyzeAudience} from '../lib/audience/engine.ts'
import {prepareQualityInputs} from '../lib/audience-quality/engine.ts'
import {fixture,asOf} from './p09-fixture.mjs'

const app={INSTAGRAM_APP_ID:'101',INSTAGRAM_APP_SECRET:'fake-secret',INSTAGRAM_API_VERSION:version,INSTAGRAM_REDIRECT_URI:'https://fixture.invalid/instagram/callback'}
const account='17991234567890123456'
const fake=(...responses)=>new Instagram(async(u,init)=>{
 assert.equal(init.redirect,'error');assert.equal(init.cache,'no-store')
 const r=responses.shift()
 return Response.json(r,{status:r?.status??200})
})

import {buildComparison} from '../lib/creator-comparison/model.ts'
import {prepareEvaluation,evaluateCreator} from '../lib/creator-evaluation/model.ts'
import {readFile} from 'node:fs/promises'
test('P09 numeric Graph IDs keep the source lexeme through code exchange and profile checks',async()=>{
 const calls=[]
 const api=new Instagram(async(url,init)=>{
  calls.push([new URL(url).pathname,init.method])
  if(calls.length===1)return new Response('{"data":[{"access_token":"short","user_id":'+account+',"permissions":"'+scopes.join(',')+'"}]}')
  if(calls.length===2)return Response.json({access_token:'long',expires_in:3600})
  return Response.json(me)
 })
 const result=await api.exchange(app,'fixture-code')
 assert.equal(result.id,account)
 assert.deepEqual(calls,[['/oauth/access_token','POST'],['/access_token','GET'],['/'+version+'/me','GET']])
})
test('P09 checkpoint resume after rate limit uses identical cursor and no untrusted next URL',async()=>{
 const pages=[]
 const api=new Instagram(async url=>{
  pages.push(url)
  if(pages.length===1)return Response.json({},{status:429})
  return Response.json({data:[]})
 })
 const checkpoint={phase:'media',anchor,after:'page2',offset:1}
 await assert.rejects(retrieve(api,'fixture',account,checkpoint,60),{kind:'rate-limited'})
 const r=await retrieve(api,'fixture',account,structuredClone(checkpoint),60)
 assert.equal(pages[0],pages[1]);assert.equal(r.next.phase,'audience')
 await assert.rejects(retrieve(api,'fixture',account,checkpoint,61))
})
test('P09 all audience phases finish and hourly totals keep their unknown source zone',async()=>{
 let next=cursor('audience')
 const groups=new Set()
 while(next.phase==='audience'){
  const r=await retrieve(fake({data:[]}),'fixture',account,next,60)
  assert.deepEqual(r.audience[0].rows,[])
  groups.add(r.audience[0].population+'/'+r.audience[0].dimension)
  next=r.next
 }
 assert.equal(groups.size,12)
 const r=await retrieve(fake({data:[{name:'online_followers',values:[{value:{'0':0,'23':null,'24':100}}]}]}),'fixture',account,next,60)
 assert.equal(r.next,null);assert.deepEqual(r.activity,[{hour:0,value:0},{hour:23,value:null}])
})
test('P09 SQL contract places the lease fence before rotation, retention, inserts and checkpoint updates',async()=>{
 const sql=await readFile('database/increments/20261213003900_p09_ingestion.sql','utf8')
 const begin=sql.indexOf('create function ccb_private.p09_commit')
 const fence=sql.indexOf('assert_live_job_claim',begin)
 assert.ok(fence>begin)
 for(const token of ['credential_version=','delete from ccb_private.account_observations','insert into ccb_private.metric_response_batches','insert into ccb_private.instagram_sync_checkpoints','insert into ccb_private.analytics_feature_cache'])assert.ok(sql.indexOf(token,begin)>fence)
 assert.match(sql,/generation=job.work_version and state='connected' and revoked_at is null/)
 assert.match(sql,/for update skip locked/)
 assert.doesNotMatch(sql,/grant .* to (?:authenticated|anon|service_role)\s*;/i)
})
test('P10 classification is creator metadata and cannot replace measured counts',()=>{
 const input=fixture(1)
 Object.assign(input.media[0],{category:'Travel',tags:['Goa'],views:777})
 const x=prepare(input)
 assert.equal(x.content.metadata[0].category,'Travel')
 assert.equal(x.content.observations[0].metrics.views,200)
})
test('P11 B04 and B05 drop a previously permitted balance on projection replacement',()=>{
 const row={id:'creator',name:'Example',followers:'300',observed:asOf}
 for(const granted of [true,false]){
  const dir=new Map([[row.id,profile({...row,followers:granted?'300':null},asOf)],['peer',profile({...row,id:'peer'},asOf)]])
  const model=evaluateCreator(prepareEvaluation('brand',dir,asOf),row.id,'brand',asOf)
  assert.equal(model.measurements.find(m=>m.key==='followers')?.value,granted?300:undefined)
  const comparison=buildComparison(dir,[row.id,'peer'],asOf)
  assert.equal(comparison.rows.find(m=>m.key==='followers')?.cells.find(c=>c.id===row.id)?.reading?.value,granted?300:undefined)
  assert.equal(evaluateCreator(prepareEvaluation('brand',dir,asOf),row.id,'agent',asOf),null)
 }
})
const me={user_id:account,account_type:'BUSINESS',username:'fixture',followers_count:0}
const anchor=Math.floor(Date.now()/1000)
const cursor=phase=>({phase,anchor})
test('P11 B11 only prices fully covered unique Brand releases and preserves a measured zero',()=>{
 const header={id:'deal',amount:52500,currency:'INR'}
 const units=['one','two'].map(id=>({collaborationId:'deal',id,requiresPublication:true,state:'published'}))
 const rows=units.map((u,i)=>({collaboration:'deal',unit:u.id,views:String(500*i),observed:asOf}))
 assert.equal(campaignViews(header,units,[]),null)
 assert.equal(campaignViews(header,units,[rows[0],rows[0]]),null)
 assert.equal(campaignViews(header,units,[{...rows[1],collaboration:'elsewhere'}]),null)
 assert.equal(campaignViews(header,units,[rows[0]]).grossViews,0)
 assert.equal(campaignViews(header,units,[rows[1]]).efficiency.perView,null)
 const result=campaignViews(header,units,rows)
 assert.equal(result.efficiency.perView,1.05);assert.equal(result.efficiency.perThousand,1050)
 assert.equal(result.weightedEngagement,null)
})
test('P11 SQL release contract binds the specific Brand, media proof, selection, publication and relationship',async()=>{
 const sql=(await readFile('database/increments/20261213004100_p11_disclosure.sql','utf8')).split('create function ccb_private.p11_campaign_views')[1].split('end $$;')[0]
 for(const gate of ["org.kind='brand'","g.key=viewer::text||':'||v.id::text||':'||h.current_publication_id::text","g.expires_at>now()","c.generation=proof.connection_generation","v.submission_id=u.current_submission_id","g.revoked_at is null","pub.metrics ? 'views'","rel.connected_at<=g.granted_at"])assert.ok(sql.includes(gate))
})
test('P09 OAuth uses the exact two analytics permissions and HTTPS callback',()=>{
 const link=new URL(authorizationURL(app,'state'))
 assert.equal(link.origin,'https://www.instagram.com')
 assert.equal(link.searchParams.get('scope'),scopes.join(','))
 assert.ok(!link.href.includes('fake-secret'))
 for(const uri of ['http://fixture.invalid/instagram/callback',app.INSTAGRAM_REDIRECT_URI+'?next=bad',app.INSTAGRAM_REDIRECT_URI+'/other'])assert.throws(()=>authorizationURL({...app,INSTAGRAM_REDIRECT_URI:uri},'state'))
 for(const list of [[scopes[0]],[...scopes,'ads_management'],[]])assert.throws(()=>grants(list))
})
test('P09 issuer/subject check and large external identities',async()=>{
 const data={app_id:'101',user_id:account,scopes,is_valid:true,expires_at:anchor+60}
 assert.equal((await fake(me,{data}).inspect('fixture')).accountId,account)
 await assert.rejects(fake(me,{data:{...data,user_id:'1'}}).inspect('fixture'),ProviderError)
 assert.throws(()=>identifier(Number(account)))
 await assert.rejects(fake({...me,account_type:'PERSONAL'}).identity('fixture'))
 await assert.rejects(retrieve(fake(me),'fixture','1',cursor('profile'),60))
})
test('P09 provider failures never echo provider bodies or bearer values',async()=>{
 for(const [status,error,kind] of [[429,{code:0},'rate-limited'],[500,{code:0},'temporary'],[401,{code:190},'invalid'],[400,{code:190,error_subcode:463},'expired'],[403,{code:10},'permission-denied'],[400,{code:100},'unsupported']]){
  const {code,...fields}=error
  await assert.rejects(fake({status,error:{code,...fields,message:'sensitive'}}).identity('fixture'),e=>e.kind===kind&&e.message===kind&&(!code||e.providerCode===code)&&e.httpStatus===status)
 }
})
test('P09 vault authenticates ciphertext, key and storage reference independently',()=>{
 const key=randomBytes(32),a=encrypt(key,'fixture','A')
 assert.equal(decrypt(key,a,'A'),'fixture')
 assert.notDeepEqual(a,encrypt(key,'fixture','A'))
 assert.throws(()=>decrypt(key,a,'B'));assert.throws(()=>decrypt(randomBytes(32),a,'A'))
 a[29]^=1;assert.throws(()=>decrypt(key,a,'A'))
})
test('P09 zero, missing counts and date windows are independent',async()=>{
 for(const bad of [NaN,1.2,-1,null,'0',Number.MAX_SAFE_INTEGER+1])assert.equal(count(bad),null)
 const r=await retrieve(fake(me),'fixture',account,cursor('profile'),60)
 assert.deepEqual(r.account.map(v=>v.value),[0,null])
 const daily=await retrieve(fake({data:[{name:'reach',period:'day',values:[{value:0,end_time:new Date((anchor-1)*1000)},{value:999,end_time:new Date((anchor+30)*1000)}]}]}),'fixture',account,r.next,60)
 assert.equal(daily.account.length,1);assert.equal(daily.account[0].value,0)
 assert.equal(daily.next.offset,28)
})
test('P09 media paging keeps cursor only, discards files, prevents loops, deduplicates and isolates optional failures',async()=>{
 const row={id:'42',media_type:'VIDEO',media_product_type:'REELS',timestamp:new Date((anchor-86400)*1000),media_url:'sensitive',permalink:'https://www.instagram.com/reel/test/'}
 const page={data:[row,row,{...row,id:'43'}],paging:{next:'https://untrusted.invalid/?sensitive',cursors:{after:'abc'}}}
 const a=await retrieve(fake(page,{data:[{name:'views',period:'lifetime',values:[{value:0}]}]},{status:400,error:{code:100}}),'fixture',account,cursor('media'),60)
 assert.equal(a.media.length,2);assert.equal(a.calls,3);assert.equal(a.media[0].values.views,0);assert.equal(a.failures[0].status,'unsupported')
 assert.equal(a.next.after,'abc');assert.equal(JSON.stringify(a).includes('sensitive'),false)
 await assert.rejects(retrieve(fake({...page,data:[]}),'fixture',account,a.next,60),ProviderError)
 assert.throws(()=>pagination({paging:{next:true,cursors:{after:'?token'}}}))
 assert.equal(mediaRow({...row,permalink:'https://evil.invalid/p/test/'}).permalink,null)
})
test('P09 no joint demographics from marginals or double counting duplicate labels',()=>{
 const row={dimension_values:['IN'],value:0}
 const body={data:[{name:'follower_demographics',total_value:{breakdowns:[{dimension_keys:['country'],results:[row]}]}}]}
 assert.deepEqual(breakdown(body,'follower_demographics','country'),[{label:'IN',value:0}])
 assert.deepEqual(breakdown(body,'follower_demographics','gender'),[])
 body.data[0].total_value.breakdowns[0].results.push(row)
 assert.throws(()=>breakdown(body,'follower_demographics','country'))
})
test('P10 current follower count never becomes invented forecast history',()=>{
 const f=fixture(0);f.balances=f.balances.slice(0,1)
 const x=prepare(f)
 assert.equal(x.followers,1250);assert.deepEqual(x.growth.records,[])
 assert.deepEqual(prepareForecast(x.growth.records,x.growth.context,asOf).available,[])
})
test('P10 exact IST observations pass the C07 history contract',()=>{
 const x=prepare(fixture(0))
 const f=prepareForecast(x.growth.records,x.growth.context,asOf)
 assert.ok(f.available.includes(7));assert.ok(f.forHorizon(7))
})
test('P10 latest lifetime media flows into C03/C04 with no hidden denominator or duplicated post',()=>{
 const f=fixture(1);f.media.push(f.media[0])
 const x=prepare(f)
 assert.equal(x.engagement.media[0].metrics.saves,0)
 assert.equal(x.content.metadata.length,1)
 const options={asOf,period:30,definition:'reach',basis:'lifetime'}
 const e=analyzeEngagement(x.engagement,options)
 assert.deepEqual(e.rejected,[]);assert.equal(e.current.aggregate.weighted,10)
 assert.equal(analyzeEngagement(x.engagement,{...options,definition:'followers'}).current.eligible.length,0)
 assert.equal(prepareContent(x.content,asOf).normalized.byMedia.size,1)
})
test('P10 audience preserves incomplete marginals and C06 account scope',()=>{
 const x=prepare(fixture(5))
 assert.equal(x.audience.datasets[0].completeness,'unknown')
 assert.equal(x.audience.datasets[0].populationTotal,null)
 assert.equal(analyzeAudience(x.audience,{asOf}).account,x.quality.account)
 assert.ok(prepareQualityInputs(x.quality,asOf,30))
})
test('P11 denied, unknown, future, stale and unsafe balances never become ranking inputs',()=>{
 const row={id:'professional',name:'example',category:null,location:null,followers:'0',observed:asOf}
 assert.equal(released(row,asOf).value,0)
 for(const attrs of [{followers:null},{followers:'1.1'},{followers:account},{observed:'2020-01-01'},{observed:'2031-01-01'}]){
  const p=profile({...row,...attrs},asOf)
  assert.equal(p.portfolio,null);assert.deepEqual(p.row.values,{});assert.deepEqual(p.row.audience,{})
 }
})


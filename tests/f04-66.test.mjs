import {reason,transient} from '../lib/foundation/reader.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {settings} from '../lib/trends/config.ts'
import {parseSnapshot,fetchSnapshot,source,retryDate,safeSource,bucket} from '../lib/trends/rss.ts'
import {classify,keyOf,market,categories} from '../lib/trends/topics.ts'
import {rank} from '../lib/trends/rank.ts'
import {personalEvidence,comparable} from '../lib/trends/evidence.ts'
import {parseQuery,project,chooseMarket} from '../lib/trends/query.ts'
import {validDraft,draftAttempt,attribution} from '../lib/trends/draft.ts'
import {scheduler} from '../lib/trends/worker.ts'
import {databaseConfig} from '../lib/foundation/config.ts'
const now=Date.UTC(2026,11,18),iso=ms=>new Date(ms).toISOString()
const base={CCB_NEW_PROJECT_REF:'xwywyiinrwjelzcwwgyb'}
const xml=(s,g='IN')=>'<rss xmlns:atom="http://www.w3.org/2005/Atom" xmlns:t="https://trends.google.com/trending/rss"><channel><atom:link rel="self" href="'+source(g)+'"/>'+s+'</channel></rss>'
const item=(t,v='200+',news='',stamp='')=>'<item><title>'+t+'</title><t:approx_traffic>'+v+'</t:approx_traffic><pubDate>'+stamp+'</pubDate>'+news+'</item>'
const art=s=>'<t:news_item><t:news_item_title>excluded headline</t:news_item_title><t:news_item_source>Publisher</t:news_item_source><t:news_item_url>https://publisher.org/'+s+'</t:news_item_url></t:news_item>'
const parse=(s,links=false)=>parseSnapshot(xml(s),'IN',now,links).items
const q={view:'top',text:'',category:null,presence:'current'}
const topic=(title,i=0)=>({id:'00000000-0000-4000-8000-'+String(i).padStart(12,'0'),title,traffic:'100+',published:iso(now),entered:iso(now),left:null,sources:[]})
const empty={posts:[],profile:'other',objective:null}
const region={geo:'IN',asOf:iso(now),state:'fresh',items:Array.from({length:42},(_,i)=>topic('Topic '+i,i))}
const rights={content:true,engagement:true,planning:true}
function media(id,format,value){
 return {id:String(id),external:'ext'+id,published:iso(now-240*3600000),collected:iso(now-72*3600000),format,
 metrics:{views:value,total_interactions:0},tags:[],category:'tech',caption:'a digital guide'}
}
const input=rows=>({state:'connected',account:'A',generation:1,media:rows,preferences:{objective:'views'}})
const evidence=(rows,profile='')=>personalEvidence(input(rows),profile,rights,'IN',now)
test('66 source is unchanged and checked independently of database state',()=>{
 const sql=readFileSync('database/increments/20261218006600_f04_google_trends.sql','utf8')
 assert.equal(createHash('sha256').update(sql).digest('hex'),'64ff8cf8bf84c7a751f2b33bea584a63919d81d10218b8a5266a65c77cdba77f')
 for(const marker of ['offset 4096','offset 16384','>=32','between 1 and 50','524288','8192',"interval '60 seconds'",'generation is distinct from gen','lease_token is distinct from token','left_at<=cutoff','o.observed_at<=cutoff','pg_try_advisory_xact_lock','p09_owner(p)','on delete cascade'])assert.ok(sql.includes(marker))
})
test('66 default deny, separate flags, restricted runner and allowlisted country',()=>{
 for(const env of [base,{...base,CCB_F04_INGEST:'1'}, {...base,CCB_F04_STORAGE:'1',CCB_F04_INGEST:'1',VERCEL_ENV:'production'}])assert.equal(settings(env).ingest,false)
 const cfg=settings({...base,CCB_F04_STORAGE:'1',CCB_F04_READ:'1',CCB_F04_RETIRED_MARKETS:'GB'})
 assert.deepEqual(cfg.regions,['IN']);assert.deepEqual(cfg.sweep,['IN','GB']);assert.ok(!cfg.ingest&&!cfg.links&&cfg.read)
 assert.deepEqual(settings({...base,CCB_F04_MARKETS:'IN,ZZ'}).regions,[])
 assert.throws(()=>market('IN&x=1'))
 const mock={...base,NEXT_PUBLIC_SUPABASE_URL:'https://'+base.CCB_NEW_PROJECT_REF+'.supabase.co',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_fixture'}
 for(const user of ['postgres','ccb_p01_reader','ccb_p09_worker','ccb_p15_worker'])assert.throws(()=>databaseConfig({...mock,CCB_F04_WORKER_DATABASE_URL:'postgres://'+user+':fixture@db.'+base.CCB_NEW_PROJECT_REF+'.supabase.co/postgres'},'trends'))
 assert.equal(chooseMarket(undefined,['GB'],['GB','IN']),'GB')
 assert.equal(chooseMarket(undefined,['IN','GB'],['GB','IN']),'IN')
 assert.equal(chooseMarket('FR',[],['IN']),null)
})
test('66 atomic RSS, namespace URI, Unicode identity, exact thresholds, dates and partial rejection',()=>{
 const rows=parse(item(' Ａ  &amp; b! ','1,200+')+item('A &amp; b!','1,200+')+item('a b','8K+')+item('🎵','2'))
 assert.equal(rows.length,3);assert.equal(rows[0].key,'a & b!');assert.equal(rows[0].traffic,'1200+');assert.equal(rows[1].traffic,null)
 assert.equal(keyOf('C++'),'c++')
 for(const s of ['4K+','1,00+','2','-2+','1234567890123456+','1.4+','1–2+'])assert.equal(bucket(s),null)
 assert.equal(bucket('000,003+'),'3+')
 assert.equal(parse(item('a','200+')+item('a','300+'))[0].traffic,null)
 assert.equal(parse(item('a','200+','','2026-12-15T03:00:00Z')+item('a','300+','','2026-12-16T03:00:00Z'))[0].traffic,'300+')
 for(const s of ['',item('x')+item(''),item('a').repeat(51),item('a'.repeat(769)),item('\u200d'),item('b\u202ex'),item('x','1+','',iso(now+601000)),'<bad>'])assert.throws(()=>parse(s))
 for(const s of [xml(item('x'),'GB'),xml(item('x')).replace('rel="self"','rel="other"'),xml(item('a')).slice(0,-1),'<!DOCTYPE rss>'+xml(item('x')),xml(item('x')).replace('<item>','<item><z:include xmlns:z="http://www.w3.org/2001/XInclude"/>')])assert.throws(()=>parseSnapshot(s,'IN',now))
})
test('66 links require clearance, skip unsafe publishers and preserve meaningful queries',()=>{
 const text=item('x','100+',art('d')+art('a?x=1#frag')+art('b')+art('z')+art('b'))
 assert.deepEqual(parse(text)[0].sources,[])
 const clean=parse(text,true)[0]
 assert.deepEqual(clean.sources.map(n=>n.url),['https://publisher.org/a?x=1','https://publisher.org/b','https://publisher.org/d'])
 assert.ok(!JSON.stringify(clean).includes('headline'))
 for(const host of ['localhost','127.0.0.1','x.internal','x.home','a.lan','user@host.org','[::1]','host.org:990','host.org\\x'])assert.equal(safeSource('https://'+host+'/','X'),null)
})
test('66 no-store transport, HTTP and size limits, Retry-After and unrepresentable pause',async()=>{
 const get=cb=>fetchSnapshot('IN',false,cb)
 const headers={'content-type':'text/xml; charset=utf-8','cache-control':'no-store'}
 const ok=await get(async(url,options)=>{
  assert.equal(url,source('IN'));assert.equal(options.cache,'no-store');assert.equal(options.redirect,'error');assert.equal(options.credentials,'omit')
  return new Response(xml(item('x')),{headers})
 })
 assert.equal(ok.items.length,1)
 for(const body of ['a'.repeat(1048577),new Uint8Array([255]),xml(item('x'),'US')])assert.equal((await get(async()=>new Response(body,{headers}))).error,'invalid')
 assert.equal((await get(async()=>{throw Error()})).error,'network')
 for(const status of [403,429]){
  const o=await get(async()=>new Response(null,{status,headers:{'Retry-After':'60'}}))
  assert.equal(o.error,String(status));assert.ok(Date.parse(o.retry)>Date.now())
 }
 assert.equal(retryDate('9'.repeat(70),now),'manual')
 assert.equal(retryDate(new Date(now+60000).toUTCString(),now),iso(now+60000))
})
test('66 dictionary categories, ambiguity, whole terms, Indic text, no headline inference',()=>{
 assert.deepEqual(Object.keys(categories),['finance','business','tech','education','health','lifestyle','style','entertainment','sports','travel','food','news','other'])
 for(const [s,id] of [['apple','other'],['Apple pie','food'],['Apple iPhone','tech'],['शेयर बाजार','finance'],['పరీక్ష ఫలితాలు','education'],['government sports','other'],['footballerish','other']])assert.equal(classify(s,'IN'),id)
})
test('66 evidence tuple dominates thresholds, profile and overlapping media count, stable ties',()=>{
 const post={...media(1,'reel',2),caption:'Art class',tags:['Art class','Art']}
 const posts=[post,post,{...media(2,'reel',5),caption:'artist'}]
 const items=['Technology','Football','Art','Art class','Sports'].map(topic)
 items[4].traffic='999999999999999+'
 const r=rank(items,'IN',evidence(posts,'sports'))
 assert.deepEqual(r.map(t=>t.title),['Art','Art class','Sports','Football','Technology'])
 assert.equal(r[0].count,1)
 assert.ok(r.every(t=>!('score' in t)))
 assert.equal(rank(items,'IN',evidence([],'tech'))[0].title,'Technology')
 assert.equal(rank(items,'IN',empty)[0].title,'Sports')
 assert.equal(personalEvidence(input(posts),'',{...rights,content:false},'IN',now).posts.length,0)
 assert.equal(personalEvidence({state:'expired'},'sports',rights,'IN',now).posts.length,0)
})
test('66 nearest seven-day age, inclusive boundaries, contradictions, paid evidence and zero',()=>{
 const post=media(1,'reel',0)
 assert.equal(comparable(post,'views',now),0);assert.equal(comparable(post,'reach',now),null)
 for(const h of [143,144,192,193]){
  const p={...post,collected:iso(Date.parse(post.published)+h*3600000)}
  assert.equal(comparable(p,'views',now),[144,192].includes(h)?0:null)
 }
 const earlier={collected:iso(Date.parse(post.collected)-3600000),metrics:{views:8}}
 assert.equal(comparable({...post,history:[earlier],collected:iso(Date.parse(post.collected)+3600000)},'views',now),8)
 assert.equal(comparable({...post,history:[{...post,metrics:{views:1}}]},'views',now),null)
 assert.equal(comparable({...post,format:'story'},'views',now),null)
})
test('66 format cohorts require two groups with five each and a unique winner',()=>{
 const rows=Array.from({length:12},(_,i)=>media(i,i<6?'reel':'image',i))
 const measure=rows=>rank([topic('Technology')],'IN',evidence(rows))[0].format
 assert.equal(measure(rows.slice(0,10)),null)
 const f=measure(rows)
 assert.equal(f.preferred,'image');assert.equal(f.groups[0].median,8.5);assert.equal(f.basis,'category')
 assert.equal(measure(rows.map(r=>({...r,metrics:{views:0}}))).preferred,null)
 assert.equal(measure(rows.map(r=>({...r,metrics:{views:10}}))).preferred,null)
 assert.equal(measure(rows.map(r=>({...r,tags:['technology']}))).basis,'phrase')
 assert.equal(measure(rows.map(r=>({...r,category:null}))).basis,'account')
})
test('66 strict request, filter before Top 5, no stale personalization, retained library only',()=>{
 for(const query of [{...q,email:''},{...q,view:'history'},{...q,geo:'ZZ'},{...q,text:'😀'.repeat(101)}])assert.throws(()=>parseQuery(query,'Content Studio'))
 assert.throws(()=>parseQuery(q,'Potential Market Finder'))
 assert.equal(project(region,{...q,text:'topic 41'},empty,{},false).items[0].id,region.items[41].id)
 assert.equal(project({...region,state:'stale'},q,empty,{},false).items.length,0)
 const old={...region,items:[{...topic('Sports'),left:iso(now)}]}
 assert.equal(project(old,q,empty,{},false).total,0)
 assert.equal(project(old,{...q,view:'library',presence:'retained'},empty,{},false).total,1)
})
test('66 scope and evidence bound cursor rejects other owners, changed filters and pruning',()=>{
 const lib={...q,view:'library'}
 const a=project(region,lib,empty,'owner A',false)
 assert.equal(a.items.length,20)
 const next={...lib,cursor:a.next}
 assert.equal(project(region,next,empty,'owner A',false).reset,false)
 assert.ok(project(region,next,empty,'owner B',false).reset)
 assert.ok(project({...region,items:region.items.slice(1)},next,empty,'owner A',false).reset)
 assert.ok(project(region,{...next,text:'1'},empty,'owner A',false).reset)
 const history=project({...region,items:Array.from({length:110},()=>({at:iso(now),event:'leave',traffic:null}))},{...q,view:'history',topicId:topic('x').id},empty,'A',false)
 assert.equal(history.changes.length,100);assert.equal(history.items.length,0)
})
test('66 draft commands keep target, revision, identical retry and local day',()=>{
 const fields={title:'Editorial review',status:'planned',day:'2027-01-01',format:'image',caption:'',link:attribution('IN')}
 const attempt=draftAttempt(),a=attempt(fields)
 assert.deepEqual(attempt(fields),a)
 const b=attempt({...fields,day:'2026-12-31'})
 assert.equal(a.id,b.id);assert.notEqual(a.operation,b.operation)
 assert.equal(attempt(fields,a.id,3).revision,3)
 assert.ok(validDraft(fields));assert.ok(!validDraft({...fields,day:'2026-02-29'}))
 assert.ok(!validDraft({...fields,caption:'x'.repeat(2201)}))
})

test('66 exact self-link in RSS or Atom, both must agree, optional fields and rejection of partial documents',()=>{
 const plain='<rss><channel><link>'+source('IN')+'</link><item><title>Education</title></item></channel></rss>'
 assert.equal(parseSnapshot(plain,'IN',now).items[0].traffic,null)
 for(const bad of [plain.replace('?geo=IN','?geo=US'),plain.replace(/<link>.*<\/link>/,''),plain.slice(0,-3),plain.replace('Education','&outside;'),plain.replace('<item>','<item>'+'<n>'.repeat(18)),xml('<link>'+source('GB')+'</link>'+item('Food'))])assert.throws(()=>parseSnapshot(bad,'IN',now))
})
const token='1f000000-0000-4000-8000-000000000011'
const lease=(geo,at=now)=>({geo,token,generation:'9007199254740993',until:iso(at+60000)})
const data={items:parse(item('Education')),missing:0}
test('66 two schedulers share a lease, no duplicate request, wrong generation, expiry and recovery (contract double)',async()=>{
 let clock=now,held=null,polls=0
 const events=[],commits=[]
 const store={
  async claim(geo){if(held&&Date.parse(held.until)>clock)return null;held=lease(geo,clock);return held},
  async finish(l,r){if(!held||l.generation!==held.generation||l.token!==held.token||Date.parse(l.until)<=clock)return false;held=null;commits.push(r);return true}
 }
 const block=Promise.withResolvers()
 const a=scheduler(store,async()=>{polls++;await block.promise;return data},d=>events.push(d),()=>clock)
 const b=scheduler(store,async()=>{polls++;return data},d=>events.push(d),()=>clock)
 const first=a.run('IN')
 await Promise.all([b.run('IN'),a.run('GB')])
 assert.equal(polls,1)
 assert.equal(await store.finish({...held,generation:'9007199254740992'},data),false)
 assert.equal(await store.finish({...held,token:'invalid'},data),false)
 clock+=61000;block.resolve();await first
 assert.equal(commits.length,0);assert.equal(events.at(-1).status,'lease-rejected')
 clock+=60000;await b.run('IN')
 assert.deepEqual(commits,[data]);assert.ok(!JSON.stringify(events).includes(token))
})
test('66 unsafe lease, unknown commit replay, known rollback and failure diagnostics',async()=>{
 for(const [code,expected] of [['08006',data],['22023',{error:'invalid',retry:null}]]){
  const results=[],events=[]
  let polls=0,remaining=1000
  const store={claim:async g=>({...lease(g),until:iso(now+remaining)}),finish:async(l,r)=>{
   results.push([l,r]);if(results.length===1)throw {code};return true
  }}
  const w=scheduler(store,async()=>{polls++;return data},d=>events.push(d),()=>now)
  await w.run('IN')
  assert.equal(polls,0);assert.equal(events[0].status,'lease-unsafe')
  remaining=60000;await w.run('IN')
  assert.equal(polls,1);assert.equal(results.length,2)
  assert.equal(results[0][0],results[1][0]);assert.equal(results[1][0].generation,'9007199254740993')
  assert.deepEqual(results[1][1],expected)
 }
})
test('66 global Retry-After, manual pause, per-market cleanup and retry after failed sweep (contract double)',async()=>{
 let clock=now,pause=0,polls=0,manual=false
 const sweeps=[],events=[]
 const store={
  claim:async g=>clock<pause?null:lease(g,clock),
  finish:async(_,r)=>{pause=Date.parse(r.retry);return true},
  sweep:async geo=>{sweeps.push(geo);if(sweeps.length===1)throw Error()}
 }
 const w=scheduler(store,async()=>{polls++;return {error:'429',retry:iso(clock+7200000),manual}},d=>events.push(d.status),()=>clock)
 await w.run('IN');clock+=3600000;await w.run('GB');assert.equal(polls,1)
 manual=true;clock+=3600000;await w.run('GB');clock+=9000000;await w.run('IN')
 assert.equal(polls,2);assert.ok(events.includes('manual-pause-required'))
 for(const g of ['IN','IN','IN','GB'])await w.sweep(g)
 clock+=3600000;await w.sweep('IN')
 assert.deepEqual(sweeps,['IN','IN','GB','IN'])
})
test('66 known transitions, retention caps and rollback are delegated to migration 66',()=>{
 const sql=readFileSync('database/increments/20261218006600_f04_google_trends.sql','utf8')
 for(const marker of ['prev.traffic is distinct from bucket','prev.sources is distinct from','prev.left_at is not null','kind is not null','left_at=ts','failures=0','2*m.cadence_min','pause_until>ts','due_at>ts','ts+interval \'1 hour\'','attempted_at>ts-interval \'3 seconds\''])assert.ok(sql.includes(marker),marker)
 const keyValues=s=>new Map(parse(s,true).map(r=>[r.key,r.traffic]))
 let before=new Map();const changes=[]
 for(const feed of [item('A')+item('B'),item('B')+item('A','200+',art('x')),item('A','500+')+item('B'),item('A')+item('B'),item('B'),item('A')+item('B')]){
  const current=keyValues(feed)
  if(current.get('a')!==before.get('a'))changes.push(current.get('a')??'absent')
  before=current
 }
 assert.deepEqual(changes,['200+','500+','200+','absent','200+'])
 const atLimit=Array.from({length:4146},(_,i)=>({...topic('Travel '+i,i),left:i<50?null:iso(now)}))
 assert.equal(project({...region,items:atLimit},{...q,view:'library',presence:'retained'},empty,{},false).total,4146)
 assert.equal(project({...region,items:atLimit},q,empty,{},false).total,50)
 const max=project({...region,items:Array(16384).fill({at:iso(now),event:'leave',traffic:null})},{...q,view:'history',topicId:topic('x').id},empty,{},false)
 assert.equal(max.total,16384);assert.equal(max.changes.length,100)
})

// Load the actual server action with only the infrastructure dependencies replaced.
async function isolatedAction(preview=false){
 const {default:ts}=await import('typescript')
 const source=readFileSync('app/instagram/trends.ts','utf8')
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 const state={enabled:true,owner:'A',kind:'creator',blocked:'',queries:[],transaction:false,connection:true}
 const db={async query(sql,params){
  assert.ok(state.transaction);assert.equal(params[0],state.owner)
  state.queries.push(sql)
  if(state.failures?.length)throw Object.assign(Error(),{code:state.failures.shift()})
  if(sql.includes('professional_profiles'))return {rows:[{category:state.owner==='A'?'education':'travel',revision:'2'}]}
  if(sql.includes('p10_read'))return {rows:[{data:state.connection?input([]):{state:'disconnected'}}]}
  assert.deepEqual(params.slice(1),['IN','current',null])
  return {rows:[{data:{...region,items:['Travel','Education'].map(topic)}}]}
 }}
 const modules={
  'next/server':{after:fn=>{assert.ok(!state.transaction);state.job=fn}},
  '@/lib/trends/runtime.server':{runPreviewTrendCycle:geo=>{state.wake=geo}},
  '@/lib/foundation/auth.server':{verifiedSubject:async()=>state.owner?{subject:'verified-'+state.owner}:null},
  '@/lib/foundation/reader':{reason,transient,workspacePool:()=>({}),withWorkspaceReader:async(_,sub,fn)=>{
   assert.equal(sub,'verified-'+state.owner);state.transaction=true
   try{return await fn(db)}finally{state.transaction=false}
  },workspaceContext:async(_,p)=>p===state.owner?{current:{kind:state.kind,participant_id:state.owner}}:null},
  '@/lib/foundation/social-input':{requiredId:p=>p},
  '@/lib/instagram/access':{permits:(_,page)=>page!==state.blocked,accessFor:async()=>({kind:state.kind})},
  '@/lib/trends/config':{settings:()=>settings({...base,CCB_F04_STORAGE:'1',CCB_F04_INGEST:preview?'1':'0',CCB_F04_READ:state.enabled?'1':'0'})},
  '@/lib/trends/evidence':{personalEvidence:(...args)=>{assert.ok(!state.transaction);return personalEvidence(...args)}},
  '@/lib/trends/query':{parseQuery,chooseMarket,project}
 }
 const out={}
 new Function('require','exports','process',js)(key=>modules[key],out,{env:{VERCEL:preview?'1':''}})
 return {state,read:(p,page='Overview',query=q)=>out.trendExplorer(p,page,query)}
}
test('66 real action, no reads on disabled, signed-out, other workspace, lost Studio or lost origin',async()=>{
 const {state,read}=await isolatedAction()
 state.enabled=false;assert.deepEqual(await read('A'),{status:'disabled'})
 state.enabled=true;state.owner=null;assert.equal((await read('A')).status,'denied')
 state.owner='B';assert.equal((await read('A')).status,'denied')
 for(state.kind of ['brand','agent'])assert.equal((await read('B')).status,'denied')
 state.kind='creator'
 for(state.blocked of ['Overview','Content Studio'])assert.deepEqual(await read('B'),{status:'denied'})
 assert.equal(state.queries.length,0)
})
test('66 same regional inputs, independent authorized Creator rankings, no raw evidence or cross-market read',async()=>{
 const {state,read}=await isolatedAction()
 const a=await read('A')
 state.owner='B';state.connection=false
 const b=await read('B')
 assert.equal(a.view.items[0].title,'Education');assert.equal(b.view.items[0].title,'Travel')
 assert.equal(b.objective,false)
 assert.ok(!/caption|generation|subject|metrics|lease|account/.test(JSON.stringify(a)))
 assert.equal((await read('B','Overview',{...q,geo:'GB'})).status,'unavailable')
 assert.equal(state.queries.filter(s=>s.includes('f04_read')).length,2)
})

test('Studio retries a lost read once, denies failed access and never repeats a successful regional query',async()=>{
 const {state,read}=await isolatedAction()
 state.failures=['ECONNRESET']
 const result=await read('A','Content Studio')
 assert.equal(result.status,'ok')
 assert.equal(result.view.items[0].basis,'profile')
 assert.equal(state.queries.filter(s=>s.includes('f04_read')).length,1)
 for(const [code,expected] of [['42501',1],['ECONNRESET',2]]){
  state.queries=[]
  state.failures=[code,code,code]
  assert.equal((await read('A','Content Studio')).status,'error')
  assert.equal(state.queries.length,expected)
 }
})

test('66 actual runner adapter refuses elevated grants, commits before transport and uses a second restricted transaction',async()=>{
 const {default:ts}=await import('typescript')
 const js=ts.transpileModule(readFileSync('lib/trends/runtime.server.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 for(const safe of [false,true]){
  const log=[],clock=[],diagnostics=[],host={},env={...base,CCB_F04_STORAGE:'1',CCB_F04_INGEST:'1'}
  let connected=0
  class Pool{
   on(){}
   async connect(){
    connected++
    const id=connected
    return {async query(sql,args){
     log.push({sql,args,id})
     if(sql.includes('as safe from actors'))return {rows:[{safe}]}
     return {rows:[{result:sql.includes('select ccb_private.f04_claim')?lease('IN',Date.now()):true}]}
    },release(){log.push({sql:'released',id})}}
   }
  }
  const mods={
   'server-only':{},pg:{default:{Pool}},
   '../foundation/postgres':{postgresOptions:purpose=>{assert.equal(purpose,'trends');return {}}},
   './config':{settings},'./worker':{scheduler},
   './rss':{fetchSnapshot:async(g,links)=>{log.push({sql:'transport',args:[g,links]});return data}}
  }
  const out={}
  new Function('exports','require','globalThis','process','setInterval','console','fetch',js)(out,k=>mods[k],host,{env},(fn,ms)=>{clock.push([fn,ms]);return {unref(){}}},{info:(_,s)=>diagnostics.push(s),warn:()=>{}},()=>{throw Error('unexpected transport')})
  out.startTrendWorker();out.startTrendWorker()
  await new Promise(resolve=>setImmediate(resolve))
  assert.deepEqual(clock.map(c=>c[1]),[300000,600000,3000])
  if(!safe){
   assert.equal(connected,2)
   assert.equal(log.filter(x=>x.sql==='rollback').length,2)
   assert.ok(!log.some(x=>x.sql==='transport'||x.sql.includes('set local role')))
   continue
  }
  const find=s=>log.findIndex(row=>row.sql.startsWith(s))
  const claim=find('select ccb_private.f04_claim'),get=find('transport'),finish=find('select ccb_private.f04_finish')
  assert.ok(claim>0&&get>claim&&finish>get)
  assert.deepEqual(log[claim].args,['IN',30,7])
  assert.deepEqual(log[get].args,['IN',false])
  assert.ok(log.slice(claim,get).some(row=>row.id===log[claim].id&&row.sql==='released'))
  assert.deepEqual(log[finish].args,['IN','9007199254740993',token,JSON.stringify(data.items),null,null])
  assert.deepEqual(log[find('select ccb_private.f04_sweep')].args,['IN',7])
  for(const id of [1,2,3]){
   const cmds=log.filter(x=>x.id===id).map(r=>r.sql)
   assert.equal(cmds[0],'begin isolation level read committed')
   assert.equal(cmds[3],'set local role ccb_f04_worker')
   assert.deepEqual(cmds.slice(-2),['commit','released'])
  }
  assert.ok(!diagnostics.join('').includes(token))
 }
})
test('66 static release gates and private draft persistence contract',()=>{
 const app=readFileSync('components/ccb/instagram-workspace.tsx','utf8')
 assert.match(app,/internal&&page==='Content Studio'/)
 assert.match(app,/\['Overview','Posting Intelligence'\]\.includes\(page\)&&<TrendExplorer/)
 const sql=readFileSync('database/increments/20261213004000_p10_workspace.sql','utf8')
 for(const marker of ["cmd not in ('draft','archive')","normalized_payload_fingerprint<>finger","owner_id=p and revision=expected","raise exception 'draft changed'","on conflict(draft_id,ordinal) do update","nullif(v->>'day','')::date"])assert.ok(sql.includes(marker))
 assert.ok(!readFileSync('instrumentation.ts','utf8').includes('RegionalReader'))
 assert.ok(!readFileSync('app/instagram/trends.ts','utf8').includes('fetch('))
})

test('66 request-local indexes count exact tags, duplicate words and overlapping caption evidence once',()=>{
 const posts=['Photography lighting guide','Other topics','Photography photography lighting','Photography is lighting'].map((caption,i)=>({
  ...media(i,'image',i),caption,tags:i<2?['Photography lighting','Photography lighting']:[]
 }))
 const a=rank([topic('Photography lighting')],'IN',evidence(posts))
 assert.equal(a[0].count,3)
 assert.equal(a[0].basis,'phrase')
 assert.equal(rank([topic('Photography lighting')],'IN',empty)[0].count,0)
 assert.equal(rank([topic('Photography lighting')],'IN',evidence(posts),false)[0].basis,'regional')
})

test('live settings honor migration 66 timing limits and fail closed on invalid input',()=>{
 const enabled={...base,CCB_F04_STORAGE:'1',CCB_F04_INGEST:'1',CCB_F04_SWEEP:'1',CCB_F04_MARKETS:'IN,GB,IN'}
 const cfg=settings(enabled)
 assert.equal(cfg.minutes,30);assert.equal(cfg.days,7);assert.deepEqual(cfg.regions,['IN','GB'])
 for(const [minutes,days] of [['15','1'],['120','30']]){
  const s=settings({...enabled,CCB_F04_INTERVAL_MINUTES:minutes,CCB_F04_RETENTION_DAYS:days})
  assert.equal(s.minutes,Number(minutes));assert.equal(s.days,Number(days));assert.ok(s.ingest&&s.clean)
 }
 for(const m of ['0','14','121','30.1','15m',''])assert.equal(settings({...enabled,CCB_F04_INTERVAL_MINUTES:m}).ingest,false)
 for(const d of ['0','31','-1','7days']){
  const s=settings({...enabled,CCB_F04_RETENTION_DAYS:d})
  assert.ok(!s.ingest&&!s.clean)
 }
})
test('live worker drains an outstanding request and closes the pool once before restart',async()=>{
 const {default:ts}=await import('typescript')
 const js=ts.transpileModule(readFileSync('lib/trends/runtime.server.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 const host={},env={...base,CCB_F04_STORAGE:'1',CCB_F04_INGEST:'1',CCB_F04_INTERVAL_MINUTES:'45',CCB_F04_RETENTION_DAYS:'5'}
 const held=Promise.withResolvers(),log=[],out={},timers=new Set()
 class Pool{
  on(){}
  async end(){log.push('close')}
  async connect(){return {release(){},async query(sql,args){
   if(sql.includes('as safe from actors'))return {rows:[{safe:true}]}
   if(sql.includes('select ccb_private.f04_claim')){log.push(args);return {rows:[{result:lease('IN',Date.now())}]}}
   if(sql.includes('select ccb_private.f04_finish'))log.push('finish')
   return {rows:[{result:true}]}
  }}}
 }
 const mods={'server-only':{},pg:{default:{Pool}},'../foundation/postgres':{postgresOptions:()=>({})},'./config':{settings},'./worker':{scheduler},'./rss':{fetchSnapshot:()=>held.promise}}
 new Function('exports','require','globalThis','process','setInterval','clearInterval','console',js)(out,k=>mods[k],host,{env},()=>{const id={unref(){}};timers.add(id);return id},id=>timers.delete(id),{info(){},warn(){}})
 out.startTrendWorker();out.startTrendWorker()
 await new Promise(r=>setImmediate(r))
 assert.equal(timers.size,3)
 const done=out.stopTrendWorker()
 assert.equal(timers.size,0);assert.deepEqual(log,[['IN',45,5]])
 held.resolve(data);await done
 assert.deepEqual(log,[['IN',45,5],'finish','close'])
 out.startTrendWorker();await out.stopTrendWorker()
 assert.equal(log.filter(v=>v==='close').length,2)
})
test('live failure classification and generic vocabulary remain independent from trends',async()=>{
 assert.equal(classify('University admissions','IN'),'education')
 const events=[],outcomes=[]
 const w=scheduler({claim:async g=>lease(g),finish:async(l,r)=>{outcomes.push(r.error);return true}},async()=>{throw Error('transport')},d=>events.push(d.status),()=>now)
 for(let i=0;i<3;i++)await w.run('IN')
 assert.deepEqual(outcomes,['network','network','network'])
 assert.equal(events.at(-1),'repeated-failures')
})

test('Preview wakes only the authorized market after a successful read and outside the transaction',async()=>{
 const {state,read}=await isolatedAction(true)
 assert.equal((await read('B')).status,'denied')
 assert.equal(state.job,undefined)
 assert.equal((await read('A')).status,'ok')
 assert.equal(state.wake,undefined)
 await state.job()
 assert.equal(state.wake,'IN')
})

test('Preview uses bounded SQL leases, closes the pool and skips duplicate, foreign or disabled work',async()=>{
 const {default:ts}=await import('typescript')
 const js=ts.transpileModule(readFileSync('lib/trends/runtime.server.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
 const env={...base,CCB_F04_STORAGE:'1',CCB_F04_READ:'1',CCB_F04_INGEST:'1',CCB_F04_SWEEP:'1',
  CCB_ENVIRONMENT:'internal_test',VERCEL:'1',VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'internal-preview'}
 const log=[]
 class Pool{
  on(){}
  async connect(){return {async query(sql){
   if(sql.includes('as safe from actors'))return {rows:[{safe:true}]}
   const op=sql.match(/f04_(claim|finish|sweep)/)?.[1]
   if(op)log.push(op)
   return {rows:[{result:op==='claim'?lease('IN',Date.now()):true}]}
  },release(){}}}
  async end(){log.push('closed')}
 }
 const modules={'server-only':{},pg:{default:{Pool}},'../foundation/postgres':{postgresOptions:()=>({})},
  './config':{settings},'./worker':{scheduler},'./rss':{fetchSnapshot:async g=>{log.push(g);return data}}}
 const out={}
 new Function('exports','require','process','console','setInterval',js)(out,key=>modules[key],{env},{info(){},warn(){}},()=>assert.fail())
 const tick=out.runPreviewTrendCycle
 await tick('GB')
 for(const key of ['VERCEL','VERCEL_ENV','VERCEL_GIT_COMMIT_REF','CCB_ENVIRONMENT','CCB_F04_READ']){
  const prev=env[key];env[key]='0';await tick('IN');env[key]=prev
 }
 assert.deepEqual(log,[])
 await Promise.all([tick('IN'),tick('IN')])
 await tick('IN')
 assert.deepEqual(log,['claim','IN','finish','sweep','closed'])
})

test('Fresh category picks precede higher traffic regional topics and stale top picks are withheld',()=>{
 const topics=[{...topic('Sports',1),traffic:'50000+'},topic('Technology',2)]
 const personal=personalEvidence({state:'connected',account:{},generation:1,media:[]},'Travel, Technology',rights,'IN',now)
 const current=project({...region,items:topics},q,personal,'owner A',false)
 assert.deepEqual(current.items.map(t=>[t.title,t.basis]),[['Technology','profile'],['Sports','regional']])
 assert.deepEqual(project({...region,items:topics,state:'stale'},q,personal,'owner A',false).items,[])
})

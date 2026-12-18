import test from 'node:test'
import assert from 'node:assert/strict'
import {fixtureDirectory,accounts,organizations,sampleForm,demoAdmin} from '../lib/trust-access/fixtures.ts'
import {classifyEmail,canAccessBrandWorkspace as access,canAccessCreatorWorkspace,canAccessOrganization,canReviewBrandAccessRequest,canViewBrandAccessRequest} from '../lib/trust-access/policy.ts'
import {RequestService,cleanForm,transitions,statuses} from '../lib/trust-access/requests.ts'
import {LocalAccessRepository,indexKey} from '../lib/trust-access/repository.ts'
import {demoBrandId} from '../lib/campaigns/identity.ts'

for(const [email,kind,canonical] of [
 ['brand@ccb.demo','business-candidate'],['  N.I+la@GMail.com ','consumer','N.I+la@gmail.com'],['a@yahoo.com','consumer'],['a@outlook.com','consumer'],
 ['a@mailinator.com','disallowed'],['a@sub.mailinator.com','disallowed'],['a@gmail.com.attacker.example','unknown'],['a@sub.ccb.demo','unknown'],
 ['a@unknown.example','unknown'],['a@bücher.example','unknown','a@xn--bcher-kva.example'],['a@xn--bcher-kva.example','unknown'],
 ...['','hello','a@@example.com','.a@ccb.demo','a..b@ccb.demo','a@-example.com','a@test.com.','a@test%2ecom','a@test.com/path','a@127.0.0.1','a@b:42','a@a..com','a@a\\.com','a@cc b.demo','a@exa\u200bmple.com'].map(v=>[v,'invalid'])
]) test('email policy '+JSON.stringify(email),()=>{const c=classifyEmail(email);assert.equal(c.kind,kind);if(canonical)assert.equal(c.email,canonical)})

const nila=accounts[3],loom=accounts[4],brand=accounts[1]
const form={...sampleForm(nila.org,nila.email),consent:true}
function setup(){
 const store=new Map(),reads=[]
 const storage={getItem:k=>{reads.push(k);return store.get(k)??null},setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}
 const repo=new LocalAccessRepository(storage), dir=fixtureDirectory(demoAdmin)
 let id=0
 const service=new RequestService(dir,repo,()=>new Date(1700000000000+id).toISOString(),()=> 'row-'+(++id))
 const submit=(op='submit')=>service.submit(nila.id,nila.org,form,op)
 const change=(id,next,extras={})=>service.change(demoAdmin,id,{operation:'op-'+next,expected:repo.summary(id).revision,next,message:'Visible explanation',note:'Private review memo',...extras})
 return {store,storage,repo,dir,reads,service,submit,change}
}
test('identity, eligibility, verified ownership and tenant boundaries',()=>{
 const {dir}=setup(), identity=dir.user(nila.id)
 assert.equal(canAccessCreatorWorkspace(dir.user(accounts[0].id)).allowed,true)
 assert.equal(canAccessCreatorWorkspace(identity).allowed,false)
 for(const org of organizations.filter(o=>o.legacyWorkspace)) assert.equal(org.id,demoBrandId(org.name))
 assert.ok(access(dir,brand.id,brand.org).allowed)
 assert.equal(access(dir,accounts[2].id,brand.org).reason,'membership')
 assert.equal(access(dir,nila.id,nila.org).reason,'business-pending')
 assert.equal(access(dir,accounts[5].id,accounts[5].org).reason,'business-pending')
 assert.equal(access(dir,'nobody',brand.org).reason,'sign-in')
 const grant={userId:nila.id,orgId:nila.org,email:nila.email,status:'active'}
 assert.ok(access(dir,nila.id,nila.org,grant).allowed)
 for(const changes of [{orgId:loom.org},{userId:loom.id},{email:loom.email},{status:'revoked'}])assert.ok(!access(dir,nila.id,nila.org,{...grant,...changes}).allowed)
 for(const patch of [{active:false},{verifiedEmail:null},{verifiedEmail:loom.email}])assert.ok(!access({...dir,user:()=>({...identity,...patch})},nila.id,nila.org,grant).allowed)
 for(const patch of [{active:false},{userId:loom.id},{orgId:loom.org}])assert.ok(!canAccessOrganization({...dir,membership:()=>({...dir.membership(nila.id,nila.org),...patch})},nila.id,nila.org).allowed)
 assert.ok(!access({...dir,evidence:()=>({current:true,evidenceId:'x',organizationId:loom.org,domain:'ccb.demo'})},brand.id,brand.org).allowed)
 assert.ok(!canReviewBrandAccessRequest(dir,nila.id).allowed)
 assert.ok(!canViewBrandAccessRequest(dir,nila.id,loom.id).allowed)
})
for(const patch of [{name:''},{business:' '},{phone:'1x345678'},{phone:'1'},{link:'javascript:alert(1)'},{link:'https://user:pass@example.com'},{link:'https://127.0.0.1'},{link:'https://private.local'},{link:'https://example.com/?token=x'},{email:loom.email},{industry:'unlisted'},{state:'unlisted'},{country:'constructor'},{description:'x'.repeat(1501)},{consent:false}]) test('request validation '+JSON.stringify(patch).slice(0,56),()=>assert.throws(()=>cleanForm({...form,...patch},nila.email)))
test('submission retries, duplicate context and isolation across restore',async()=>{
 const {repo,service,storage,dir,submit}=setup()
 const id=await submit()
 assert.equal(repo.detail(id).revision,2);assert.equal(await submit(),id);await assert.rejects(submit('second'),/active/)
 await assert.rejects(service.submit(nila.id,nila.org,{...form,name:'changed'},'submit'),/already used/)
 await assert.rejects(service.submit(nila.id,loom.org,form,'other'),/denied/)
 assert.equal(new LocalAccessRepository(storage).current(nila.id,nila.org).id,id)
 assert.throws(()=>service.applicant(loom.id,id));assert.throws(()=>service.adminDetail(nila.id,id))
 assert.throws(()=>repo.index().query(dir,nila.id));assert.equal(service.applicant(nila.id,id).status,'pending')
})
test('transition matrix denies unlisted pairs, stale decisions, self-grants and partial changes',async()=>{
 const {repo,submit,service,change}=setup(),id=await submit()
 await assert.rejects(change(id,'approved'));await change(id,'review')
 for(const props of [{expected:2},{message:' '},{note:'x'.repeat(1501)}]) await assert.rejects(change(id,'approved',props))
 await assert.rejects(service.change(nila.id,id,{operation:'self',expected:3,next:'approved',message:'Yes',note:''}))
 assert.deepEqual(repo.detail(id).history.map(h=>h.to),['submitted','pending','review'])
 assert.equal(repo.detail(id).events.length,1)
 for(const terminal of ['rejected','revoked','withdrawn'])assert.deepEqual(transitions[terminal],[])
 assert.equal(Object.keys(transitions).length,statuses.length)
})
test('information, response, approval and revocation retain audit while projections omit notes',async()=>{
 const {repo,dir,submit,service,change}=setup(),id=await submit()
 await change(id,'review');await change(id,'information')
 await service.change(nila.id,id,{next:'pending',expected:4,operation:'response',message:'Applicant response',note:''})
 await change(id,'review',{operation:'second-review'})
 const approval={expected:6};await change(id,'approved',approval);await change(id,'approved',approval)
 assert.ok(access(dir,nila.id,nila.org,repo.grant(nila.id,nila.org)).allowed)
 assert.ok(!JSON.stringify(service.applicant(nila.id,id)).includes('Private review memo'))
 assert.equal(service.adminDetail(demoAdmin,id).history.at(-1).note,'Private review memo')
 await change(id,'revoked');assert.equal(access(dir,nila.id,nila.org,repo.grant(nila.id,nila.org)).reason,'revoked')
 const events=repo.detail(id).events
 assert.deepEqual(events.map(e=>e.type.split('.').pop()),['requested','information','approved','revoked'])
 assert.equal(new Set(events.map(e=>e.id)).size,4)
 assert.ok(!/memo|explanation|@|phone|response/i.test(JSON.stringify(events)))
 assert.equal(await change(id,'approved',approval),id);assert.equal(repo.detail(id).status,'revoked')
 assert.notEqual(await submit('new-request'),id)
})
test('rejection, applicant withdrawal, new application and private lazy pages',async()=>{
 const {repo,dir,reads,submit,service,change}=setup()
 const original=await submit();await change(original,'review');await change(original,'rejected')
 assert.ok(!access(dir,nila.id,nila.org,repo.grant(nila.id,nila.org)).allowed)
 const id=await submit('new');await service.change(nila.id,id,{next:'withdrawn',expected:2,operation:'withdraw',message:'',note:''})
 await service.submit(loom.id,loom.org,{...sampleForm(loom.org,loom.email),consent:true},'submit')
 reads.length=0
 const q=repo.index().query(dir,demoAdmin,'','',2,1)
 assert.equal(q.rows.length,1);assert.equal(q.pages,3);assert.equal(q.pending,1);assert.equal(q.completed,2)
 assert.deepEqual(Object.keys(q.rows[0]).sort(),['business','id','name','status','updated'])
 assert.equal(repo.index().query(dir,demoAdmin,'nila','rejected').total,1)
 assert.equal(repo.index().query(dir,demoAdmin,'missing').total,0)
 assert.ok(reads.every(k=>k===indexKey))
})
test('quota failure and unavailable persisted detail fail closed',async()=>{
 const {repo,submit,store,storage,change}=setup(),id=await submit()
 const previous=store.get(indexKey)
 const write=storage.setItem
 storage.setItem=(k,v)=>{if(k===indexKey)throw Error('Quota');write(k,v)}
 await assert.rejects(change(id,'review'),/Quota/)
 assert.equal(store.get(indexKey),previous);assert.equal(repo.detail(id).revision,2)
 store.delete(repo.index().entries.get(id).detailKey)
 assert.throws(()=>repo.detail(id),/unavailable/)
})


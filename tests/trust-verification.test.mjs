import test from 'node:test'
import assert from 'node:assert/strict'
import {fixtureDirectory,accounts,demoAdmin,sampleForm} from '../lib/trust-access/fixtures.ts'
import {canAccessBrandWorkspace,classifyEmail} from '../lib/trust-access/policy.ts'
import {readOrganizationWorkspace} from '../lib/trust-access/workspace.ts'
import {verification} from '../lib/trust-access/verification.ts'
import {LocalAccessRepository} from '../lib/trust-access/repository.ts'
import {RequestService} from '../lib/trust-access/requests.ts'
test('verified ownership may arrive after application; approval checks current subject and original email', async()=>{
 const directory=fixtureDirectory(demoAdmin), user=accounts[6], original=directory.user(user.id), storage=new Map()
 let identity={...original}
 const dir={...directory,user:id=>id===user.id?identity:directory.user(id)}
 const repo=new LocalAccessRepository({getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)})
 const service=new RequestService(dir,repo)
 const id=await service.submit(user.id,user.org,{...sampleForm(user.org,user.email),consent:true},'submit')
 assert.equal(repo.detail(id).verifiedEmail,null)
 await service.change(demoAdmin,id,{expected:2,next:'review',operation:'begin',message:'',note:''})
 const approve={expected:3,next:'approved',operation:'approve',message:'Access approved.',note:''}
 await assert.rejects(service.change(demoAdmin,id,approve),/denied/)
 identity={...original,email:'changed@lumen.example',verifiedEmail:'changed@lumen.example'}
 await assert.rejects(service.change(demoAdmin,id,approve),/denied/)
 identity={...original,verifiedEmail:user.email}
 await service.change(demoAdmin,id,approve)
 assert.equal(repo.detail(id).verifiedEmail,user.email)
 assert.ok(canAccessBrandWorkspace(dir,user.id,user.org,repo.grant(user.id,user.org)).allowed)
 assert.ok(!canAccessBrandWorkspace(dir,accounts[5].id,user.org,repo.grant(user.id,user.org)).allowed)
})
test('verification distinguishes business proof from individual approval and prior revocation',()=>{
 const dir=fixtureDirectory(),user=accounts[3],brand=accounts[1]
 const grant={orgId:user.org,userId:user.id,email:user.email,status:'active'}
 assert.deepEqual(verification(dir,user.id,user.org,grant,'approved'),{email:'verified',business:'pending',exception:'approved',classification:'individual-exception',request:'approved'})
 assert.equal(verification(dir,user.id,user.org,{...grant,status:'revoked'},'revoked').exception,'revoked')
 assert.equal(verification(dir,brand.id,brand.org).business,'verified')
 assert.equal(verification(dir,accounts[6].id,accounts[6].org).email,'unverified')
 assert.equal(classifyEmail('owner@ｃｃｂ.demo').kind,'invalid')
})
test('organization workspace excludes name collisions and cannot read private source after revocation',()=>{
 const dir=fixtureDirectory(),user=accounts[3]
 const grant={orgId:user.org,userId:user.id,email:user.email,status:'active'}
 const campaign={id:'c1',ownerBrandId:user.org,title:'Own campaign',status:'Open',privateNote:'private'}
 const scoped=readOrganizationWorkspace(dir,user.id,user.org,grant,()=>[campaign,{...campaign,id:'other',ownerBrandId:accounts[1].org},{...campaign,ownerBrandId:undefined}])
 assert.deepEqual(scoped.campaigns,[{id:'c1',title:'Own campaign',status:'Open'}])
 let reads=0
 assert.throws(()=>readOrganizationWorkspace(dir,user.id,user.org,{...grant,status:'revoked'},()=>{reads++;return []}))
 assert.equal(reads,0)
})


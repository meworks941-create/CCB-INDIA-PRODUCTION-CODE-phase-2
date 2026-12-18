import test from 'node:test'
import assert from 'node:assert/strict'
import {LocalAccessRepository,indexKey} from '../lib/trust-access/repository.ts'
import {RequestService} from '../lib/trust-access/requests.ts'
import {accounts,demoAdmin,fixtureDirectory,sampleForm} from '../lib/trust-access/fixtures.ts'
test('invalid operation keys and mismatched restored grants cannot publish eligibility',async()=>{
 const map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)}
 const repo=new LocalAccessRepository(storage),service=new RequestService(fixtureDirectory(demoAdmin),repo)
 const a=accounts[3],form={...sampleForm(a.org,a.email),consent:true}
 for(const op of [null,undefined,123,{},'','bad/op'])await assert.rejects(service.submit(a.id,a.org,form,op),/operation/)
 assert.equal(map.size,0)
 const id=await service.submit(a.id,a.org,form,'submit')
 const stored=JSON.parse(map.get(indexKey))
 stored.entries[0].grant={status:'active',orgId:a.org,userId:a.id,email:a.email,requestId:id,revision:2}
 storage.setItem(indexKey,JSON.stringify(stored))
 assert.throws(()=>repo.grant(a.id,a.org),/unavailable/)
})


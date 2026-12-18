// Offline check of private, aggregate-only Chromium evidence. This never logs participant data.
import {readFile,readdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {authenticatedPages} from '../lib/foundation/workspace-navigation.ts'

const root='.tmp/ig-restoration/'
const json=async path=>JSON.parse(await readFile(root+path+'.json','utf8'))
const widths=[1440,375]
const results={sessions:0,visits:0,viewports:0,expandedVisits:0,desktopOpened:0,mobileOpened:0,roleVisits:{creator:0,brand:0,agent:0},before:0,after:0}
for(let i=0;i<10;i++){
 const role=i<4?'creator':i<7?'brand':'agent'
 const expected=authenticatedPages(role)
 const rows=await json('after/'+i)
 const details=await json('disclosures-'+i)
 assert.equal(rows.length,expected.length)
 assert.deepEqual(rows.map(r=>r.page).sort(),[...expected].sort())
 assert.equal(new Set(details.map(x=>x.page)).size,details.length)
 for(const r of rows){
  assert.equal(r.role,role)
  assert.equal(r.account,i)
  assert.ok(r.ready&&r.clean&&r.pass)
  results.visits++
  results.roleVisits[role]++
  for(const w of widths){
   assert.ok(r[w].heading&&r[w].overflow<=1)
   assert.equal(r[w].unnamed,0)
   assert.equal(r[w].small,0)
   results.viewports++
   if([1,4,7].includes(i)){
    const file=root+'after/'+i+'-'+r.page.replace(/[^a-zA-Z0-9]/g,'-')+'-'+w+'.png'
    const bytes=await readFile(file)
    assert.equal(bytes.readUInt32BE(16),w)
    assert.equal(bytes.readUInt32BE(20),w===375?844:1050)
    results.after++
   }
  }
  if(r.shape.details){
   const check=details.find(x=>x.page===r.page)
   assert.ok(check?.pass,i+' '+r.page)
   assert.deepEqual(check.counts.map(c=>c.size),widths)
   for(const c of check.counts){
    assert.ok(c.fit&&c.toggled>0&&!c.failed)
    results[c.size===375?'mobileOpened':'desktopOpened']+=c.toggled
   }
   results.expandedVisits++
  }
 }
 results.sessions++
}
results.before=(await readdir(root+'before')).filter(f=>f.endsWith('.png')).length
assert.equal(results.before,18)
assert.equal(results.after,264)
for(const i of [0,1]){
 const analytics=await json('analytics-'+i)
 assert.equal(analytics.length,13)
 assert.ok(analytics.every(r=>r.ok&&!r.review))
 assert.equal((await json('controls')).filter(x=>x[0]===i).length,16)
}
assert.deepEqual(await json('named'),['Request permission','Withdraw request','Request permission','Reject','Request permission','Approve','Revoke approval'])
assert.equal((await json('consent')).length,2)
for(const i of [3,4,7])assert.ok((await json('network-'+i)).includes('Foreign Creator analytics absent'))
await writeFile('docs/ccb-engineering/F02-product-design/restoration/surface-totals.json',JSON.stringify(results,null,2)+'\n')
console.log(results)

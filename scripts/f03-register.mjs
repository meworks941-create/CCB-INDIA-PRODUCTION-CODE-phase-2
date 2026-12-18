// Index the private, locally reviewed captures. Geometry is a safeguard, not design approval.
import assert from 'node:assert/strict'
import {readFile,writeFile,access,readdir} from 'node:fs/promises'
import {authenticatedPages} from '../lib/foundation/workspace-navigation.ts'
const dir='.tmp/ig-restoration/f03/after/'
const rows=[['Workspace','Page','Review focus','Desktop','Mobile','Appearance','Measured widths','Evidence stem','Review boundary']]
const read=async name=>JSON.parse(await readFile(dir+name,'utf8'))
let samples=0
for(const [index,kind] of [[1,'creator'],[4,'brand'],[7,'agent']]){
 for(const page of authenticatedPages(kind)){
  const stem=index+'-'+page.replace(/[^a-zA-Z0-9]/g,'-')
  const row=await read(stem+'.json')
  assert.equal(row.page,page)
  assert.equal(row.role,kind)
  const entries=Object.entries(row.sizes)
  for(const [width,r] of entries){
   assert.ok(r.overflow<=0&&!r.error&&!r.bad.length&&!r.tiny,stem+' '+width)
   assert.equal(r.dark,[375,430,1024,1280].includes(+width))
   if(r.compare)assert.ok(r.compare[0]<=r.compare[1]+1&&r.compare[2])
  }
  for(const size of [1440,375])await access(dir+stem+'-'+size+'.png')
  samples+=entries.length
  const review=/Drafts|Studio|Calendar|Pricing|Quotes|Templates|Quotations|Profitability/.test(page)?'D04 library and editor':
   /Overview|Growth|Analytics|Intelligence|Audience|Market|Improve|Weekly plan/.test(page)&&kind==='creator'?'D02 metric hierarchy and analytical controls':
   /Sharing|Settings|Connections|Discover/.test(page)?'D05 privacy and profile actions':
   /Campaigns|Applications|Comparison|Evaluation|Recommended|Collaborations|Passport|Relationships/.test(page)?'D06 commercial decisions':
   page==='Copilot'?'D07 guidance':'D01 shared controls and D03 layout'
  rows.push([kind,page,review,'1440 light','375 dark','System emulation',Object.keys(row.sizes).join(' '),stem,'Sampled rendered state. No owner sign-off.'])
 }
}
assert.equal(rows.length,133)
await writeFile('docs/ccb-engineering/F03-frontend-refinement/pages.csv',rows.map(r=>r.map(x=>JSON.stringify(x)).join(',')).join('\n')+'\n')
const extra=(await readdir(dir)).filter(n=>/^[0235689]-.*\.json$/.test(n))
for(const file of extra)for(const r of Object.values((await read(file)).sizes))assert.ok(!r.error&&!r.bad.length&&!r.tiny&&r.overflow<=0)
console.log('Destinations',rows.length-1,'width samples',samples,'additional account screens',extra.length)
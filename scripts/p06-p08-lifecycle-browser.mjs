import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {verifyBrandBrowser} from './brand-browser-harness.mjs'
import {workspaceHref} from '../lib/foundation/workspace-navigation.ts'

const base=process.env.CCB_BRAND_DASHBOARD_URL??'http://127.0.0.1:3272'
assert.match(base,/^http:\/\/127\.0\.0\.1:\d+$/)
process.env.CCB_BRAND_DASHBOARD_URL=base
const manifest=JSON.parse(await readFile(join(homedir(),'CCB-Internal-P02','ccb-demo-credentials.json'),'utf8'))
assert.equal(manifest.project,'https://xwywyiinrwjelzcwwgyb.supabase.co')
const {inventory}=JSON.parse(await readFile('docs/ccb-engineering/P02-identity-provisioning/security.json','utf8'))
let resume=process.env.CCB_LIFECYCLE_RESUME
for(const [owner,creator] of [[4,0],[7,1]]){
 const org=inventory[owner].kind,title='Internal P05–P08 lifecycle · '+org+' 01'
 const run=async(index,route,step,task)=>{
  if(resume && resume!==org+'/'+step)return
  resume=undefined
  console.log(org,step)
  await verifyBrandBrowser('P07-collaboration-execution',async({js,send,wait,click,check,width,capture,noOverflow})=>{
   await send('Page.enable');await send('Runtime.enable');await send('Network.enable');await width(1440)
   const go=path=>send('Page.navigate',{url:base+path})
   const field=async(sel,value)=>js(`(()=>{const x=document.querySelector(${JSON.stringify(sel)});Object.getOwnPropertyDescriptor(Object.getPrototypeOf(x),'value').set.call(x,${JSON.stringify(value)});x.dispatchEvent(new Event(x.tagName==='SELECT'?'change':'input',{bubbles:true}))})()`)
   await go(index===creator?'/login':'/'+org+'-access')
   await wait('!!document.querySelector("[name=email]")')
   const account=manifest.accounts[index]
   await field('[name=email]',account.email);await field('[name=password]',account.password);await js('document.querySelector("form").requestSubmit()')
   await wait('!!document.querySelector(".app-shell")')
   await go(workspaceHref(inventory[index].id,route))
   await check('document.body?.innerText.includes('+JSON.stringify(title)+')')
   const snap=async(label)=>{for(const size of [1440,375]){await width(size);await noOverflow();await capture(org+'-'+label+'-'+size+'.png')}await width(1440)}
   const has=text=>'document.body.innerText.toLowerCase().includes('+JSON.stringify(text.toLowerCase())+')'
   await task({js,click,check,wait,field,snap,has})
  },{commandTimeoutMs:30000})
 }
 await run(owner,'Applications','application review',async({js,click,check,field,snap,has})=>{
  const row=`[...document.querySelectorAll('tbody tr')].find(x=>x.innerText.includes(${JSON.stringify(title)}))`
  const press=label=>js(row+`.querySelectorAll('button') && Array.from(`+row+`.querySelectorAll('button')).find(x=>x.innerText===${JSON.stringify(label)}).click()`)
  await snap('applicants')
  if(await js(row+'.innerText.includes("Under review") && '+row+'.querySelector("td:last-child").innerText.includes("Shortlist")')){
   await press('Shortlist');await click('[role=dialog] button','Confirm decision');await check(row+'?.innerText.includes("Select creator")')
  }
  if(await js(row+'.querySelector("td:last-child").innerText.includes("Select creator")')){
   await press('Select creator');await js('document.querySelector("[role=dialog] input[type=checkbox]").click()');await click('[role=dialog] button','Confirm decision');await check(row+'?.innerText.includes("Accepted")')
  }
 })
 const offer=async(index,version,amount)=>run(index,'Collaborations','offer '+version,async({js,check,field,click,has,snap})=>{
  await check(has(title))
  if(!await js('!!document.querySelector("textarea[name=contentInstructions]")'))return
  if(!await js(has('Send version '+version)))return
  await field('[name="requirements-0"]','Publish the internally reviewed test reel.')
  await field('[name="dueDate-0"]','2027-01-07');await field('[name="unitAmount-0"]',amount)
  await js('document.querySelector("[name=publication-0]").click()')
  await field('[name=revisionAllowance]','1');await field('[name=contentInstructions]','Clearly marked internal collaboration verification.')
  await field('[name=expiresAt]','2027-01-04T15:00');await snap('offer-'+version)
  await click('button','Send version '+version)
  try{await check(has('Current offer · revision '+version))}catch(error){
   console.error(await js('[...document.querySelectorAll("[role=status], [role=alert], input:invalid,textarea:invalid")].map(el=>el.validationMessage||el.innerText)'))
   throw error
  }
 })
 await offer(owner,1,'500');await offer(creator,2,'525')
 for(const index of [owner,creator])await run(index,'Collaborations','accept '+inventory[index].kind,async({js,check,click,has,snap})=>{
  await check('document.querySelector("article") && ('+has('Current offer · revision 2')+'||'+has('Terms agreed')+')')
  if(await js(has('Terms agreed')))return
  await js('[...document.querySelectorAll("label")].filter(x=>x.innerText.includes("I confirm I can meet")||x.innerText.includes("I reviewed the listed")).forEach(x=>{const b=x.querySelector("input");if(b&&!b.checked)b.click()})')
  await click('button','Explicitly accept revision 2');await check(has(index===owner?'awaiting confirmation':'Terms agreed'))
  if(index===creator)await snap('agreement')
 })
 for(const [who,step] of [[creator,'submit'],[owner,'revise'],[creator,'resubmit'],[owner,'approve'],[creator,'finish']]){
  await run(who,'Content Approvals',step,async({js,wait,click,check,field,has,snap})=>{
   const unit='[data-testid=b11-unit]'
   await check('!!document.querySelector('+JSON.stringify(unit)+')')
   const body=await js('document.body.innerText')
   if(step==='submit'){
    if(body.includes('Start execution')){await click('button','Start execution');await check(has('Submit for delivery'))}
    if(!await js(has('Submit for delivery')))return
   }
   if(step==='submit'||step==='resubmit'){
    const label=step==='submit'?'Submit for delivery':'Submit revised version'
    if(!await js(has(label)))return
    await field(unit+' [name=reference]','https://example.com/ccb-internal/'+org+'/'+step);await field(unit+' [name=description]','Internal '+step+' for lifecycle verification.')
    await click(unit+' button',label);await check(has(step==='submit'?'Current submission v1':'Current submission v2'))
   }
   if(step==='revise'||step==='approve'){
    const label=step==='revise'?'Request revision':'Approve v2'
    if(!body.includes(label)||step==='revise'&&body.includes('Current submission v2'))return
    await field(unit+' [name=feedback]',step==='revise'?'Internal revision requested.':'Internal version two approved.')
    await snap(step);await click(unit+' button',label);await check(has('Execution updated.'))
   }
   if(step==='finish'){
    if(body.includes('Record creator-reported publication')){
     await field(unit+' [name=publication]','https://example.com/ccb-internal/'+org+'/published')
     await click(unit+' button','Record creator-reported publication');await check(has('Ready for Creator completion'))
    }
    if(await js(has('Ready for Creator completion'))){await click('button','Complete collaboration');await check(has('Leave a review'))}
    await snap('completion')
   }
  })
 }
 for(const index of [creator,owner])await run(index,'Reviews','feedback '+inventory[index].kind,async({js,check,click,has,field,snap})=>{
  await check('!!document.querySelector("button.small-button.primary") || '+has('Your review'))
  if(!await js(has('Your review'))){
   await click('button','Leave a review');await js(`document.querySelector('input[name="rating"][value="5"]').click()`)
   await field('form[aria-label="Collaboration review"] textarea','Internal test feedback on this completed collaboration.')
   await click('button','Submit review');await check(has('Your review'))
  }
  if(index===owner)await check(has('Partner review'))
  await snap('feedback-'+inventory[index].kind)
 })
}


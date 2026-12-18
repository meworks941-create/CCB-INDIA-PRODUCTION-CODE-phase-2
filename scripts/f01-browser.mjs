import {manifest,inventory,session,workspaceHref,directory} from './f01-session.mjs'
import {readFile,writeFile} from 'node:fs/promises'
import {authenticatedPages} from '../lib/foundation/workspace-navigation.ts'
import {setTimeout as delay} from 'node:timers/promises'
import {withReviewer} from './f01-reviewer.mjs'
if(process.argv.includes('--admin')){
 for(const [right,path,title] of [['access.review','/brand-verification?review=1','Review access requests'],['moderation.review','/demo-admin/moderation','Trust & Access'],['finance.inspect','/demo-admin/finance','Financial Management'],['events.inspect','/demo-admin/operations','Processing status']]){
  await withReviewer(right,async user=>{
   await session(user,async({check,go,js,click,has,snap})=>{
    await check('!document.querySelector("[name=email]")&&document.body.innerText.length>10')
    await go(path)
    await check(has(title))
    await check('!'+has('finance.refund.execute')+'&&!'+has('Replay notification job'))
    if(right==='events.inspect')await click('summary','Retention preview')
    if(right==='finance.inspect')await check(has('Current permissions'))
    await snap(right)
   })
  })
 }
}else{
 const prefix=process.argv.includes('--acceptance')?'acceptance-':''
 const indexes=process.argv.slice(2).filter(x=>x!=='--acceptance').map(Number)
 for(const i of indexes){
  const p=inventory[i]
  console.log('Participant',i,p.kind)
  const results=(prefix||process.env.F01_RESUME)?JSON.parse(await readFile(directory+'/'+prefix+'participant-'+i+'.json','utf8').catch(()=>'[]')):[]
  await session(manifest.accounts[i],async({check,go,js,field,click,has,snap,width,capture,noOverflow,wait})=>{
   await check('!!document.querySelector(".app-shell")')
   const all=authenticatedPages(p.kind)
   const primary=[0,4,7].includes(i)
   const pages=primary?all:['Overview','Notifications','Messages','Settings']
   for(const page of pages){
    if(results.some(x=>x.page===page))continue
    const t=Date.now()
    await go(workspaceHref(p.id,page))
    const label=page.toLowerCase().replaceAll(/[^a-z0-9]+/g,'-')
    let retries=0
    const opened='new URL(location.href).searchParams.get("page")==='+JSON.stringify(page)+'&&!!document.querySelector(".app-shell")'
    while(true){
     try{await check(opened);break}catch(err){
      if(retries++>=2)throw err
      console.log('Retrying workspace navigation',i,page)
      await go(workspaceHref(p.id,page))
     }
    }
    if(page!=='Overview')await check('document.querySelector("[data-workspace-page]")?.dataset.workspacePage==='+JSON.stringify(page))
    if(page==='Overview')await check(has(p.kind==='creator'?'Creator business pulse':'Instagram sharing paused for provider review'))
    if(['Drafts','Content Studio'].includes(page)&&p.kind==='creator')await check(has('Save draft'))
    if(page==='Messages')await check(has('Search by participant'))
    if(page==='Notifications')await check('!!document.querySelector("[data-testid=e11-inbox][data-loaded=true]")')
    if(page==='Settings')await check(has('Password recovery'))
    if(['Quotations','Profitability','Templates'].includes(page)||page==='Drafts'&&p.kind!=='creator'){
     await check('!!document.querySelector("[data-tool] form button:enabled")')
     await check('!document.querySelector("[data-tool] form").checkValidity()')
     await click('[data-tool] button','View archive')
     await check(has('View active'))
     await click('[data-tool] button','View active')
     await check('!!document.querySelector("[data-tool] form button:enabled")')
    }
    if(page==='Profitability'){
     await field('[data-tool] input[inputmode=decimal]','100.00')
     await check(has('Estimated profit'))
    }
    if(page==='Passport'||page==='Campaign reporting'||page==='Creator CRM'){
     await check(has('Manage collaborations')+'&&!'+has('Loading authorized history'))
     await field('[aria-label="Contract history"] input[type=search]','no-match-f01')
     await check(has('No matching records'))
     await click('[aria-label="Contract history"] button','Reset filters')
    }
    if(page==='Subscription')await check(has('Billing history'))
    if(page==='Messages'&&primary){
     await field('input[placeholder][type=search],input[type=search]','')
    }
    await delay(425)
    await check('!'+has('Fictional worked example')+'&&!'+has('Switch scenario'))
    const controls=await js('document.querySelectorAll("button:not([disabled]),input,select,textarea").length')
    const unavailable=await js(has('awaiting integration'))
    const issues=[]
    for(const size of [1440,375]){
     await width(size)
     await delay(80)
     const extra=await js('document.documentElement.scrollWidth-document.documentElement.clientWidth')
     if(extra>1)issues.push({size,extra})
     else await noOverflow()
     if(primary&&['Overview','Messages','Notifications','Settings','Drafts','Quotations','Profitability','Templates','Campaign reporting','Campaign Payments','Earnings','Passport','Collaborations','Creator CRM','Creator Comparison','Discover Brands','Content Approvals','Subscription','My Applications','Campaigns'].includes(page))
       await capture(prefix+p.kind+'-'+label+'-'+size+'.png')
    }
    await width(1440)
    results.push({page,retries,ms:Date.now()-t,controls,unavailable,issues})
    await writeFile(directory+'/'+prefix+'participant-'+i+'.json',JSON.stringify(results,null,2))
   }
  },p.kind)
 }
}


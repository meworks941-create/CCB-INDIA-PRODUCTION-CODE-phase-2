import {session} from './f01-session.mjs'
import {withReviewer} from './f01-reviewer.mjs'
import {internal} from './p09-internal.mjs'
import {setTimeout as delay} from 'node:timers/promises'
import assert from 'node:assert/strict'

assert.ok(process.argv.includes('--approved-visual-only'))
const roles=[
 ['access.review','/brand-verification?review=1','Review access requests'],
 ['moderation.review','/demo-admin/moderation','Trust & Access'],
 ['finance.inspect','/demo-admin/finance','Financial Management'],
 ['events.inspect','/demo-admin/operations','Processing status']
]
const verification=async right=>{
 const db=await internal()
 try{
  return (await db.query(`select p.status='revoked' and g.revoked_at is not null and u.banned_until>now() as closed
  from auth.users u join ccb_core.app_accounts a on a.auth_user_id=u.id
  join ccb_private.admin_principals p on p.account_id=a.id
  join ccb_private.admin_permission_grants g on g.admin_id=p.id
  where u.email like 'ccb-f02-%@example.com' and g.permission_key=$1`,[right])).rows
 }finally{await db.end()}
}
for(const [right,path,title] of roles){
 const retry=process.argv.includes('--approved-events-retry')
 if(retry&&right!=='events.inspect')continue
 const prior=await verification(right)
 if(retry)assert.deepEqual(prior,[{closed:true}])
 else if(prior.length){assert.ok(prior.every(x=>x.closed));console.log(right,'previously closed, skipping');continue}
 await withReviewer(right,async user=>{
  await session(user,async({check,go,js,has,capture,width,send})=>{
   await check('document.readyState==="complete"&&!document.querySelector("[name=email]")&&document.body?.innerText.length>10')
   await go(path)
   await check(has(title))
   await check('!'+has('finance.refund.execute')+'&&!'+has('Replay notification job'))
   if(right==='finance.inspect')await check(has('Current permissions'))
   await check('!!document.querySelector("[data-appearance-mode=system]")')
   await delay(500)
   const overflow=[]
   for(const mode of ['light','dark']){
    await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:mode},{name:'prefers-reduced-motion',value:'reduce'}]})
    await check((mode==='light'?'!':'')+'document.documentElement.classList.contains("dark")')
    for(const size of [1440,1024,768,430,390,360,320,375]){
     await width(size);await delay(80)
     const extra=await js('document.documentElement.scrollWidth-document.documentElement.clientWidth')
     if(extra>0)overflow.push([size,extra])
     if([1440,375].includes(size))await capture('admin-'+right+'-'+mode+'-'+size+'.png')
    }
   }
   console.log(right,'16 width/theme checks, overflow',JSON.stringify(overflow))
  },'creator','F02-product-design')
 },'f02')
 assert.deepEqual(await verification(right),[...prior,{closed:true}])
}

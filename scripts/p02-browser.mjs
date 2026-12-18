import { homedir } from 'node:os'
import { join } from 'node:path'
import { readFile,writeFile } from 'node:fs/promises'
import { verifyBrandBrowser } from './brand-browser-harness.mjs'
import assert from 'node:assert/strict'

const base=process.env.CCB_BRAND_DASHBOARD_URL
assert.ok(base && /^http:\/\/127\.0\.0\.1:\d+$/.test(base))
const data=JSON.parse(await readFile(join(homedir(),'CCB-Internal-P02','ccb-demo-credentials.json'),'utf8'))
assert.equal(data.project,'https://xwywyiinrwjelzcwwgyb.supabase.co')
const timings={},inventory=[]
const record=(key,start)=>(timings[key]??=[]).push(Math.round(performance.now()-start))
await verifyBrandBrowser('P02-identity-provisioning',async({send,js,wait,check,width,noOverflow,capture})=>{
 await send('Page.enable')
 const go=path=>send('Page.navigate',{url:base+path})
 const ready=()=>wait('document.readyState==="complete"')
 const set=(name,value)=>js('document.querySelector('+JSON.stringify('[name="'+name+'"]')+').value='+JSON.stringify(value))
 const submit=()=>js('document.querySelector("form.demo-login-form").requestSubmit()')
 const menu=()=>js('document.querySelector(".account-menu").open=true')
 const logout=async()=>{await menu();await js('document.querySelector(".account-menu form").requestSubmit()');await check('location.pathname==="/login" && !!document.querySelector("[name=email]")')}
 for (const [index,row] of data.accounts.entries()){
   const representative=row.email.includes('01@'), startPage=row.kind==='creator'?'/login':'/'+row.kind+'-access'
   const num=row.email.split('@')[0].slice(-2),name='CCB '+row.kind[0].toUpperCase()+row.kind.slice(1)+' '+num
   const identity='document.querySelector(".app-shell")?.dataset.workspace==='+JSON.stringify(row.kind)+' && document.querySelector("h1")?.textContent==='+JSON.stringify(name)
   const login=async(path)=>{
     await go(path);await ready();await wait('!!document.querySelector("[name=email]")');await set('email',row.email);await set('password',row.password)
     const t=performance.now();await submit();await check(identity);record('loginAndWorkspace',t)
   }
   await width(index%2?375:1440)
   await login(representative?'/register?kind='+row.kind:startPage)
   if(representative){
     for(const size of [1440,375]){await width(size);await noOverflow();await capture(size+'-'+row.kind+'-overview.png')}
     await js('document.querySelector("[aria-label=\'Open navigation\']").click()')
     await check('!!document.querySelector(".sidebar.mobile-open")')
     await js('document.querySelector(".mobile-shade").click()')
     await js('[...document.querySelectorAll("button")].find(b=>b.textContent==="Edit profile").click()')
     await wait('!!document.querySelector("[name=location]")')
     const before=await js('document.querySelector("[name=location]").value')
     const marker='P02 internal verification'
     await set('location',marker);const t=performance.now();await submit();await check('document.querySelector("[role=status]")?.textContent==="Profile saved."');record('profileEditThroughUI',t)
     await go('/');await check(identity+' && document.body.innerText.includes("P02 internal verification")')
     await logout();await login(startPage);await check('document.body.innerText.includes("P02 internal verification")')
     await go('/?view=Settings');await wait('!!document.querySelector("[name=location]")');await set('location',before);await submit();await check('document.querySelector("[role=status]")?.textContent==="Profile saved."')
     await go('/?view=Connections');await check('document.querySelector("h1")?.textContent==="Professional connections"')
     await go('/brand-verification?review=1');await check('document.body.innerText.includes("404")')
     await go('/?participant=00000000-0000-4000-8000-000000000000');await check('document.querySelector("h1")?.textContent==="Workspace access unavailable"')
     await go('/');await check(identity)
   }
   inventory.push({email:row.email,kind:row.kind,workspace:name,eligible:true})
   await logout()
   if(representative){
    await go(startPage);await ready();await wait('!!document.querySelector("[name=email]")');await set('email',row.email);await set('password','invalid-internal-test');await submit()
    await check('document.querySelector("[role=alert]")?.textContent.includes("not accepted")')
   }
 }
})
const stats=Object.fromEntries(Object.entries(timings).map(([k,v])=>{v.sort((a,b)=>a-b);return [k,{samples:v.length,median:v[Math.ceil(.5*v.length)-1],p95:v[Math.ceil(.95*v.length)-1]}]}))
await writeFile('docs/ccb-engineering/P02-identity-provisioning/browser.json',JSON.stringify({inventory,milliseconds:stats},null,2))

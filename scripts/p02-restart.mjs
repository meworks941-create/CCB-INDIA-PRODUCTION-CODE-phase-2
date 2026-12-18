import {homedir} from 'node:os'
import {join} from 'node:path'
import {readFile,writeFile,unlink} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {verifyBrandBrowser} from './brand-browser-harness.mjs'
const mode=process.argv[2],state='.tmp/p02-restart-state.json'
assert.ok(mode==='prepare'||mode==='verify')
assert.match(process.env.CCB_BRAND_DASHBOARD_URL??'',/^http:\/\/127\.0\.0\.1:\d+$/)
const manifest=JSON.parse(await readFile(join(homedir(),'CCB-Internal-P02','ccb-demo-credentials.json'),'utf8'))
const {email,password}=manifest.accounts[9]
const marker='P02 restart verification'
await verifyBrandBrowser('P02-identity-provisioning',async({base,send,js,check,wait})=>{
 await send('Page.enable');await send('Page.navigate',{url:base+'/agent-access'});await wait('document.readyState==="complete" && !!document.querySelector("[name=email]")')
 await js('document.querySelector("[name=email]").value='+JSON.stringify(email))
 await js('document.querySelector("[name=password]").value='+JSON.stringify(password))
 await js('document.querySelector("form.demo-login-form").requestSubmit()')
 await check('document.querySelector("h1")?.textContent==="CCB Agent 03"')
 await send('Page.navigate',{url:base+'/?view=Settings'})
 await wait('!!document.querySelector("[name=location]")')
 const location=await js('document.querySelector("[name=location]").value')
 if(mode==='prepare'){assert.notEqual(location,marker);await writeFile(state,JSON.stringify({location,base}),{flag:'wx'})}
 const previous=JSON.parse(await readFile(state,'utf8'))
 if(mode==='verify'){assert.notEqual(previous.base,base);assert.equal(location,marker)}
 await js('document.querySelector("[name=location]").value='+JSON.stringify(mode==='prepare'?marker:previous.location))
 await js('document.querySelector("form.demo-login-form").requestSubmit()')
 await check('document.querySelector("[role=status]")?.textContent==="Profile saved."')
 if(mode==='verify')await unlink(state)
})

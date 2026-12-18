import {session,manifest,inventory,workspaceHref} from './f01-session.mjs'
import {setTimeout as delay} from 'node:timers/promises'
for(const i of [4,7,0]){
 const p=inventory[i]
 await session(manifest.accounts[i],async({go,check,js,field,noOverflow,width,click,has})=>{
  await check('!!document.querySelector(".app-shell")')
  await go(workspaceHref(p.id,i?'Campaign reporting':'Passport'))
  await check('!!document.querySelector(".ig-agreement progress")')
  const sel='select[aria-label="Compare delivery"]'
  for(const name of ['approved','published','completed']){
   await field(sel,name)
   await check('[...document.querySelectorAll(".ig-agreement progress")].every(x=>x.getAttribute("aria-label").endsWith("'+name+'") && x.value>=0 && x.value<=x.max)')
   await check('(()=>{const items=[...document.querySelectorAll(".ig-agreement progress")];return items[0].parentElement.parentElement.innerText.includes(items.reduce((s,x)=>s+x.value,0)+" of "+items.reduce((s,x)=>s+x.max,0)+" deliverables")})()')
  }
  await width(375);await delay(200)
  await js('document.querySelector(".ig-agreement").click()')
  await check('!!document.querySelector("article:target")')
  await noOverflow()
  await click('main summary','Delivery details')
  await check('!!document.querySelector("main article details[open]")')
  console.log(i,'comparison and delivery details passed')
 },p.kind,'F02-product-design')
}

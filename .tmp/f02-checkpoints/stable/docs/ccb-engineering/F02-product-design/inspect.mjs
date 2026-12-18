// F02 read-only design study. Do not store account names, page text or identifiers.
import {session,inventory,manifest,workspaceHref} from '../../../scripts/f01-session.mjs'
import {authenticatedPages} from '../../../lib/foundation/workspace-navigation.ts'
import {setTimeout as delay} from 'node:timers/promises'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const selected=[['Overview','Growth Analytics','Content Studio','Sharing','Earnings','Settings'],['Overview','Discover Creators','Campaigns','Messages','Campaign Payments'],['Overview','Discover Brands','Applications','Creator Comparison']]
for(const i of [0,4,7]){
 const {kind,id}=inventory[i],pages=authenticatedPages(kind)
 const results=[]
 await session(manifest.accounts[i],async({check,go,js,width,noOverflow})=>{
  await check('!!document.querySelector(".app-shell")')
  for(const page of selected[[0,4,7].indexOf(i)]){
   assert.ok(pages.includes(page),page)
   await width(1440)
   await go(workspaceHref(id,page))
   await check('!!document.querySelector(".app-shell")&&new URL(location.href).searchParams.get("page")==='+JSON.stringify(page))
   await delay(1900)
   for(const size of [1440,375]){
    await width(size);await delay(200);await noOverflow()
    results.push({page,width:size,...await js(`(()=>{const root=document.querySelector('[data-workspace-page]')??document.querySelector("main")??document.body;const els=q=>[...root.querySelectorAll(q)].filter(el=>el.getClientRects().length);return {pageHeight:document.documentElement.scrollHeight,headingCount:els('h1,h2,h3').length,controls:els('button,a,input,select,textarea,summary').length,tables:els('table').length,compact:els('button,a,input,select,textarea,summary').filter(el=>el.getBoundingClientRect().height<32).length,bodyFont:getComputedStyle(root).fontFamily}})()`)})
   }
   await writeFile(new URL('study-'+kind+'.json',import.meta.url),JSON.stringify({pages,results},null,2)+'\n')
   console.log(kind,page)
  }
 },kind)
}

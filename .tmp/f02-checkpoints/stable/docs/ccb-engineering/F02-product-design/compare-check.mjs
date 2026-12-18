import {verifyBrandBrowser} from '../../../scripts/brand-browser-harness.mjs'
import {setTimeout as delay} from 'node:timers/promises'
await verifyBrandBrowser('F02-product-design',async({send,js,width,check,noOverflow,capture})=>{
 await send('Page.enable');await send('Runtime.enable');await send('Network.enable')
 await width(1680)
 await send('Page.navigate',{url:new URL('compare.html',import.meta.url).href})
 await check('document.images.length===3')
 for(const i of [0,1,2,3,4,5,6,7,8,9]){
  for(const mobile of [false,true]){
   await js('sel.value="'+i+'";if(!!document.body.className!=='+mobile+')mob.click();draw()')
   await check('[...document.images].every(x=>x.complete&&x.naturalWidth==='+ (mobile?390:1440)+')')
   await noOverflow()
   if([0,3].includes(i)){
    await delay(120)
    await capture('compare-'+(i?'agent':'creator')+(mobile?'-mobile':'')+'.png')
   }
  }
 }
 await width(360);await noOverflow()
 await js('document.querySelector("article a:last-of-type").click()')
 await check('!!document.querySelector(".privacy")')
 await width(1440)
 await js('$(".phone").click()')
 await check('!!$("iframe")')
 await delay(600)
 await capture('embedded.png')
})

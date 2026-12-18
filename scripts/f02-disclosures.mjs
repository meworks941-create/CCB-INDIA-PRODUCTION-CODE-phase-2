import {session,manifest,inventory,workspaceHref} from './f01-session.mjs'
import {readFile,writeFile} from 'node:fs/promises'
import {setTimeout as delay} from 'node:timers/promises'
const root='.tmp/ig-restoration/'
for(const i of process.argv.slice(2).filter(x=>/^\d$/.test(x)).map(Number)){
 const p=inventory[i],file=root+'disclosures-'+i+'.json'
 const expected=JSON.parse(await readFile(root+'after/'+i+'.json','utf8')).filter(x=>x.shape?.details)
 const verified=JSON.parse(await readFile(file,'utf8').catch(()=>'[]')).filter(x=>x.pass&&!process.argv.includes('--page='+x.page))
 await session(manifest.accounts[i],async({go,check,js,width,send})=>{
  await check('!!document.querySelector(".app-shell")')
  for(const {page,shape} of expected){
   if(verified.some(r=>r.page===page))continue
   const result={page,pass:false,counts:[]}
   try{
    await go(workspaceHref(p.id,page))
    await check('document.querySelectorAll("main details").length>='+shape.details+'&&new URL(location.href).searchParams.get("page")==='+JSON.stringify(page))
    for(const [size,mode] of [[1440,'light'],[375,'dark']]){
     await width(size)
     await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:mode},{name:'prefers-reduced-motion',value:'reduce'}]})
     await delay(300)
     const counts=await js(`(()=>{
      const groups=[...document.querySelectorAll("main details")],initial=groups.map(d=>d.open)
      let toggled=0,failed=0
      for(const d of groups){
       const s=d.querySelector(':scope > summary')
       if(!s||!s.checkVisibility())continue
       if(d.open)s.click()
       s.click()
       if(!d.open)failed++
       else toggled++
      }
      return {initial,toggled,failed}
     })()`)
     await delay(250)
     const fit=await js('document.documentElement.scrollWidth<=document.documentElement.clientWidth+1')
     await js('[...document.querySelectorAll("main details")].forEach((d,j)=>{d.open=!!'+JSON.stringify(counts.initial)+'[j]})')
     result.counts.push({size,toggled:counts.toggled,failed:counts.failed,fit})
    }
    result.pass=result.counts.every(c=>c.toggled&&c.fit&&!c.failed)
   }catch(e){result.error=e.name}
   verified.push(result)
   if(!result.pass)console.log(i,page,result.counts,result.error)
   await writeFile(file,JSON.stringify(verified))
  }
 },p.kind,'F02-product-design')
 console.log(i,verified.filter(r=>r.pass).length,'/',expected.length)
}

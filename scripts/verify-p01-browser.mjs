import { verifyBrandBrowser } from './brand-browser-harness.mjs'
await verifyBrandBrowser('P01-supabase-foundation',async({base,send,js,check,width,noOverflow,capture})=>{
  await send('Page.enable'); await send('Runtime.enable')
  for (const size of [1440,375]) {
    await width(size)
    for (const [route,title] of [['/?workspace=agent','Creator sign-in'],['/brand-access','Brand sign-in'],['/agent-access','Agent sign-in'],['/account-recovery','Recover your account']]) {
      await send('Page.navigate',{url:base+route})
      await check('document.readyState==="complete" && document.querySelector("h1")?.innerText==='+JSON.stringify(title))
      await check('!!document.querySelector("input[type=password]") && !document.body.innerText.includes("Continue with Google")')
      await noOverflow(); await capture(size+'-'+title.replaceAll(' ','-')+'.png')
    }
    await js('localStorage.setItem("ccb:trust-access:session","forged");sessionStorage.setItem("ccb:trust-access:session","forged")')
    await send('Page.navigate',{url:base+'/?participant=00000000-0000-0000-0000-000000000001'})
    await check('location.pathname==="/login" && !!document.querySelector("input[type=email]")')
    for(const route of ['/demo-admin','/media-kit/example','/portfolio/example','/zadmin/trust-access']) {
      await check('(async()=> (await fetch('+JSON.stringify(route)+')).status===404)()')
    }
  }
})

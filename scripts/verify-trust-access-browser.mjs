import {verifyBrandBrowser} from './brand-browser-harness.mjs'
await verifyBrandBrowser(process.env.CCB_E01_EVIDENCE ?? 'E01-trust-access',async({base,js,send,wait,check,click,width,noOverflow,capture})=>{
 await send('Runtime.enable');await send('Page.enable');await send('Network.enable')
 const go=async path=>{await send('Page.navigate',{url:base+path});await wait('document.readyState==="complete"')}
 const has=t=>'document.body?.innerText.includes('+JSON.stringify(t)+')'
 const see=t=>check(has(t))
 const btn=async t=>{await wait('[...document.querySelectorAll("button")].some(b=>b.getClientRects().length && b.innerText.includes('+JSON.stringify(t)+'))');await click('button',t)}
 const follow=async label=>{
   const selector='[...document.querySelectorAll("a")].find(link=>link.getClientRects().length && (link.querySelector("strong")?.textContent ?? link.textContent).trim()==='+JSON.stringify(label)+')'
   await check('!!('+selector+')');await js('('+selector+').click()')
 }
 const fill=async(selector,value)=>{await wait('!!document.querySelector('+JSON.stringify(selector)+')');await js(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}))})()`)}
 const signIn=async(email)=>{try{await wait('!!document.querySelector("input[type=email]")')}catch{throw Error(await js('location.href+" "+document.body.innerText.slice(0,1000)'))}await fill('input[type=email]',email);await btn('Check eligibility');await see('individual access review');await fill('input[type=password]','BrandAccessDemo1!');await btn('Sign in to continue')}
 const submit=async()=>{await btn('Request Brand Access');await btn('Use fictional example');await js('document.querySelector("input[type=checkbox]").click()');await js('(()=>{const button=[...document.querySelectorAll("button")].find(b=>b.innerText==="Submit access request");button.click();button.click()})()');await see('Request submitted.');await see('Pending review')}
 const admin=async()=>{await go('/demo-admin');await see('Reviewer sign-in');await check('!document.body?.innerText.includes("Nila Paper Studio")');await fill('input[type=password]','ReviewerDemo1!');await btn('Sign in as demo reviewer');await see('Brand access requests')}
 const inspect=async(name)=>{await wait('!!document.querySelector('+JSON.stringify('button[aria-label="Review '+name+'"]')+')');await js('document.querySelector('+JSON.stringify('button[aria-label="Review '+name+'"]')+').click()');await see('Decision history')}
 const decide=async(action,message)=>{await btn(action);await see('Explanation for applicant');await fill('textarea',message);await fill('label:nth-of-type(2) textarea','Private fixture note');await btn('Confirm decision');await check('!document.querySelector("textarea")');await see('Private fixture note')}
 const leaveAdmin=async()=>{await btn('Sign out reviewer');await see('Reviewer sign-in');await follow('Brand access')}
 const first='nila.fixture@gmail.com',second='loom.fixture@outlook.com'
 const mobile=process.env.CCB_E01_MOBILE==='1'
 await go('/');await check('document.querySelector(".sidebar")?.getAttribute("aria-label")==="creator workspace navigation"')
 await js('document.querySelector(".account-menu").open=true')
 await follow('Demo Admin access');await see('Reviewer sign-in')
 await fill('input[type=password]','wrong-password');await btn('Sign in as demo reviewer');await see('Sign-in could not be confirmed.')
 await check('!document.querySelector("#trust-access-heading")')
 await follow('Creator and Brand workspaces')
 await wait('!!document.querySelector(".account-menu summary")');await js('document.querySelector(".account-menu").open=true')
 await click('.account-popover button','FinEdge India');await check('document.querySelector("main h1")?.innerText==="FinEdge India"')
 await go('/');await check('document.querySelector("main h1")?.innerText==="FinEdge India"')
 await js('document.querySelector(".account-menu").open=true');await click('.account-popover button','Log out')
 await see('Brand access')
 await width(mobile?375:1440);await go('/brand-access');await see('Brand sign-in')
 await signIn(first);await submit();await go('/brand-access');await see('Pending review');await check('!document.body?.innerText.includes("Submit access request")')
 await admin();await see('1 pending');await see('0 completed')
 await go('/zadmin/trust-access');await check('location.pathname==="/demo-admin"');await see('Brand access requests')
 await capture(mobile?'demo-admin-mobile.png':'demo-admin-desktop.png')
 await fill('select','rejected');await see('No requests match');await fill('select','pending');await see('Nila Paper Studio')
 await fill('input[type=search]','no match');await see('No requests match');await fill('input[type=search]','Nila')
 await inspect('Nila Paper Studio');await decide('Begin review','Review opened');await decide('Request additional information','Please confirm the business location.')
 await leaveAdmin();await see('Please confirm the business location.');await check('!document.body?.innerText.includes("Private fixture note")')
 await fill('textarea','Our studio operates in Bengaluru.');await btn('Send response');await see('Request updated.')
 await admin();await inspect('Nila Paper Studio');await decide('Begin review','Response received');await btn('Approve access')
 await capture(mobile?'review-mobile.png':'review-desktop.png');await noOverflow();await fill('textarea','Your individual access is approved.');await btn('Confirm decision');await see('Revoke access')
 await btn('Revoke access');await fill('textarea','Unsubmitted revocation');await leaveAdmin()
 await see('Your individual exception is active.');await btn('Enter Brand workspace');await see('Organization workspace');await see('Nila Paper Studio')
 await width(mobile?1440:375);await noOverflow();await capture(mobile?'workspace-desktop.png':'workspace-mobile.png');await btn('Sign out')
 await signIn(second);await check('!document.body?.innerText.includes("Nila Paper Studio")');await submit()
 await admin();await inspect('Loom Field');await decide('Begin review','Review started');await decide('Reject request','Business details could not be confirmed.')
 await btn('Back to request queue');await inspect('Nila Paper Studio');await decide('Revoke access','Individual access has ended.')
 await leaveAdmin();await see('Rejected');await btn('Sign out');await signIn(first);await see('Revoked');await check('!document.body?.innerText.includes("Enter Brand workspace")');await noOverflow();await capture(mobile?'revoked-desktop.png':'revoked-mobile.png')
 await btn('Sign out');await signIn(second);await see('Rejected');await check('!document.body?.innerText.includes("Enter Brand workspace")')
})


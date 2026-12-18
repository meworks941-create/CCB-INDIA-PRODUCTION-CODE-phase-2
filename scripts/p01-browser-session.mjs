import { createClient } from '@supabase/supabase-js'
import { randomBytes, randomUUID } from 'node:crypto'
import { writeFile } from 'node:fs/promises'
import { verifyBrandBrowser } from './brand-browser-harness.mjs'
import { publicAuthConfig, adminKey } from '../lib/foundation/config.ts'
const {url}=publicAuthConfig(process.env)
const admin=createClient(url,adminKey(process.env),{auth:{persistSession:false,autoRefreshToken:false}}).auth.admin
const email='ccb-p01-'+randomUUID()+'@example.com', password=randomBytes(30).toString('base64url')
const {data,error}=await admin.createUser({email,password,email_confirm:true})
if(error||!data.user)throw Error('Temporary test identity could not be created.')
const samples=[]
try {
  await verifyBrandBrowser('P01-supabase-foundation',async({base,send,js,check,width,noOverflow})=>{
    await send('Page.enable')
    for(const size of [1440,375]){
      await width(size)
      await send('Page.navigate',{url:base+'/login'})
      await check('document.readyState==="complete" && !!document.querySelector("[name=email]")')
      await js('document.querySelector("[name=email]").value='+JSON.stringify(email))
      await js('document.querySelector("[name=password]").value='+JSON.stringify(password))
      await js('document.querySelector("form").requestSubmit()')
      await check('document.querySelector("h1")?.innerText==="Workspace access unavailable"')
      await check('!document.cookie.includes("auth-token")')
      await noOverflow()
      for(let i=0;i<5;i++) {
        const duration=await js('(async()=>{const start=performance.now();const response=await fetch("/?workspace=creator",{cache:"no-store"});const body=await response.text();return response.ok && body.includes("Workspace access unavailable")?performance.now()-start:-1})()')
        if(duration<0)throw Error('Authenticated unbound subject could not be verified.')
        samples.push(duration)
      }
      await js('document.querySelector("form").requestSubmit()')
      await check('location.pathname==="/login" && !!document.querySelector("[name=email]")')
      await send('Page.navigate',{url:base+'/'})
      await check('location.pathname==="/login" && document.querySelector("h1")?.innerText==="Creator sign-in"')
    }
    const recovery=await admin.generateLink({type:'recovery',email})
    const proof=recovery.data.properties?.hashed_token
    if(!proof)throw Error('Temporary recovery token unavailable.')
    const replacement=randomBytes(30).toString('base64url')
    await send('Page.navigate',{url:base+'/account-recovery'})
    await check('document.readyState==="complete" && !!document.querySelector("[name=token_hash]")')
    await js('document.querySelector("[name=token_hash]").value='+JSON.stringify(proof))
    await js('document.querySelector("[name=password]").value='+JSON.stringify(replacement))
    await js('document.querySelector("form").requestSubmit()')
    await check('location.pathname==="/login" && document.querySelector("h1")?.innerText==="Creator sign-in"')
    const publicClient=createClient(url,publicAuthConfig(process.env).key,{auth:{persistSession:false,autoRefreshToken:false}})
    if (!(await publicClient.auth.signInWithPassword({email,password})).error ||
        (await publicClient.auth.signInWithPassword({email,password:replacement})).data.user?.id!==data.user.id)
      throw Error('Recovered credential verification failed.')
    await publicClient.auth.signOut()
  })
  samples.sort((a,b)=>a-b)
  await writeFile('docs/ccb-engineering/P01-supabase-foundation/route-latency.json',JSON.stringify({path:'protected root, authenticated unbound account',n:samples.length,medianMs:samples[4],p95Ms:samples[9]},null,2)+'\n')
} finally { if((await admin.deleteUser(data.user.id)).error) throw Error('Temporary identity cleanup requires attention.') }

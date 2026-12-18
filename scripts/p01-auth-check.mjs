import { createClient } from '@supabase/supabase-js'
import { createServerClient } from '@supabase/ssr'
import { randomBytes, randomUUID } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { publicAuthConfig, adminKey } from '../lib/foundation/config.ts'

const {url,key} = publicAuthConfig(process.env)
const admin = createClient(url,adminKey(process.env),{auth:{persistSession:false,autoRefreshToken:false}}).auth.admin
const users = [], checks = [], timings = []
let phase = 'provider settings'
try {
  const settings = await fetch(url+'/auth/v1/settings',{headers:{apikey:key},redirect:'error'})
  assert.ok(settings.ok); const providers = (await settings.json()).external
  assert.ok(providers.email && !providers.google); checks.push(phase)
  for (let index=0;index<2;index++) {
    const email = 'ccb-p01-'+randomUUID()+'@example.com', password = randomBytes(30).toString('base64url')
    phase='create isolated Auth user'
    const created = await admin.createUser({email,password,email_confirm:true})
    assert.ok(created.data.user && !created.error)
    const id = created.data.user.id
    users.push(id)
    const jar=new Map()
    const session=()=>createServerClient(url,key,{cookies:{getAll:()=>Array.from(jar,([name,value])=>({name,value})),setAll(items){for(const {name,value} of items) {if(value) jar.set(name,value); else jar.delete(name)}}}})
    const auth=session().auth
    phase='invalid credentials'
    assert.ok((await auth.signInWithPassword({email,password:password+'x'})).error); checks.push(phase)
    phase='email/password sign-in'
    assert.equal((await auth.signInWithPassword({email,password})).data.user?.id,id); checks.push(phase)
    const restored=session().auth
    phase='server-verified cookie session'
    for(let i=0;i<6;i++) {
      const start=performance.now()
      assert.equal((await restored.getUser()).data.user?.id,id); timings.push(performance.now()-start)
    }
    checks.push(phase)
    phase='refresh'
    assert.equal((await restored.refreshSession()).data.user?.id,id); checks.push(phase)
    const refreshToken=(await restored.getSession()).data.session.refresh_token
    phase='sign-out and anonymous session'
    assert.ok(!(await restored.signOut({scope:'local'})).error)
    assert.equal((await session().auth.getUser()).data.user,null); checks.push(phase)
    phase='invalidated refresh token cannot renew the session'
    const denied=await session().auth.refreshSession({refresh_token:refreshToken})
    assert.ok(denied.error && !denied.data.session); checks.push(phase)
  }
} catch { console.error('Auth verification stopped at',phase); process.exitCode=1 }
finally {
  for(const id of users) {const {error}=await admin.deleteUser(id); if(error) {console.error('Temporary Auth cleanup requires attention.');process.exitCode=1} else checks.push('temporary Auth user removed')}
  timings.sort((a,b)=>a-b)
  const record={checkedAt:new Date().toISOString(),checks,complete:!process.exitCode,lookupSamples:timings.length,
    ...(timings.length?{providerGetUserMedianMs:timings[Math.ceil(timings.length*.5)-1],providerGetUserP95Ms:timings[Math.ceil(timings.length*.95)-1]}:{})}
  await mkdir('docs/ccb-engineering/P01-supabase-foundation',{recursive:true})
  await writeFile('docs/ccb-engineering/P01-supabase-foundation/auth-check.json',JSON.stringify(record,null,2)+'\n')
  console.log(JSON.stringify(record))
}

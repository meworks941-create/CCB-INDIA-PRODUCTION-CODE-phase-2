import {randomUUID,randomBytes} from 'node:crypto'
import {createClient} from '@supabase/supabase-js'
import {internal} from './p09-internal.mjs'
import {adminKey,publicAuthConfig} from '../lib/foundation/config.ts'
import assert from 'node:assert/strict'

// Scoped browser operators only. No execution, payout or export permission.
export async function withReviewer(right,scenario,phase='f01'){
 assert.ok(phase==='f01'||phase==='f02')
 const db=await internal()
 const {url}=publicAuthConfig(process.env)
 assert.equal(url,'https://xwywyiinrwjelzcwwgyb.supabase.co')
 const auth=createClient(url,adminKey(process.env),{auth:{persistSession:false,autoRefreshToken:false}}).auth.admin
 const people=[]
 try{
  assert.ok(['access.review','moderation.review','finance.inspect','events.inspect'].includes(right))
  for(const rights of [[right]]){
   const email='ccb-'+phase+'-'+randomUUID()+'@example.com',password=randomBytes(32).toString('base64url')
   const {data,error}=await auth.createUser({email,password,email_confirm:true})
   if(error||!data.user)throw Error('Temporary user unavailable')
   const item={email,password,sub:data.user.id,rights}
   people.push(item)
   await db.query('begin')
   const result=await db.query("with a as (insert into ccb_core.app_accounts(auth_user_id) values($1) returning id) insert into ccb_private.admin_principals(account_id,status) select id,'active' from a returning id",[item.sub])
   item.id=result.rows[0].id
   await db.query("insert into ccb_private.admin_permission_grants(admin_id,permission_key,expires_at) select $1,key,now()+interval '15 minutes' from unnest($2::text[]) key",[item.id,rights])
   await db.query('commit')
  }
  await scenario(people[0])
 }finally{
  await db.query('rollback')
  const ids=people.map(x=>x.id).filter(Boolean)
  try{
   await db.query('begin')
   await db.query('update ccb_private.admin_permission_grants set revoked_at=clock_timestamp() where admin_id=any($1) and revoked_at is null',[ids])
   await db.query("update ccb_private.admin_principals set status='revoked',revoked_at=clock_timestamp(),authz_revision=authz_revision+1 where id=any($1)",[ids])
   await db.query('commit')
   assert.equal((await db.query('select 1 from ccb_private.admin_permission_grants where admin_id=any($1) and revoked_at is null',[ids])).rowCount,0)
   console.log('Reviewed grant revocation',ids.length)
  }finally{
   const results=await Promise.allSettled(people.map(p=>auth.updateUserById(p.sub,{ban_duration:'876000h',password:randomBytes(34).toString('base64url')})))
   await db.end()
   assert.ok(results.every(x=>x.status==='fulfilled'&&!x.value.error))
   console.log('Disabled temporary logins',results.length)
  }
 }
}






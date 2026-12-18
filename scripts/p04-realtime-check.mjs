import { createClient } from '@supabase/supabase-js'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {homedir} from 'node:os'
import assert from 'node:assert/strict'
import {publicAuthConfig} from '../lib/foundation/config.ts'
const {url,key}=publicAuthConfig(process.env)
assert.equal(url,'https://xwywyiinrwjelzcwwgyb.supabase.co')
const {accounts}=JSON.parse(await readFile(join(homedir(),'CCB-Internal-P02','ccb-demo-credentials.json'),'utf8'))
const authority=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}})
const {data,error}=await authority.auth.signInWithPassword({email:accounts[0].email,password:accounts[0].password})
assert.ok(data.session && !error)
const rt=createClient(url,key,{accessToken:async()=>data.session.access_token})
await rt.realtime.setAuth(data.session.access_token)
async function subscribe(subject){
 const ch=rt.channel('ccb-network:'+subject,{config:{private:true}})
 try{
  return await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('Subscription did not resolve.')),12000)
   ch.on('broadcast',{event:'invalidate'},()=>{}).subscribe((status,err)=>{
    if(status==='CLOSED')return
    clearTimeout(timer)
    // Supabase status/error classes only. No URLs, session details or provider responses.
    const message=err?.message??''
    console.log('Subscription:',status,message.slice(0,180).replace(/(ccb-network:)[a-f0-9-]+/gi,'$1[account]').replace(/https?:\/\/\S+|eyJ[A-Za-z0-9_.-]+|sb_[A-Za-z_]+[A-Za-z0-9_-]+/g,'[redacted]'))
    resolve(status)
   })
  })
 }finally{await rt.removeChannel(ch)}
}
try {
 assert.equal(await subscribe(accounts[0].id),'SUBSCRIBED')
 assert.equal(await subscribe(accounts[1].id),'CHANNEL_ERROR')
} finally {
 rt.realtime.disconnect()
 await authority.auth.signOut({scope:'local'})
}

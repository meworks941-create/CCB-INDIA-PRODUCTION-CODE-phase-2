import 'server-only'
import pg from 'pg'
import { postgresOptions } from './postgres'
import type { profileInput } from './profile-input'
let pool:pg.Pool|undefined
export async function identityTransaction<T>(subject:string,operation:(db:pg.PoolClient)=>Promise<T>) {
  if(!pool){pool=new pg.Pool({...postgresOptions('profile'),max:3,idleTimeoutMillis:15000});pool.on('error',()=>console.error('Idle profile connection closed.'))}
  const db=await pool.connect()
  let discard=false
  try {
    await db.query('begin')
    await db.query("select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claims',$2,true)",[subject,JSON.stringify({sub:subject,role:'authenticated'})])
    const result=await operation(db)
    await db.query('commit')
    return result
  }catch(error){try{await db.query('rollback')}catch{discard=true}throw error}
  finally{db.release(discard)}
}

export async function writeProfile(subject:string,participant:string,value:ReturnType<typeof profileInput>) {
  await identityTransaction(subject,async db=>{
    await db.query('select ccb_private.edit_owned_profile($1,$2,$3,$4,$5,$6,$7)',[participant,value.revision,value.name,value.description,value.location,value.category,value.url])
  })
}

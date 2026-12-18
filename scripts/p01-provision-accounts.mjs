import { createClient } from '@supabase/supabase-js'
import { randomBytes, randomUUID } from 'node:crypto'
import { lstat, mkdir, open, readFile, rename, rm } from 'node:fs/promises'
import { provisioningStep } from './p02-reconcile.mjs'
import { homedir } from 'node:os'
import pg from 'pg'
import { postgresOptions } from '../lib/foundation/postgres.ts'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { publicAuthConfig, adminKey } from '../lib/foundation/config.ts'

const target=publicAuthConfig(process.env)
const participants=[['creator',4],['brand',3],['agent',3]].flatMap(([kind,count])=>Array.from({length:count},(_,i)=>({kind,email:kind+String(i+1).padStart(2,'0')+'@example.com'})))
if (!process.argv.includes('--apply')) { console.log('Preparation verified: four Creator, three Brand and three Agent identities. No accounts created.');process.exit(0) }
const dir=join(homedir(),'CCB-Internal-P02'), manifest=join(dir,'ccb-demo-credentials.json')
const authOptions={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}}
const admin=createClient(target.url,adminKey(process.env),authOptions).auth.admin
async function protectDirectory(){
  let fresh=false
  try{await mkdir(dir,{mode:0o700});fresh=true}catch(e){if(e.code!=='EEXIST')throw e}
  const stat=await lstat(dir)
  if(!stat.isDirectory()||stat.isSymbolicLink())throw Error()
  if(process.platform!=='win32') {if((stat.mode&0o077)!==0 || stat.uid!==process.getuid())throw Error();return}
  // Only this newly created directory is modified. Existing private ACLs must already be safe.
  const aclScript="$ErrorActionPreference='Stop'; $sid=[System.Security.Principal.WindowsIdentity]::GetCurrent().User; $path=(Join-Path $env:USERPROFILE 'CCB-Internal-P02'); " +
    (fresh?"$acl=Get-Acl -LiteralPath $path; $acl.SetAccessRuleProtection($true,$false); $acl.AddAccessRule([System.Security.AccessControl.FileSystemAccessRule]::new($sid,'FullControl','ContainerInherit,ObjectInherit','None','Allow')); Set-Acl -LiteralPath $path -AclObject $acl; ":"")+
    "$items=@(Get-Item -LiteralPath $path)+@(Get-ChildItem -LiteralPath $path -Force); foreach($item in $items){$acl=Get-Acl -LiteralPath $item.FullName; foreach($rule in $acl.Access){if($rule.AccessControlType -eq 'Allow' -and $rule.IdentityReference.Translate([System.Security.Principal.SecurityIdentifier]).Value -ne $sid.Value){exit 1}}}"
  execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',aclScript],{stdio:'ignore',windowsHide:true})
}
let lock
try{
  if(process.env.CCB_NEW_PROJECT_REF!=='xwywyiinrwjelzcwwgyb')throw Error()
  await protectDirectory()
  lock=await open(join(dir,'provision.lock'),'wx',0o600)
  const db=new pg.Client(postgresOptions('verification'))
  let existing
  try {
    await db.connect()
    const state=await db.query("select 1 from ccb_private.deployment_state where singleton and environment_key='internal_test' and not(external_payments_enabled or external_delivery_enabled or instagram_publishing_enabled or advertising_enabled)")
    if(state.rowCount!==1)throw Error()
    existing=(await db.query("select id,email,raw_app_meta_data->>'ccb_provision_operation' as operation from auth.users where lower(email)=any($1::text[])",[participants.map(p=>p.email)])).rows
  } finally {await db.end()}
  let data
  try {
    const stat=await lstat(manifest)
    if(!stat.isFile()||stat.isSymbolicLink()||(process.platform!=='win32' && ((stat.mode&0o077)!==0 || stat.uid!==process.getuid())))throw Error()
    data=JSON.parse(await readFile(manifest,'utf8'))
    if(data.project!==target.url || JSON.stringify(data.accounts.map(({email,kind})=>({kind,email})))!==JSON.stringify(participants))throw Error()
  } catch(e) {
    if(e.code!=='ENOENT')throw e
    data={project:target.url,accounts:participants.map(p=>({...p,operation:randomUUID(),password:randomBytes(32).toString('base64url'),state:'planned'}))}
  }
  async function save(){
    const temp=manifest+'.'+randomUUID()+'.tmp',file=await open(temp,'wx',0o600)
    try{await file.writeFile(JSON.stringify(data));await file.sync()}finally{await file.close()}
    await rename(temp,manifest)
  }
  for(const record of existing){
    const row=data.accounts.find(r=>r.email===record.email)
    if(!row || !row.operation || row.operation!==record.operation || (row.id && row.id!==record.id))throw Error()
  }
  await save()
  for(const row of data.accounts) {
    let user
    const step=provisioningStep(row,existing.find(u=>u.email===row.email))
    if(step==='create') {
      row.state='creating';await save()
      const result=await admin.createUser({email:row.email,password:row.password,email_confirm:true,app_metadata:{ccb_provision_operation:row.operation}})
      user=result.data.user
    } else if(step==='recover') {
      // Prove prior creation using both the private generated credential and immutable admin metadata.
      const client=createClient(target.url,target.key,authOptions)
      const {data:attempt}=await client.auth.signInWithPassword({email:row.email,password:row.password})
      user=attempt.user
      if(user)await client.auth.signOut({scope:'local'})
    } else if(step==='verify') user=(await admin.getUserById(row.id)).data.user
    if(!user || user.email!==row.email || !user.email_confirmed_at || user.app_metadata.ccb_provision_operation!==row.operation || (row.id && row.id!==user.id))throw Error()
    row.state='created';row.id=user.id;await save()
  }
  console.log('Ten Auth accounts verified. Private manifest saved in the owner profile. Canonical binding is separate.')
} catch {console.error('Provisioning stopped. Review private manifest state and filesystem permissions before resuming.');process.exitCode=1}
finally {if(lock){await lock.close();await rm(join(dir,'provision.lock'))}}

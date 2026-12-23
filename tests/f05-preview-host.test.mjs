import assert from 'node:assert/strict'
import test from 'node:test'
import {internalHostIssue} from '../lib/foundation/internal-policy.ts'

const branch='internal-preview'
const alias='ccb-git-internal-preview-team.vercel.app'
const deployment='ccb-example01-team.vercel.app'
const nextDeployment='ccb-example02-team.vercel.app'
const runtime={
 CCB_NEW_PROJECT_REF:'xwywyiinrwjelzcwwgyb',
 NEXT_PUBLIC_SUPABASE_URL:'https://xwywyiinrwjelzcwwgyb.supabase.co',
 CCB_ENVIRONMENT:'internal_test'
}
const preview={...runtime,VERCEL:'1',VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:branch,
 VERCEL_BRANCH_URL:alias,CCB_F05_PROTECTED_PREVIEW_HOST:alias,VERCEL_URL:deployment}
function check(host,changes={},headers={},buildBranch=branch) {
 return internalHostIssue({...preview,...changes},buildBranch,new Headers({
  host,origin:'https://'+host,'x-forwarded-proto':'https','x-forwarded-host':host,...headers
 }))
}
test('F05 accepts the configured branch with or without VERCEL_URL',()=>{
 assert.equal(check(alias),null)
 assert.equal(check(alias,{VERCEL_URL:undefined}),null)
})
test('F05 accepts the current deployment without a hardcoded build ID',()=>{
 assert.equal(check(deployment),null)
 assert.equal(check(nextDeployment,{VERCEL_URL:nextDeployment}),null)
})
test('F05 rejects other deployments and missing VERCEL_URL',()=>{
 assert.equal(check(nextDeployment),'address')
 assert.equal(check(deployment,{VERCEL_URL:nextDeployment}),'address')
 assert.equal(check(deployment,{VERCEL_URL:undefined}),'address')
 assert.equal(check('unrelated.vercel.app'),'address')
})
test('F05 never accepts arbitrary, nested, or malformed deployment hosts',()=>{
 for(const h of ['fake.example','a.b.vercel.app','*.vercel.app','-invalid.vercel.app',
     'x.vercel.app.example','x.vercel.app:443','x.vercel.app/path','a'.repeat(64)+'.vercel.app']){
  assert.ok(check(h,{VERCEL_URL:h}))
 }
})
test('F05 always requires the protected branch configuration',()=>{
 for(const h of [deployment,alias]){
  assert.equal(check(h,{CCB_F05_PROTECTED_PREVIEW_HOST:undefined}),'configuration')
  assert.equal(check(h,{CCB_F05_PROTECTED_PREVIEW_HOST:'other.vercel.app'}),'configuration')
  assert.equal(check(h,{VERCEL_BRANCH_URL:undefined}),'configuration')
 }
})
test('F05 rejects wrong project, environment and branch',()=>{
 for(const h of [deployment,alias]){
  for(const change of [{VERCEL_ENV:'production'},{VERCEL:'0'},{VERCEL_GIT_COMMIT_REF:'main'},
   {CCB_NEW_PROJECT_REF:'other'},{CCB_ENVIRONMENT:'production'},{NEXT_PUBLIC_SUPABASE_URL:'https://other.supabase.co'}]){
   assert.equal(check(h,change),'environment')
  }
  assert.equal(check(h,{}, {},'main'),'environment')
 }
})
test('F05 still requires the matching HTTPS origin and forwarded host',()=>{
 for(const h of [deployment,alias]){
  const other=h===alias?deployment:alias
  assert.equal(check(h,{}, {origin:'https://'+other}),'origin')
  assert.equal(check(h,{}, {origin:''}),'origin')
  assert.equal(check(h,{}, {'x-forwarded-host':other}),'origin')
  assert.equal(check(h,{}, {'x-forwarded-proto':'http'}),'origin')
 }
})
test('F05 retains local development behavior',()=>{
 const h=new Headers({host:'localhost:3000',origin:'http://localhost:3000'})
 assert.equal(internalHostIssue({...runtime,NODE_ENV:'development'},branch,h),null)
 assert.equal(internalHostIssue({...runtime,NODE_ENV:'production'},branch,h),'environment')
})

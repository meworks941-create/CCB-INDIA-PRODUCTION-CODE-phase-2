import test from 'node:test'
import assert from 'node:assert/strict'
import { profileInput } from '../lib/foundation/profile-input.ts'
import { databaseConfig } from '../lib/foundation/config.ts'
function form(overrides={}){const f=new FormData();for(const [k,v] of Object.entries({name:' Studio ',description:'',location:'',category:'',url:'',revision:'1',...overrides}))f.set(k,v);return f}
test('professional fields preserve valid links and trim names',()=>{const p=profileInput(form({url:'https://example.org/profile'}));assert.equal(p.name,'Studio');assert.equal(p.revision,1)})
test('invalid professional link, stale input format and oversize fields are rejected',()=>{for(const fields of [{url:'javascript:bad'},{url:'https://example.org/?token=x'},{url:'https://u:p@example.org/'},{revision:'0'},{description:'a'.repeat(4001)},{name:' '}])assert.throws(()=>profileInput(form(fields)))})
test('profile writer never falls back to an owner login',()=>{const ref='x'.repeat(20),env={CCB_NEW_PROJECT_REF:ref,NEXT_PUBLIC_SUPABASE_URL:'https://'+ref+'.supabase.co',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',DATABASE_URL:'postgresql://postgres:pw@db.'+ref+'.supabase.co/postgres'};assert.throws(()=>databaseConfig(env,'profile'));assert.throws(()=>databaseConfig({...env,CCB_PROFILE_DATABASE_URL:env.DATABASE_URL},'profile'))})

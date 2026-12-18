import {readFile} from 'node:fs/promises'
import {homedir} from 'node:os'
import {main} from './p15-internal.mjs'
import {inventory} from './p12-internal.mjs'
import {exercise} from './p09-fixture.mjs'
import assert from 'node:assert/strict'
await main(async db=>{
 const manifest=JSON.parse(await readFile(homedir()+'/CCB-Internal-P02/ccb-demo-credentials.json','utf8'))
 assert.equal(manifest.project,'https://xwywyiinrwjelzcwwgyb.supabase.co')
 assert.equal((await db.query('select 1 from ccb_private.instagram_accounts limit 1')).rowCount,0)
 await exercise(db,inventory,manifest,undefined,true)
})


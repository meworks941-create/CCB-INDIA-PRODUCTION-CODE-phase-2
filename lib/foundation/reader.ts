import {agenciesVisible} from '../release-scope.ts'
import pg from 'pg'
import { postgresOptions } from './postgres.ts'
import { chooseWorkspace, isUuid, pageSize, type Workspace } from './access.ts'

export const transient=['08000','08001','08003','08006','57P01','57P03','ECONNRESET','EPIPE','ETIMEDOUT','EAI_AGAIN','connect-timeout','connection-lost','read-timeout']
export function reason(error:unknown){
  const code=(error as {code?:string})?.code
  if(code&&[...transient,'28P01','28000','42501','53300','57014','ENOTFOUND','ECONNREFUSED','UNABLE_TO_VERIFY_LEAF_SIGNATURE','SELF_SIGNED_CERT_IN_CHAIN'].includes(code))return code
  if(error instanceof Error){
    if(/connection timeout|timeout exceeded when trying to connect/i.test(error.message))return 'connect-timeout'
    if(/connection terminated/i.test(error.message))return 'connection-lost'
    if(/query read timeout/i.test(error.message))return 'read-timeout'
    if(error.message==='Session verification unavailable')return 'auth-unreachable'
    if(error.message==='Missing workspace access result')return 'membership-summary'
  }
  return 'unavailable'
}

const globals = globalThis as typeof globalThis & { ccbWorkspacePool?: pg.Pool }
export function workspacePool() {
  if (!globals.ccbWorkspacePool) {
    // Keep scoped connections reusable across the 20s heartbeat and 25s recheck.
    const pool = new pg.Pool({ ...postgresOptions('workspace'), max: 4, idleTimeoutMillis: 45000,
      keepAlive:true, keepAliveInitialDelayMillis:10000, allowExitOnIdle: true })
    pool.on('error', () => console.error('An idle workspace connection closed.'))
    globals.ccbWorkspacePool = pool
  }
  return globals.ccbWorkspacePool
}
export async function withWorkspaceReader<T>(pool: pg.Pool, verifiedSub: string, read: (db: pg.PoolClient) => Promise<T>) {
  if (!isUuid(verifiedSub)) throw Error('A verified Auth subject is required.')
  const db = await pool.connect()
  let discard = false
  try {
    await db.query('begin isolation level repeatable read read only; set local role ccb_workspace_runtime')
    await db.query("select set_config('request.jwt.claim.sub',$1,true), set_config('request.jwt.claims',$2,true)", [verifiedSub, JSON.stringify({sub:verifiedSub,role:'authenticated'})])
    const result = await read(db)
    await db.query('commit')
    return result
  } catch (e) {
    discard = /^(08|ECONN|EPIPE|ETIMEDOUT)/.test((e as {code?:string})?.code??'') ||
      e instanceof Error&&/query read timeout|connection terminated/i.test(e.message)
    if(!discard)try { await db.query('rollback') } catch { discard = true }
    throw e
  } finally { db.release(discard) }
}

export async function workspaceContext(db: pg.PoolClient, participant?: string, kind?: string) {
  if (participant !== undefined && !isUuid(participant)) return null
  // Fetch the mapping and bounded choices in one statement. The account
  // predicate and list function still execute under the same scoped RLS role.
  const sql = 'select participant_id,kind,display_name,member_role,eligible from ccb_api.list_my_workspaces() where eligible'+(agenciesVisible?'':" and kind::text <> 'agent'")
  const {rows}=await db.query<Workspace & {account_id:string}>(`
    select a.id as account_id, w.* from ccb_core.app_accounts a
    cross join (${sql} order by kind,participant_id limit $1) w
    where a.id=ccb_private.current_account_id()
    order by w.kind,w.participant_id`,[pageSize(50)])
  const accountId=rows[0]?.account_id
  if(!accountId)return null
  const choices=rows.map(({account_id,...choice})=>choice)
  // Reuse the exact eligible row from this snapshot. Direct links can still
  // target memberships outside the first 50 choices.
  participant=participant?.toLowerCase()
  const found=chooseWorkspace(choices,participant,kind)
  const candidates = !found && choices.length===50 && (participant || kind) ? (await db.query<Workspace>(sql + ' and ($1::uuid is null or participant_id=$1) and ($2::text is null or kind::text=$2) order by kind,participant_id limit 1',[participant ?? null,kind ?? null])).rows : choices
  const current = found ?? chooseWorkspace(candidates, participant, kind)
  if (!current) return null
  const access = (await db.query<{eligible:boolean;internal_test_access:boolean;simulated_paid_coverage:boolean}>(
    'select eligible,internal_test_access,simulated_paid_coverage from ccb_api.get_workspace_access($1)',[current.participant_id])).rows[0]
  // list_my_workspaces already established eligibility in this same
  // repeatable-read snapshot. An absent summary is an incomplete read.
  if(typeof access?.eligible!=='boolean')throw Error('Missing workspace access result')
  return access.eligible ? { accountId, current, choices, access } : null
}

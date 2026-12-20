import pg from 'pg'
import { postgresOptions } from './postgres.ts'
import { chooseWorkspace, isUuid, pageSize, type Workspace } from './access.ts'

const globals = globalThis as typeof globalThis & { ccbWorkspacePool?: pg.Pool }
export function workspacePool() {
  if (!globals.ccbWorkspacePool) {
    const pool = new pg.Pool({ ...postgresOptions('workspace'), max: 4, idleTimeoutMillis: 15000, allowExitOnIdle: true })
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
    await db.query('begin isolation level repeatable read read only')
    await db.query('set local role ccb_workspace_runtime')
    await db.query("select set_config('request.jwt.claim.sub',$1,true), set_config('request.jwt.claims',$2,true)", [verifiedSub, JSON.stringify({sub:verifiedSub,role:'authenticated'})])
    const result = await read(db)
    await db.query('commit')
    return result
  } catch (e) {
    try { await db.query('rollback') } catch { discard = true }
    throw e
  } finally { db.release(discard) }
}

export async function workspaceContext(db: pg.PoolClient, participant?: string, kind?: string) {
  if (participant !== undefined && !isUuid(participant)) return null
  const account = (await db.query<{id:string}>('select id from ccb_core.app_accounts where id=ccb_private.current_account_id()')).rows[0]
  if (!account) return null
  const sql = 'select participant_id,kind,display_name,member_role,eligible from ccb_api.list_my_workspaces() where eligible'
  const choices = (await db.query<Workspace>(sql + ' order by kind,participant_id limit $1',[pageSize(50)])).rows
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
  return access.eligible ? { accountId: account.id, current, choices, access } : null
}

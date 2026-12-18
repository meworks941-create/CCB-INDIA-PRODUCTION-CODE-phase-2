export const participantKinds = ['creator', 'brand', 'agent'] as const
export type ParticipantKind = typeof participantKinds[number]
export type Workspace = { participant_id: string; kind: ParticipantKind; display_name: string; member_role: string; eligible: boolean }
export function isKind(value: unknown): value is ParticipantKind {
  return participantKinds.includes(value as ParticipantKind)
}
export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)
}
export function pageSize(value: number) {
  if (!Number.isInteger(value) || value < 1 || value > 50) throw Error('Invalid page size.')
  return value
}
export function chooseWorkspace(rows: Workspace[], participant?: string, kind?: string) {
  return rows.find(row => row.eligible && (!kind || row.kind === kind) && (participant === undefined || row.participant_id === participant))
}
export function classifyDatabaseFailure(code?: string) {
  if (code === '40001' || code === '40P01') return 'retry_idempotent'
  if (code === '42501') return 'denied'
  if (code === '23505' || code === '23P01') return 'conflict'
  return 'unavailable'
}
export type CommandIdentity = { accountId: string; participantId: string; operationId: string; expectedRevision: number; payloadDigest: string }
export function validateCommand(identity: CommandIdentity, actualRevision: number) {
  if (![identity.accountId, identity.participantId, identity.operationId].every(isUuid) ||
      !Number.isSafeInteger(identity.expectedRevision) || identity.expectedRevision < 0 ||
      actualRevision !== identity.expectedRevision || !/^[a-f0-9]{64}$/.test(identity.payloadDigest))
    throw Error('Invalid command identity or stale revision.')
}

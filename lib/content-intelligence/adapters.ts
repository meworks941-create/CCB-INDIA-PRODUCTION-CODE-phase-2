import type { ContentProfile } from './contracts.ts'
/**
 * Wraps the local Wealthcrafter content sample without inventing records. The supplied rows have no publication time,
 * collection time, interaction counts, duration or watch-time metrics, so they are shown as supplied and never analyzed.
 * Reported summary figures whose individual records are not present are carried as labelled text only.
 */
export function legacyContentProfile(input: { account: string; label: string; legacy: NonNullable<ContentProfile['legacy']>; reported: NonNullable<ContentProfile['reported']> }): ContentProfile {
  return { account: input.account, provenance: 'measured', label: input.label, zone: 'Asia/Kolkata', componentSemantics: 'partial', metadata: [], observations: [],
    legacy: input.legacy, reported: input.reported }
}

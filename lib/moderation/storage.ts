import { demoAdmin, fixtureDirectory } from '../trust-access/fixtures.ts'
import { ModerationIndex } from './model.ts'

export const moderationKey = 'ccb:moderation:v1'
const directory = fixtureDirectory()
const verifyActor: Parameters<typeof ModerationIndex.decode>[1] = actor => actor.side === 'creator'
  ? directory.user(actor.user)?.creatorId === actor.participant
  : directory.membership(actor.user, actor.participant)?.orgId === actor.participant
const verifyReviewer = (actor: string) => actor === demoAdmin
let cachedRaw: string | null | undefined
let cached: ModerationIndex | undefined

export function readModeration() {
  const raw = localStorage.getItem(moderationKey)
  if (!cached || cachedRaw !== raw) {
    cached = ModerationIndex.decode(raw, verifyActor, verifyReviewer)
    cachedRaw = raw
  }
  return cached
}

export function writeModeration(index: ModerationIndex) {
  localStorage.setItem(moderationKey, index.encode())
  cachedRaw = undefined
  cached = undefined
}

export function freshModeration() {
  return ModerationIndex.decode(localStorage.getItem(moderationKey), verifyActor, verifyReviewer)
}

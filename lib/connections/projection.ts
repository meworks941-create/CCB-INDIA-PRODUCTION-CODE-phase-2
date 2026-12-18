import {narrowProfile, type ProfileAccess} from '../entitlements/disclosure.ts'
import { currentPortfolio, portfolioOwner, type PortfolioStateSource } from '../portfolio-consumers.ts'
import { brandProfileAccess, permissions, profileSubjectEligible, type Actor, type Authority, type BrandProfileAccess, type RelationshipIndex } from './model.ts'

export type BrandViewer = { actor: Actor; auth: Authority; index: RelationshipIndex; profileAccess?: ProfileAccess }
export type PreviewMode = 'not-connected' | 'connected'

function project(access: BrandProfileAccess, input: PortfolioStateSource, now: Date, rights?:ProfileAccess) {
  if (access === 'unavailable') return null
  const portfolio = currentPortfolio(input, 'brand-profile', now, rights?.detail !== false && rights?.metrics !== false)
  return portfolio ? { access, portfolio: rights?narrowProfile(portfolio,rights):portfolio } : null
}

export function brandCreatorProfile(viewer: BrandViewer | null, input: PortfolioStateSource, now = new Date()) {
  if (!viewer || viewer.actor.side !== 'brand') return null
  const { actor, auth, index } = viewer
  const rights = permissions(auth, actor, index.get({ creator: portfolioOwner.id, org: actor.participant }))
  return project(rights.profile, input, now, viewer.profileAccess)
}

export function relationshipPortfolio(viewer: BrandViewer | null, input: PortfolioStateSource, now = new Date()) {
  return brandCreatorProfile(viewer, input, now)?.portfolio ?? null
}

export function ownsBrandPreview(actor: Actor, auth: Authority, creator: string) {
  return actor.side === 'creator' && creator === portfolioOwner.id && actor.participant === creator &&
    auth.actor(actor.user, 'creator', creator) && profileSubjectEligible(auth, creator)
}

export function ownerBrandPreview(actor: Actor, auth: Authority, creator: string, mode: PreviewMode, input: PortfolioStateSource, now = new Date(), rights?:ProfileAccess) {
  if (!ownsBrandPreview(actor, auth, creator) || (mode !== 'connected' && mode !== 'not-connected')) return null
  const profile = project(brandProfileAccess(true, mode === 'connected'), input, now, rights)
  return profile ? { access: profile.access, portfolio: displayPortfolio(profile.portfolio) } : null
}

/** Evaluation detail is part of B05's authorized release, outside the professional profile display. */
export function displayPortfolio({ evaluationDetail: _detail, ...display }: NonNullable<ReturnType<typeof relationshipPortfolio>>) {
  return display
}

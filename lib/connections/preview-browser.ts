import {professionalDisplay} from './professional.ts'
import {ownsBrandPreview} from './projection.ts'
import {hypotheticalProfile} from '../entitlements/disclosure.ts'
import {engine} from '../entitlements/local.ts'
import type {Tier} from '../entitlements/catalog.ts'
import { currentActor, localAuthority } from './local.ts'
import { ownerBrandPreview, type PreviewMode } from './projection.ts'
import { portfolioOwner, type PortfolioStateSource } from '../portfolio-consumers.ts'
import type { Actor } from './model.ts'

export function readAgentPreview(expected:Actor){
  const actor=currentActor('creator','')
  if(actor.user!==expected.user || actor.side!==expected.side || actor.participant!==expected.participant ||
     !ownsBrandPreview(actor,localAuthority(),portfolioOwner.id)) return null
  return professionalDisplay({side:'creator',id:actor.participant})
}

/** Bind every preview request to the existing Creator session before granting a hypothetical read. */
export function readBrandPreview(expected: Actor, mode: PreviewMode, input: PortfolioStateSource, now: Date, tier:Tier='free') {
  try {
    const actor = currentActor('creator', '')
    if (expected.user !== actor.user || expected.side !== actor.side || expected.participant !== actor.participant) return null
    return ownerBrandPreview(actor, localAuthority(), portfolioOwner.id, mode, input, now, hypotheticalProfile(engine,tier))
  } catch { return null }
}

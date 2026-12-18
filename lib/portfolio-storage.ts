import { DEMO_STORAGE_KEY } from './portfolio-data.ts'
import { portfolioOwner, recoverPortfolioState } from './portfolio-consumers.ts'
import { restorePortfolio } from './portfolio-projection.ts'
import type { PortfolioProfile } from './portfolio-data'

export const PORTFOLIO_STORAGE_KEY = DEMO_STORAGE_KEY + ':portfolio:v2'

type Reader = Pick<Storage, 'getItem'>
type Writer = Reader & Pick<Storage, 'setItem'>

export function readPortfolioDraft(storage: Reader, legacy?: unknown) {
  const dedicated = storage.getItem(PORTFOLIO_STORAGE_KEY)
  if (dedicated === null) return restorePortfolio(legacy, portfolioOwner)
  try { return restorePortfolio(JSON.parse(dedicated), portfolioOwner) }
  catch { return restorePortfolio(null, portfolioOwner) }
}

export function readPortfolioState(storage: Reader) {
  const state = recoverPortfolioState(storage.getItem(DEMO_STORAGE_KEY))
  return { ...state, portfolio: readPortfolioDraft(storage, state.portfolio) }
}

/** A tab may replace the portfolio only if the last saved draft still matches its base. */
export function savePortfolioDraft(storage: Writer, previous: PortfolioProfile, next: PortfolioProfile) {
  const raw = storage.getItem(PORTFOLIO_STORAGE_KEY)
  if (raw !== null && JSON.stringify(readPortfolioDraft(storage)) !== JSON.stringify(restorePortfolio(previous, portfolioOwner))) {
    return { ok: false as const, latest: readPortfolioDraft(storage) }
  }
  storage.setItem(PORTFOLIO_STORAGE_KEY, JSON.stringify(next))
  return { ok: true as const }
}

'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import { DEMO_STORAGE_KEY, PORTFOLIO_ENQUIRIES_KEY } from '@/lib/portfolio-data'
import { currentMediaKit, currentPortfolio, portfolioOwner } from '@/lib/portfolio-consumers'
import { nextPortfolioDayMs } from '@/lib/portfolio-analytics'
import { isMediaKit } from '@/lib/portfolio-projection'
import { readPortfolioState, PORTFOLIO_STORAGE_KEY } from '@/lib/portfolio-storage'
import { routeProfileAllowed, relationshipKey } from '@/lib/connections/local'
import {accounts} from '@/lib/trust-access/fixtures'
import {narrowProfile,hypotheticalProfile,profileAccess} from '@/lib/entitlements/disclosure'
import {engine,scopeFor,readSubscription,subscriptionTime,changed,subscriptionPrefix} from '@/lib/entitlements/local'
import {billingPrefix} from '@/lib/billing/storage'
import { subscribe,sessionActor } from '@/lib/trust-access/browser'
import { SafePortfolio } from './safe-portfolio'

function usePortfolioRoute(handle: string, mode: 'portfolio' | 'media-kit') {
  const read = useCallback(() => {
    let input
    try { if(!routeProfileAllowed(portfolioOwner.id))return null; input = readPortfolioState(localStorage) } catch { return null }
    const published = input.portfolio.publishedSnapshot
    if (!published || published.handle.slice(1).toLowerCase() !== handle.replace(/^@/, '').toLowerCase()) return null
    const owner={workspace:'creator' as const,id:portfolioOwner.id}
    const actor=accounts.find(a=>a.id===sessionActor())
    // This is a publication entitlement for an already authorized C14 read.
    const state=readSubscription(owner)
    const publisher={principal:{actor:owner.id,authorized:true,owner},state,now:subscriptionTime(state)}
    if(mode==='media-kit' && !engine.decide(publisher,'FUN-018').allowed)return null
    const value=mode==='media-kit'?currentMediaKit(input):currentPortfolio(input,'portfolio')
    const rights=actor?.org?profileAccess(engine,scopeFor('brand',actor.org)):hypotheticalProfile(engine,'free')
    return value && (actor?.creatorId===owner.id?value:narrowProfile(value,rights))
  }, [handle, mode])
  const [state, setState] = useState<{ key: string; value: ReturnType<typeof read> }>()
  const key = mode + ':' + handle
  const refresh = useCallback(() => setState({ key, value: read() }), [key, read])
  useEffect(() => {
    let timer:number
    const update=()=>{
      refresh()
      const now=Date.now(), actor=accounts.find(a=>a.id===sessionActor())
      const states=[readSubscription({workspace:'creator',id:portfolioOwner.id}),actor?.org?readSubscription({workspace:'brand',id:actor.org}):null]
      const delays=states.flatMap(s=>[s?.start,s?.end].flatMap(v=>typeof v==='number'?[v-subscriptionTime(s,now)]:[])).filter(v=>v>0)
      window.clearTimeout(timer)
      timer=window.setTimeout(update,Math.min(nextPortfolioDayMs(),...delays))
    }
    update()
    const storage = (event: StorageEvent) => { if (!event.key || event.key.startsWith(subscriptionPrefix) || event.key.startsWith(billingPrefix) || event.key === DEMO_STORAGE_KEY || event.key === relationshipKey || event.key === PORTFOLIO_STORAGE_KEY) update() }
    const unsubscribe=subscribe(update)
    window.addEventListener(changed,update)
    const beforePrint = () => flushSync(refresh)
    window.addEventListener('storage', storage)
    window.addEventListener('focus', refresh)
    window.addEventListener('pageshow', refresh)
    window.addEventListener('beforeprint', beforePrint)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      unsubscribe()
      window.removeEventListener(changed,update)
      window.removeEventListener('storage', storage)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('pageshow', refresh)
      window.removeEventListener('beforeprint', beforePrint)
      document.removeEventListener('visibilitychange', refresh)
      window.clearTimeout(timer)
    }
  }, [refresh])
  return { ready: state?.key === key, value: state?.key === key ? state.value : null, read, refresh }
}

export function PublicCreatorPortfolio({ handle, mode = 'portfolio' }: { handle: string; mode?: 'portfolio' | 'media-kit' }) {
  const { ready, value, read, refresh } = usePortfolioRoute(handle, mode)
  const [notice, setNotice] = useState('')
  if (!ready) return <main className="public-portfolio-loading" aria-label="Loading creator profile">Loading portfolio…</main>
  if (!value) return <main className="public-portfolio-shell"><section className="panel portfolio-unpublished"><h1>Portfolio unavailable</h1>
    <p>The creator has not published a portfolio for this link in this browser.</p><a href="/">Return to CCB India</a></section></main>
  const kit = isMediaKit(value) ? value : undefined
  const print = () => {
    const owner={workspace:'creator' as const,id:portfolioOwner.id}
    if(!engine.decide({principal:{actor:owner.id,owner,authorized:true},state:readSubscription(owner),now:Date.now()},'FUN-046').allowed){setNotice('Export unavailable.');return}
    if (!read()) { flushSync(refresh); return }
    flushSync(refresh)
    window.print()
  }
  const submitEnquiry = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const live = read()
    if (!live?.email) { refresh(); return }
    const data = new FormData(event.currentTarget)
    const field = (name: string, limit: number) => String(data.get(name) ?? '').trim().slice(0, limit)
    const entry = { id: crypto.randomUUID(), ownerId: portfolioOwner.id, creator: live.name, creatorHandle: live.handle,
      name: field('name', 100), email: field('email', 200), company: field('company', 120), message: field('message', 1500),
      createdAt: new Date().toISOString(), status: 'New' }
    if (!entry.name || !entry.email || !entry.message) return
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(PORTFOLIO_ENQUIRIES_KEY) ?? '[]')
      localStorage.setItem(PORTFOLIO_ENQUIRIES_KEY, JSON.stringify([entry, ...(Array.isArray(saved) ? saved.slice(0, 199) : [])]))
      window.dispatchEvent(new CustomEvent('ccb:portfolio-enquiry', { detail: entry }))
      event.currentTarget.reset()
      setNotice('Enquiry saved in this browser. No external message was sent.')
    } catch { setNotice('The enquiry could not be saved in this browser.') }
  }
  return <main className={'public-portfolio-shell c14-route' + (kit ? ' c14-print-route' : '')}>
    <SafePortfolio value={value} kit={kit} />
    {kit ? <div className="c14-print-controls"><p>Copies saved or shared outside CCB cannot be recalled.</p>
      <button className="small-button primary" onClick={print}>Print / save as PDF</button><p role="status">{notice}</p></div>
    : value.email && <form className="panel c14-enquiry form-stack" onSubmit={submitEnquiry}><h2>Send a local enquiry</h2>
      <label className="form-field">Your name<input name="name" required maxLength={100} /></label>
      <label className="form-field">Work email<input name="email" type="email" required maxLength={200} /></label>
      <label className="form-field">Company<input name="company" maxLength={120} /></label>
      <label className="form-field">Project details<textarea name="message" required maxLength={1500} /></label>
      <button className="small-button primary" type="submit">Save enquiry</button><p role="status">{notice}</p></form>}
  </main>
}

'use client'
import {agenciesVisible} from '@/lib/release-scope'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { PreviewMode } from '@/lib/connections/projection'
import { readAgentPreview, readBrandPreview } from '@/lib/connections/preview-browser'
import { ownerPreviewReputation, subscribeReviews } from '@/lib/reputation/local'
import { portfolioOwner, type PortfolioStateSource } from '@/lib/portfolio-consumers'
import type { Actor } from '@/lib/connections/model'
import { ReputationDisplay } from './reputation'
import { PublishedCreatorProfile } from './published-creator-profile'
import { Button } from '@/components/ui/button'

export function ViewAsBrand({ actor, input, day, onExit, onSharing }: {
  actor: Actor | undefined; input: PortfolioStateSource; day: string
  onExit: () => void; onSharing: () => void
}) {
  const [mode, setMode] = useState<PreviewMode>('not-connected')
  const [tier,setTier]=useState<'free'|'pro'>('free')
  const [page, setPage] = useState(1)
  const [revision, refresh] = useState(0)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus() }, [])
  useEffect(() => {
    const update = () => refresh(value => value + 1)
    const unsubscribe = subscribeReviews(update)
    const interval = window.setInterval(update, 30_000)
    return () => { unsubscribe(); window.clearInterval(interval) }
  }, [])
  const projection = useMemo(() => actor ? readBrandPreview(actor, mode, input, new Date(day + 'T00:00:00+05:30'),tier) : null,
    [actor, input, day, mode, revision,tier])
  const agentCard = actor ? readAgentPreview(actor) : null
  const reputation = useMemo(() => {
    try { return actor && projection ? ownerPreviewReputation(actor, portfolioOwner.id, page) : null }
    catch { return null }
  }, [actor, projection, page, revision])

  return <section className="e06-preview" aria-labelledby="e06-preview-heading">
    <header className="panel e06-header">
      <div><h1 id="e06-preview-heading" ref={heading} tabIndex={-1}>View as Brand</h1>
        <p>Preview your published profile for an eligible Brand. A specific Brand’s access can differ because of its membership, blocks or permissions.</p></div>
      <div className="e06-controls">
        <label>Viewing context<select value={mode} onChange={event => {setMode(event.target.value as PreviewMode);setPage(1)}}>
          <option value="not-connected">Not connected</option><option value="connected">Connected</option>
        </select></label>
        <label>Illustrative Brand plan<select value={tier} onChange={e=>setTier(e.target.value==='pro'?'pro':'free')}><option value="free">Free</option><option value="pro">Pro</option></select></label>
        <Button variant="outline" size="sm" onClick={onSharing}>Analytics sharing</Button>
        <Button size="sm" onClick={onExit}>Exit preview</Button>
      </div>
    </header>
    {agenciesVisible&&agentCard && <details className="panel panel-spaced"><summary>View as Agency</summary><h2>{agentCard.name}</h2><p>{agentCard.description} · {agentCard.location}</p><p>Agencies and Creator peers see these professional details when their relationship permits access.</p></details>}
    {projection ? <section className="panel e06-profile">
      <PublishedCreatorProfile portfolio={projection.portfolio}
        reputation={<ReputationDisplay value={reputation} changePage={setPage} />}
        actions={<div className="e06-controls" aria-label="Illustrative Brand actions">
          <span>{projection.access === 'connected' ? 'Connected' : 'Not connected'}</span>
          <button type="button" className="small-button" disabled>{projection.access === 'connected' ? 'Message' : 'Connect'}</button>
          <p>Brand actions are disabled in this preview.</p>
        </div>} />
    </section> : <section className="panel e06-profile" role="status">
      <h2>Profile unavailable to Brands</h2><p>Publish your portfolio and check your current profile access to see the Brand view.</p>
    </section>}
  </section>
}

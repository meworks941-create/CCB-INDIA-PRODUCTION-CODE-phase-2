'use client'

import { commercialWorkspaceLabel } from '@/lib/campaigns/identity'
import { NetworkContext } from './connections'
import { organizationForWorkspace } from '@/lib/connections/local'
import { useContext, useMemo, useState, type FormEvent } from 'react'
import { formatCampaignMoney, parseMoneyMinorUnits } from '@/lib/campaigns/money'
import { localDateTimeToInstant } from '@/lib/collaborations/scheduling'
import { negotiationStateAt, resolveInvitationState, type NegotiationCampaignContext } from '@/lib/collaborations/negotiation'
import type { Application, WorkspaceRole } from '@/lib/ccb-data'
import type { NegotiationRow, NegotiationView, ApplicationSummary } from '@/lib/collaborations/negotiation-view'
type DisplayRecord = {applicationId?:string;workflow?:{negotiation?:NegotiationView}}
import type { CollaborationNegotiation, OfferDeliverable } from '@/lib/collaborations/contracts'
import { EmptyState } from './insight-kit'
import styles from './negotiation-workspace.module.css'

type Props = {
  role: WorkspaceRole
  brandId: string
  creatorId: string
  canonicalRows?: readonly NegotiationRow[]
  applications: readonly ApplicationSummary[]
  campaigns: readonly NegotiationCampaignContext[]
  records: readonly DisplayRecord[]
  onInvitationResponse: (applicationId: string, decision: 'accept' | 'decline') => void
  onInvitationWithdraw: (applicationId: string) => void
  onSubmitOffer: (applicationId: string, terms: unknown, expectedRevision: number) => boolean | Promise<boolean>
  onAcceptOffer: (applicationId: string, expectedRevision: number, availabilityConfirmed: boolean, requirementsConfirmed: boolean) => void
  onWithdrawOffer?: (applicationId: string, expectedRevision: number) => void
  onDeclineNegotiation: (applicationId: string, expectedRevision: number) => void
  onToast: (message: string) => void
}

type ScopeLine = OfferDeliverable & { unitAmount?: string }

function definitions(campaign: NegotiationCampaignContext | undefined): ScopeLine[] {
  if (!campaign) return []
  if (campaign.deliverableRequirements?.length) return campaign.deliverableRequirements.map((item) => ({
    format: item.format, quantity: item.quantityPerCreator, dueDate: item.dueDate,
    requirements: item.description?.trim() || '', requiresApproval: true, requiresPublication: false,
  }))
  const formats = campaign.requiredFormats ?? []
  if (!formats.length) return []
  const normalized = formats.flatMap((raw) => {
    const value = raw.toLowerCase().replaceAll('_', '-').replaceAll(' ', '-')
    const format = value.includes('story') ? 'story' : value.includes('carousel') ? 'carousel' : value.includes('post') ? 'feed-post' : value.includes('custom') ? 'custom' : value.includes('reel') ? 'reel' : null
    return format ? [format as OfferDeliverable['format']] : []
  })
  const unique = [...new Set(normalized)]
  if (!unique.length) return []
  const total = Math.max(unique.length, campaign.deliverableCount ?? unique.length)
  return unique.map((format, index) => ({ format, quantity: index === 0 ? total - unique.length + 1 : 1, requirements: '', requiresApproval: true, requiresPublication: false }))
}

function moneyLabel(negotiation: NegotiationView | undefined) {
  const current = negotiation?.offers.at(-1)
  return current ? formatCampaignMoney(current.terms.amount) : 'Terms not provided'
}

function expiredState(application: ApplicationSummary | undefined, negotiation: NegotiationView | undefined) {
  const now = new Date().toISOString()
  return application?.invitation && !negotiation?.offers.length ? resolveInvitationState(application.invitation, now) : negotiationStateAt(negotiation, now)
}

export function NegotiationWorkspace(props: Props) {
  const { role, brandId, creatorId, applications, campaigns, records, onInvitationResponse, onInvitationWithdraw, onSubmitOffer, onAcceptOffer, onDeclineNegotiation, onToast } = props
  const commercialParty = (name: string) => (props.canonicalRows ? props.canonicalRows.find(row=>row.application.brand===name)?.commercial_kind==='agent' : commercialWorkspaceLabel(name)==='Agency workspace') ? 'Agency' : 'Brand'
  const [selectedId, setSelectedId] = useState('')
  const [campaignFilter, setCampaignFilter] = useState('All campaigns')
  const [lineDrafts, setLineDrafts] = useState<Record<string, ScopeLine[]>>({})
  const [basis, setBasis] = useState<'itemized' | 'package'>('itemized')
  const [availabilityConfirmations, setAvailabilityConfirmations] = useState<Record<string, boolean>>({})
  const [requirementsConfirmations, setRequirementsConfirmations] = useState<Record<string, boolean>>({})
  const relevant = useMemo(() => applications.filter((application) => role === 'brand' ? application.brand === brandId : application.creatorId === creatorId), [applications, brandId, creatorId, role])
  const recordsByApplication = useMemo(() => {
    const index = new Map<string, DisplayRecord | null>()
    for (const record of records) if (record.applicationId) index.set(record.applicationId, index.has(record.applicationId) ? null : record)
    return index
  }, [records])
  const campaignById = useMemo(() => new Map(campaigns.filter((campaign) => role === 'creator' || campaign.brand === brandId).map((campaign) => [campaign.id, campaign])), [brandId, campaigns, role])
  const campaignChoices = useMemo(() => [...new Map(relevant.map((application) => [application.campaignId, application.campaign])).entries()], [relevant])
  const rows = relevant.filter((application) => campaignFilter === 'All campaigns' || application.campaignId === campaignFilter)
    .sort((a, b) => String(b.stageHistory?.at(-1)?.at ?? '').localeCompare(String(a.stageHistory?.at(-1)?.at ?? '')) || a.id.localeCompare(b.id))
  const selected = rows.find((application) => application.id === selectedId) ?? rows[0]
  const record = selected ? recordsByApplication.get(selected.id) ?? undefined : undefined
  const network=useContext(NetworkContext)
  const selectedOrg=selected && organizationForWorkspace(selected.brand)
  const canPropose=props.canonicalRows ? !!props.canonicalRows.find(row=>row.application.id===selected?.id)?.can_propose : !!selected && !!network && (role==='creator' && !selectedOrg ||
    network.inspect(role==='brand'?selected.creatorId:selectedOrg ?? '').initiateCommercial)
  const campaign = selected ? campaignById.get(selected.campaignId) : undefined
  const negotiation = record?.workflow?.negotiation
  const state = expiredState(selected, negotiation)
  const currentOffer = negotiation?.offers.at(-1)
  const creatorAvailabilityConfirmed = !!currentOffer && !!availabilityConfirmations[currentOffer.id]
  const creatorRequirementsConfirmed = !!currentOffer && !!requirementsConfirmations[currentOffer.id]
  const requiresAvailabilityConfirmation = !!props.canonicalRows || !!currentOffer?.terms.deliverables.some((item) => item.dueDate)
  const requiresRequirementsConfirmation = selected?.invitation?.eligibility === 'confirmation-required'
  const canCounteroffer = !!negotiation && (!currentOffer || state==='expired' || currentOffer.proposer.role !== role
    || negotiation.acceptances.some((acceptance) => acceptance.offerId === currentOffer.id && acceptance.actor.role !== role))
  const editLines = selected ? lineDrafts[selected.id] ?? definitions(campaign) : []
  const currentInvitationState = selected?.invitation ? resolveInvitationState(selected.invitation, new Date().toISOString()) : undefined

  async function sendOffer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selected || !campaign || !record || !negotiation) {
      onToast('This selection is not ready for negotiation yet.')
      return
    }
    const form = new FormData(event.currentTarget)
    const expiryLocal = String(form.get('expiresAt') ?? '')
    const [expiryDate = '', expiryTime = ''] = expiryLocal.split('T')
    const expiresAt = expiryLocal ? localDateTimeToInstant(expiryDate, expiryTime, campaign.timezone ?? 'Asia/Kolkata') : null
    if (!expiresAt) { onToast('Enter a valid offer expiry in the campaign timezone.'); return }
    const values = editLines.map((line, index) => ({
      format: line.format,
      quantity: line.quantity,
      dueDate: String(form.get(`dueDate-${index}`) ?? '') || undefined,
      requirements: String(form.get(`requirements-${index}`) ?? '').trim(),
      requiresApproval: form.get(`approval-${index}`) === 'on',
      requiresPublication: form.get(`publication-${index}`) === 'on',
    }))
    const currency = campaign.offerCurrency
    const unitAmounts = editLines.map((_, index) => parseMoneyMinorUnits(String(form.get(`unitAmount-${index}`) ?? '')))
    const amount = parseMoneyMinorUnits(String(form.get('packageAmount') ?? ''))
    const itemizedPrices = values.map((line, index) => ({ format: line.format, quantity: line.quantity, unitAmount: { currency, minorUnits: unitAmounts[index] ?? -1 } }))
    const terms = {
      currency,
      pricingBasis: basis,
      deliverables: values,
      ...(basis === 'itemized' ? { itemizedPrices } : { packageAmount: { currency, minorUnits: amount ?? -1 } }),
      timezone: campaign.timezone ?? 'Asia/Kolkata',
      revisionAllowance: Number(form.get('revisionAllowance')),
      usageTerms: String(form.get('usageTerms') ?? '').trim() || undefined,
      contentInstructions: String(form.get('contentInstructions') ?? '').trim(),
      expiresAt,
    }
    const element=event.currentTarget
    if (await onSubmitOffer(selected.id, terms, negotiation.revision)) element.reset()
  }

  return <div className={styles.workspace}>
    <section className="panel">
      <div className="panel-head"><div><h2 className="panel-title">Invitations & agreements</h2><p className="panel-description">Terms become agreed when both sides accept the same offer version.</p></div>{!props.canonicalRows && <span className="data-badge">Local demo · no external messages</span>}</div>
      <div className={styles.toolbar}>
        <label>Campaign<select className="filter-select" value={campaignFilter} onChange={(event) => setCampaignFilter(event.target.value)}><option>All campaigns</option>{campaignChoices.map(([id, title]) => <option key={id} value={id}>{title}</option>)}</select></label>
        <span>{rows.length} relationship{rows.length === 1 ? '' : 's'}</span>
      </div>
      {!rows.length ? <EmptyState compact title={role === 'brand' ? 'No campaign invitations or negotiations' : 'No invitations or negotiations yet'} body={role === 'brand' ? 'Invite an eligible creator from Discover Creators or review an application under Applications.' : 'New Brand invitations and selected applications appear here.'} /> : <div className={styles.layout}>
        <nav className={styles.list} aria-label={role === 'brand' ? commercialParty(brandId) + ' campaign relationships' : 'Creator campaign relationships'}>
          {rows.map((application) => {
            const itemRecord = recordsByApplication.get(application.id)
            const negotiationItem = itemRecord?.workflow?.negotiation
            const invitationState = application.invitation ? resolveInvitationState(application.invitation, new Date().toISOString()) : null
            const line = campaignById.get(application.campaignId)?.title ?? application.campaign
            const label = negotiationItem?.agreement ? (props.canonicalRows ? 'Agreed terms' : 'Agreed demo terms') : negotiationItem?.offers.length ? moneyLabel(negotiationItem) : application.invitation ? `Invitation · ${invitationState}` : application.status
            return <button key={application.id} type="button" aria-current={selected?.id === application.id ? 'true' : undefined} className={`${styles.relationship} ${selected?.id === application.id ? styles.selected : ''}`} onClick={() => setSelectedId(application.id)}><strong>{role === 'brand' ? application.creator : application.brand}</strong><span>{line}</span><small>{label}</small></button>
          })}
        </nav>
        {selected && <article className={styles.detail}>
          <header><div><span className={styles.eyebrow}>{selected.invitation ? `Invitation · ${currentInvitationState}` : 'Campaign collaboration'}</span><h3>{selected.campaign}</h3><p>{role === 'brand' ? selected.creator : selected.brand} · {campaign?.status ?? 'Campaign context unavailable'}</p></div><span className="status-pill">{negotiation?.agreement ? 'Terms agreed' : negotiation?.state.replaceAll('-', ' ') ?? selected.status}</span></header>
          {!canPropose && !negotiation?.agreement && <p className={styles.notice}>New proposals and acceptances are unavailable for this account.</p>}
          {selected.invitation && role === 'creator' && currentInvitationState === 'pending' && <div className={styles.callout}><strong>Invitation from {selected.brand}</strong><p>Accepting enters negotiation only. No commercial terms are accepted yet. {selected.invitation.eligibility === 'confirmation-required' ? 'Some current campaign requirements need confirmation before agreeing to an offer.' : 'The invitation passed the current mandatory matching checks.'}</p><div className={styles.actions}><button type="button" className="small-button primary" disabled={!canPropose} onClick={() => onInvitationResponse(selected.id, 'accept')}>Accept invitation</button><button type="button" className="small-button" onClick={() => onInvitationResponse(selected.id, 'decline')}>Decline invitation</button></div><small>Invitation expires {new Date(selected.invitation.expiresAt).toLocaleString('en-IN', { timeZone: campaign?.timezone ?? 'Asia/Kolkata' })}.</small></div>}
          {selected.invitation && role === 'brand' && currentInvitationState === 'pending' && <div className={styles.notice}><strong>Invitation pending</strong> · no Creator response has been recorded. <button className="small-button" type="button" onClick={() => onInvitationWithdraw(selected.id)}>Withdraw invitation</button></div>}
          {selected.invitation && role === 'creator' && currentInvitationState === 'expired' && <div className={styles.notice}>This invitation has expired. The stored history is preserved and the old invite cannot be accepted.</div>}
          {!selected.invitation && ['Under review', 'Shortlisted'].includes(selected.status) && <div className={styles.notice}>This is an application under review. Application review and selection remain in the {commercialParty(selected.brand)} Applications workflow.</div>}
          {record && negotiation && <>
            {currentOffer && <section className={styles.offerCard}><div className={styles.offerHeader}><div><span className={styles.eyebrow}>Current offer · revision {currentOffer.version}</span><strong>{formatCampaignMoney(currentOffer.terms.amount)}</strong></div><span>{negotiation.acceptances.some((acceptance) => acceptance.offerId === currentOffer.id && acceptance.actor.role === role) ? 'You accepted this version · waiting for the other participant' : currentOffer.proposer.role === role ? 'You proposed these terms · awaiting their response' : 'Your response is needed'}</span></div>
              <ul className={styles.termList}>{currentOffer.terms.deliverables.map((item, index) => <li key={`${item.format}-${index}`}><span><strong>{item.quantity} × {item.format}</strong><small>{item.requirements}{item.dueDate ? ` · due ${item.dueDate}` : ' · deadline not set'}</small></span><span>{item.requiresApproval ? commercialParty(selected.brand) + ' review' : 'No review specified'}{item.requiresPublication ? ' · publication required' : ''}</span></li>)}</ul>
              <p className={styles.notice}>Pricing basis: {currentOffer.terms.pricingBasis}. {currentOffer.terms.revisionAllowance} included revision{currentOffer.terms.revisionAllowance === 1 ? '' : 's'}. Expires {new Date(currentOffer.terms.expiresAt).toLocaleString('en-IN', { timeZone: currentOffer.terms.timezone })}.</p>
              {currentOffer.terms.usageTerms && <p><strong>Usage:</strong> {currentOffer.terms.usageTerms}</p>}
              <div className={styles.history}><h4>Offer history</h4>{negotiation.offers.map((offer) => <p key={offer.id}>Revision {offer.version} · {offer.proposer.role === 'brand' ? commercialParty(selected.brand) : 'Creator'} proposal · {formatCampaignMoney(offer.terms.amount)}{offer.id !== currentOffer.id ? ' · superseded' : ' · current'}</p>)}</div>
              {role === 'creator' && requiresAvailabilityConfirmation && <label className={styles.confirm}><input type="checkbox" checked={creatorAvailabilityConfirmed} onChange={(event) => setAvailabilityConfirmations((current) => ({ ...current, [currentOffer.id]: event.target.checked }))} /> I confirm I can meet the listed delivery dates. This does not disclose my private calendar.</label>}
              {role === 'creator' && requiresRequirementsConfirmation && <label className={styles.confirm}><input type="checkbox" checked={creatorRequirementsConfirmed} onChange={(event) => setRequirementsConfirmations((current) => ({ ...current, [currentOffer.id]: event.target.checked }))} /> I reviewed the listed campaign requirements and want to proceed although some creator-fit evidence is unavailable.</label>}
              {negotiation.state !== 'agreed' && !['declined', 'cancelled'].includes(String(state)) && state !== 'expired' && <div className={styles.actions}><button type="button" className="small-button primary" disabled={!canPropose || role === 'creator' && ((requiresAvailabilityConfirmation && !creatorAvailabilityConfirmed) || (requiresRequirementsConfirmation && !creatorRequirementsConfirmed))} onClick={() => onAcceptOffer(selected.id, negotiation.revision, creatorAvailabilityConfirmed, creatorRequirementsConfirmed)}>Explicitly accept revision {currentOffer.version}</button>{props.onWithdrawOffer && currentOffer.proposer.role===role ? <button type="button" className="small-button" onClick={()=>props.onWithdrawOffer?.(selected.id,negotiation.revision)}>Withdraw offer and close negotiation</button> : <button type="button" className="small-button" onClick={() => onDeclineNegotiation(selected.id, negotiation.revision)}>Decline negotiation</button>}</div>}
              {state === 'expired' && <div className={styles.notice}>The current offer expired. It cannot be accepted; a participant may send a new, explicit offer.</div>}
              {negotiation.agreement && <div className={styles.agreement}><h4>{props.canonicalRows?'Mutually agreed collaboration':'Mutually agreed demo collaboration'}</h4><p>Both participants accepted offer revision {negotiation.agreement.offerVersion} on {new Date(negotiation.agreement.acceptedAt).toLocaleDateString('en-IN')}.</p><p>{formatCampaignMoney(negotiation.agreement.terms.amount)} · {negotiation.agreement.terms.deliverables.map((item) => `${item.quantity} ${item.format}`).join(' + ')}</p><small>No legally executed signature or payment is represented. Open Campaign execution to track the agreed work.</small></div>}
            </section>}
            {role === 'brand' && !record && selected.status === 'Accepted' && <div className={styles.notice}>Selection alone does not set a price. Negotiation becomes available when the Creator is linked to this collaboration.</div>}
            {record && ['Accepted', 'Negotiating'].includes(selected.status) && negotiation.state !== 'agreed' && !['declined', 'cancelled'].includes(negotiation.state) && canPropose && canCounteroffer && <form key={selected.id} className={styles.offerForm} onSubmit={sendOffer}>
              <h4>{negotiation.offers.length ? 'Make a counteroffer' : 'Propose collaboration terms'}</h4><p>Every material change creates a new immutable version. Currency and required deliverables must match the campaign. No estimate or profile rate is copied into your offer.</p>
              <label>Pricing basis<select value={basis} onChange={(event) => setBasis(event.target.value as 'itemized' | 'package')}><option value="itemized">Itemized per deliverable</option><option value="package">Fixed package</option></select></label>
              {editLines.length ? editLines.map((line, index) => <fieldset className={styles.line} key={`${line.format}-${index}`}><legend>{line.quantity} × {line.format}</legend><label>Required details<textarea name={`requirements-${index}`} required maxLength={1000} defaultValue={line.requirements} placeholder="Describe the agreed content requirements" /></label><label>Delivery date<input name={`dueDate-${index}`} type="date" defaultValue={line.dueDate ?? ''} /></label>{basis === 'itemized' && <label>Unit amount (major currency units)<input name={`unitAmount-${index}`} type="number" min="0.01" step="0.01" required /></label>}<label className={styles.check}><input name={`approval-${index}`} type="checkbox" defaultChecked={line.requiresApproval} /> {commercialParty(selected.brand)} review required</label><label className={styles.check}><input name={`publication-${index}`} type="checkbox" defaultChecked={line.requiresPublication} /> Publication required</label></fieldset>) : <div className={styles.notice}>Campaign deliverable requirements are unavailable or unsupported. Update the campaign through B07 before proposing terms.</div>}
              {basis === 'package' && <label>Fixed package amount (major currency units)<input name="packageAmount" type="number" min="0.01" step="0.01" required /></label>}
              <label>Included revisions<input name="revisionAllowance" type="number" min="0" max="20" required /></label>
              <label>Content instructions<textarea name="contentInstructions" required maxLength={2000} /></label>
              <label>Usage terms (optional)<input name="usageTerms" maxLength={500} placeholder="Specify only terms included in this proposal" /></label>
              <label>Offer expiry · {campaign?.timezone ?? 'Asia/Kolkata'}<input name="expiresAt" type="datetime-local" required /></label>
              <button type="submit" className="small-button primary" disabled={!editLines.length}>Send version {(currentOffer?.version ?? 0) + 1}</button>
            </form>}
            {record && negotiation.state !== 'agreed' && !['declined', 'cancelled'].includes(negotiation.state) && !canCounteroffer && <p className={styles.notice}>Your current offer is waiting for the other participant&apos;s response before you can revise it.</p>}
          </>}
          {record && !negotiation?.offers.length && role === 'brand' && <p className={styles.notice}>No commercial terms have been proposed. The Creator profile rate and B08 planning estimates are not accepted prices.</p>}
          {!record && selected.status === 'Invited' && role === 'brand' && <p className={styles.notice}>Invitation is pending. The Creator has not accepted, and no negotiation or collaboration commitment exists.</p>}
          {record && negotiation?.state === 'cancelled' && <p className={styles.notice}>Offer withdrawn. This negotiation is closed.</p>}
          {record && negotiation?.state === 'declined' && <p className={styles.notice}>This negotiation was declined. Historical offers remain read-only; terminal negotiations cannot be reopened.</p>}
          {!record && role === 'creator' && !selected.invitation && selected.status === 'Accepted' && <p className={styles.notice}>Selection alone does not set a price. Open Collaborations to review terms once your invitation is linked.</p>}
          <footer className={styles.footer}>Campaign budget and other creators&apos; prices are not shown in Creator views. Analytics sharing does not change negotiation terms.</footer>
        </article>}
      </div>}
    </section>
  </div>
}

'use client'

import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, Bell, CalendarClock, Check, Clock3, Info, ShieldCheck } from 'lucide-react'
import type { ActionOperation } from '@/lib/action-center/engine'
import type { ActionPreferences, ActionRecord, ActionSource, ActionSummaryCounts, PrioritizedAction } from '@/lib/action-center/contracts'
import { actionSources } from '@/lib/action-center/contracts'
import { notificationCategories, reminderLeadOptions, supportedAccountTimezones, type PreferencePatch } from '@/lib/action-center/settings'
import type { PortfolioProfile } from '@/lib/portfolio-data'
import type { AvailabilitySettings } from '@/lib/professional-data'

const sourceNames: Record<ActionSource, string> = {
  C08: 'Growth Planner', C09: 'Experiment Lab', C11: 'Content Studio', C12: 'Applications', C13: 'Collaborations', C14: 'Portfolio', C15: 'Campaign Reports',
}
const profileSummary = (profile: PortfolioProfile) => `${profile.name} · ${profile.headline || 'Add a professional headline'} · ${profile.location || 'Location not set'}`
const dueLabel = (action: ActionRecord) => {
  if (!action.deadline) return null
  if (action.deadline.length === 10) return new Date(`${action.deadline}T00:00:00Z`).toLocaleDateString('en-IN', { dateStyle: 'medium', timeZone: 'UTC' })
  return new Date(action.deadline).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: action.timezone ?? 'Asia/Kolkata' })
}

export function CreatorActionCenterPage({ actions, counts, resolved, now, onAction, onNavigate }: {
  actions: readonly PrioritizedAction[]
  counts: ActionSummaryCounts
  resolved: readonly ActionRecord[]
  now: string
  onAction: (id: string, operation: ActionOperation) => void
  onNavigate: (page: string, searchQuery?: string) => void
}) {
  const [sourceFilter, setSourceFilter] = useState<'All' | ActionSource>('All')
  const [statusFilter, setStatusFilter] = useState<'Active' | 'Snoozed' | 'Resolved'>('Active')
  const [categoryFilter, setCategoryFilter] = useState<'All' | PrioritizedAction['group']>('All')
  const active = useMemo(() => actions.filter(row => !row.action.dismissedAt && row.visible), [actions])
  const snoozed = useMemo(() => actions.filter(row => !row.action.dismissedAt && !row.visible), [actions])
  const list = useMemo(() => {
    const rows = statusFilter === 'Resolved' ? resolved.map(action => ({ action, group: 'resolved' as const, urgencyLabel: 'Resolved', remainingMs: null, visible: true, notificationEligible: false, reminderActive: false, reminderDue: false }))
      : statusFilter === 'Snoozed' ? snoozed : active
    return rows.filter(row => (sourceFilter === 'All' || row.action.source === sourceFilter) &&
      (categoryFilter === 'All' || row.group === categoryFilter))
  }, [active, categoryFilter, resolved, snoozed, sourceFilter, statusFilter])
  const open = (row: PrioritizedAction) => {
    if (!row.action.readAt) onAction(row.action.id, { kind: 'read' })
    onNavigate(row.action.destination, row.action.entityId)
  }
  const snooze = (row: PrioritizedAction) => {
    const until = new Date(Date.parse(now) + 60 * 60 * 1000).toISOString()
    onAction(row.action.id, { kind: 'snooze', until })
  }

  return <>
    <div className="page-title-row c16-page-title"><div><div className="breadcrumb">Creator workspace / Account</div><h1 className="page-title">Action Center</h1><p className="page-subtitle">A focused view of current work from your existing creator workflows.</p></div>
      <div className="c16-counts"><span><strong>{counts.actionable}</strong> needs action</span><span><strong>{counts.unread}</strong> unread updates</span></div></div>
    <section className="panel c16-action-panel">
      <div className="panel-head"><div><h2 className="panel-title">Your current actions</h2><p className="panel-description">Read, snooze and dismissal controls change only this inbox. Business work remains in its source module.</p></div><span className="data-badge">Current local workspace</span></div>
      <div className="c16-filters">
        <label>View<select aria-label="Filter actions by status" value={statusFilter} onChange={event => setStatusFilter(event.target.value as typeof statusFilter)}><option>Active</option><option>Snoozed</option><option>Resolved</option></select></label>
        <label>Source<select aria-label="Filter actions by source" value={sourceFilter} onChange={event => setSourceFilter(event.target.value as typeof sourceFilter)}><option value="All">All sources</option>{actionSources.map(source => <option key={source} value={source}>{sourceNames[source]}</option>)}</select></label>
        <label>Category<select aria-label="Filter actions by category" value={categoryFilter} onChange={event => setCategoryFilter(event.target.value as typeof categoryFilter)}><option value="All">All categories</option><option value="requires-attention">Requires attention</option><option value="upcoming">Upcoming</option><option value="awaiting-response">Awaiting response</option><option value="informational">Information updates</option>{statusFilter === 'Resolved' && <option value="resolved">Resolved</option>}</select></label>
      </div>
      {list.length ? <div className="c16-action-list">{list.map(row => {
        const canSnooze = statusFilter !== 'Resolved' && ['creator-action', 'blocked'].includes(row.action.actionability) && (row.remainingMs === null || row.remainingMs > 60 * 60 * 1000)
        return <article className={`c16-action-row ${row.action.readAt ? '' : 'is-unread'}`} key={row.action.id}>
          <div className="c16-action-main"><div className="c16-row-heading"><strong>{row.action.title}</strong><div className="c16-row-badges"><span className={`c16-urgency ${row.group}`}>{row.urgencyLabel}</span>{row.reminderActive && <span className="c16-reminder"><CalendarClock size={12} />Reminder due</span>}</div></div>
            <p>{row.action.description}</p><div className="c16-action-meta"><span>{sourceNames[row.action.source]}</span>{dueLabel(row.action) && <span>Due {dueLabel(row.action)}</span>}{row.action.readAt ? <span>Read</span> : row.notificationEligible && <span>Unread</span>}</div>
            <div className="c16-row-controls">{statusFilter !== 'Resolved' && <button type="button" className="small-button primary" onClick={() => open(row)}>Open {row.action.destination}<ArrowRight size={13} /></button>}
              {statusFilter !== 'Resolved' && <button type="button" className="small-button" onClick={() => onAction(row.action.id, { kind: row.action.readAt ? 'unread' : 'read' })}>{row.action.readAt ? 'Mark unread' : 'Mark read'}</button>}
              {canSnooze && <button type="button" className="small-button" onClick={() => snooze(row)}><Clock3 size={13} />Snooze 1 hour</button>}
              {statusFilter !== 'Resolved' && row.action.actionability === 'informational' && <button type="button" className="small-button" onClick={() => onAction(row.action.id, { kind: 'dismiss' })}>Dismiss update</button>}
            </div>
          </div>
        </article>
      })}</div> : <div className="c16-empty"><Info size={17} /><div><strong>{statusFilter === 'Resolved' ? 'No resolved actions to show' : statusFilter === 'Snoozed' ? 'No snoozed actions' : 'You’re clear for now'}</strong><span>{statusFilter === 'Active' ? 'New items will appear when an existing workflow has a relevant action.' : 'Try another source or status filter.'}</span></div></div>}
    </section>
    <p className="c16-note">Seeded entries are demonstration records. The Action Center reflects local workflow state and does not send external messages, email, push alerts or background reminders.</p>
  </>
}

export function CreatorAccountSettingsPage({ ownerId, profile, availability, preferences, onSavePreferences, onSaveTimezone, onNavigate }: {
  ownerId: string
  profile: PortfolioProfile
  availability: AvailabilitySettings
  preferences: ActionPreferences
  onSavePreferences: (patch: PreferencePatch) => boolean
  onSaveTimezone: (timezone: string) => boolean
  onNavigate: (page: string) => void
}) {
  const [draftPreferences, setDraftPreferences] = useState<ActionPreferences>(preferences)
  const [draftTimezone, setDraftTimezone] = useState(availability.timezone ?? 'Asia/Kolkata')
  const [preferenceMessage, setPreferenceMessage] = useState('')
  const [timezoneMessage, setTimezoneMessage] = useState('')
  useEffect(() => setDraftPreferences(preferences), [preferences])
  useEffect(() => setDraftTimezone(availability.timezone ?? 'Asia/Kolkata'), [availability.timezone])
  const sourceChanged = (source: ActionSource, enabled: boolean) => setDraftPreferences(current => ({ ...current,
    enabledSources: enabled ? [...new Set([...current.enabledSources, source])] : current.enabledSources.filter(value => value !== source) }))
  const categoryNames: Record<typeof notificationCategories[number], string> = {
    'requires-attention': 'Needs attention', upcoming: 'Upcoming commitments', 'awaiting-response': 'Awaiting another party',
  }
  const categoryChanged = (category: typeof notificationCategories[number], enabled: boolean) => setDraftPreferences(current => ({ ...current,
    enabledCategories: enabled ? [...new Set([...current.enabledCategories, category])] : current.enabledCategories.filter(value => value !== category) }))
  const preferenceDirty = draftPreferences.informationalUpdates !== preferences.informationalUpdates || draftPreferences.deadlineReminders !== preferences.deadlineReminders ||
    draftPreferences.reminderLeadHours !== preferences.reminderLeadHours || draftPreferences.enabledSources.join('|') !== preferences.enabledSources.join('|') ||
    draftPreferences.enabledCategories.join('|') !== preferences.enabledCategories.join('|')
  const timezoneDirty = draftTimezone !== (availability.timezone ?? 'Asia/Kolkata')
  const savePreferences = () => {
    const ok = onSavePreferences({ enabledSources: draftPreferences.enabledSources, enabledCategories: draftPreferences.enabledCategories, informationalUpdates: draftPreferences.informationalUpdates,
      deadlineReminders: draftPreferences.deadlineReminders, reminderLeadHours: draftPreferences.reminderLeadHours })
    setPreferenceMessage(ok ? 'Notification preferences saved.' : 'These preferences could not be saved. Reload and try again.')
  }
  const saveTimezone = () => setTimezoneMessage(onSaveTimezone(draftTimezone) ? 'Timezone updated in your collaboration availability settings.' : 'Timezone could not be updated. Choose a supported timezone and try again.')

  return <>
    <div className="page-title-row c16-page-title"><div><div className="breadcrumb">Creator workspace / Account</div><h1 className="page-title">Account Settings</h1><p className="page-subtitle">Manage supported preferences from their current owner modules.</p></div><span className="data-badge">{ownerId === preferences.ownerId ? 'Creator account' : 'Account unavailable'}</span></div>
    <div className="c16-settings-grid">
      <section className="panel c16-settings-card"><div className="c16-settings-icon"><Check size={17} /></div><div><span className="c16-section-kicker">Account and professional profile</span><h2>{profile.name}</h2><p>{profileSummary(profile)}</p><button className="small-button" onClick={() => onNavigate('My Portfolio')}>Edit profile in Portfolio Builder<ArrowRight size={13} /></button><small>Creator-entered details are edited in the existing portfolio profile. Connected identity and measured account values stay read-only.</small></div></section>

      <section className="panel c16-settings-card"><div className="c16-settings-icon"><CalendarClock size={17} /></div><div className="c16-settings-content"><span className="c16-section-kicker">Timezone preference</span><h2>Creator timezone</h2><p>Current timezone: <strong>{availability.timezone ?? 'Not set'}</strong>. C13 availability and date-based deadlines use this same setting.</p><div className="c16-inline-setting"><label htmlFor="c16-timezone">Timezone</label><select id="c16-timezone" value={draftTimezone} onChange={event => { setDraftTimezone(event.target.value); setTimezoneMessage('') }}>{[...new Set([availability.timezone ?? 'Asia/Kolkata', ...supportedAccountTimezones])].map(zone => <option value={zone} key={zone}>{zone}</option>)}</select><button type="button" className="small-button primary" disabled={!timezoneDirty} onClick={saveTimezone}>Save timezone</button><button type="button" className="small-button" disabled={!timezoneDirty} onClick={() => { setDraftTimezone(availability.timezone ?? 'Asia/Kolkata'); setTimezoneMessage('') }}>Cancel</button></div>{timezoneMessage && <p className="c16-feedback" role="status">{timezoneMessage}</p>}</div></section>

      <section className="panel c16-settings-card c16-notification-settings"><div className="c16-settings-icon"><Bell size={17} /></div><div className="c16-settings-content"><span className="c16-section-kicker">Notifications</span><h2>Action Center preferences</h2><p>These preferences control optional update and reminder indicators. Unresolved business actions remain visible in the Action Center.</p>
        <fieldset className="c16-source-fieldset"><legend>Action categories included in notification counts</legend><div className="c16-source-grid">{notificationCategories.map(category => <label key={category}><input type="checkbox" checked={draftPreferences.enabledCategories.includes(category)} onChange={event => categoryChanged(category, event.target.checked)} />{categoryNames[category]}</label>)}</div></fieldset>
        <fieldset className="c16-source-fieldset"><legend>Source modules included in notification counts</legend><div className="c16-source-grid">{actionSources.map(source => <label key={source}><input type="checkbox" checked={draftPreferences.enabledSources.includes(source)} onChange={event => sourceChanged(source, event.target.checked)} />{sourceNames[source]}</label>)}</div></fieldset>
        <label className="c16-check-row"><input type="checkbox" checked={draftPreferences.informationalUpdates} onChange={event => setDraftPreferences(current => ({ ...current, informationalUpdates: event.target.checked }))} />Show informational updates in notification counts</label>
        <label className="c16-check-row"><input type="checkbox" checked={draftPreferences.deadlineReminders} onChange={event => setDraftPreferences(current => ({ ...current, deadlineReminders: event.target.checked }))} />Enable deadline reminder indicators while the Action Center is open</label>
        <div className="c16-inline-setting"><label htmlFor="c16-reminder-lead">Reminder lead time</label><select id="c16-reminder-lead" value={draftPreferences.reminderLeadHours} onChange={event => setDraftPreferences(current => ({ ...current, reminderLeadHours: Number(event.target.value) as ActionPreferences['reminderLeadHours'] }))}>{reminderLeadOptions.map(hours => <option value={hours} key={hours}>{hours} hours before</option>)}</select></div>
        <div className="c16-row-controls"><button type="button" className="small-button primary" disabled={!preferenceDirty} onClick={savePreferences}>Save notification preferences</button><button type="button" className="small-button" disabled={!preferenceDirty} onClick={() => { setDraftPreferences(preferences); setPreferenceMessage('') }}>Cancel</button></div>{preferenceMessage && <p className="c16-feedback" role="status">{preferenceMessage}</p>}
        <p className="c16-inline-note"><Info size={13} />No email, SMS, push or closed-browser delivery is available in this demo.</p>
      </div></section>

      <section className="panel c16-settings-card"><div className="c16-settings-icon"><ShieldCheck size={17} /></div><div><span className="c16-section-kicker">Privacy and sharing</span><h2>Portfolio disclosure</h2><p>Analytics visibility, published portfolio visibility and media kit sharing use the existing C14 disclosure controls.</p><button className="small-button" onClick={() => onNavigate('My Portfolio')}>Manage privacy and sharing<ArrowRight size={13} /></button><small>Revoking disclosure updates subsequent platform-controlled projections. Saved copies cannot be recalled.</small></div></section>

      <section className="panel c16-settings-card"><div className="c16-settings-icon"><CalendarClock size={17} /></div><div><span className="c16-section-kicker">Availability and collaboration</span><h2>{availability.status} · {availability.maxConcurrent} concurrent collaborations</h2><p>Availability, work capacity, scheduling conflicts and private exceptions remain owned by C13.</p><button className="small-button" onClick={() => onNavigate('Collaborations')}>Open availability settings<ArrowRight size={13} /></button></div></section>

      <section className="panel c16-settings-card"><div className="c16-settings-icon"><Info size={17} /></div><div><span className="c16-section-kicker">Connected accounts and security</span><h2>Demo account and session</h2><p>Instagram publishing is a local simulation. No live provider connection, credential, password, MFA, device or session management is configured here.</p><span className="c16-status-pill">No live provider connection</span></div></section>
    </div>
  </>
}

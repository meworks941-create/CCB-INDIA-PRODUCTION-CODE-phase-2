'use client'

import { useEffect, useMemo, useState } from 'react'
import { createPortal, flushSync } from 'react-dom'
import type { CollaborationRecord } from '@/lib/professional-data'
import type { Campaign } from '@/lib/ccb-data'
import type { StudioState } from '@/lib/content-studio/storage'
import { addDateDays, isDateOnly } from '@/lib/collaborations/scheduling'
import { campaignExample } from '@/lib/campaign-reporting/example'
import { currentShareableReport, generateReport, projectReport, reportCollaborations, type CampaignSource, type SharedReport } from '@/lib/campaign-reporting/report'
import { restoreReports, sections, settingsKey, type ReportSettings } from '@/lib/campaign-reporting/settings'
import { localPortfolioEvidence } from '@/lib/portfolio-analytics'
import { ownProfile } from './content-intelligence'
import { kolkataToday } from './insight-kit'
import { usePlan } from './subscription'
import { CampaignReportDocument } from './campaign-report-document'
import { CampaignReportEditor } from './campaign-report-editor'
import { CampaignReportResults } from './campaign-report-results'

export function CampaignReports({ records, ownerId, studio, timezone, campaigns }: {
  records: readonly CollaborationRecord[]; ownerId: string; studio: StudioState; timezone?: string; campaigns: readonly Campaign[]
}) {
  const [exampleMode, setExampleMode] = useState(false)
  const today = kolkataToday()
  const example = useMemo(() => campaignExample(today), [today])
  const liveSource = useMemo<CampaignSource>(() => ({
    ownerId, accountId: ownProfile.account, profile: ownProfile, associations: [], receipts: [], provider: 'Instagram', apiVersion: null,
    outcomes: { growth: localPortfolioEvidence(ownProfile.account, today) },
  }), [ownerId, today])
  const exampleRecords = useMemo(() => [example.record], [example])
  return <section className="panel panel-spaced c15-workspace">
    <div className="panel-head"><div><h2 className="panel-title">Campaign reports</h2><p className="panel-description">Review delivery and campaign performance. Analytics require verified campaign content and measurements.</p></div>
      <button type="button" className="small-button" aria-pressed={exampleMode} onClick={() => setExampleMode(value => !value)}>
        {exampleMode ? 'Back to my collaborations' : 'Open fictional example'}
      </button>
    </div>
    {exampleMode && <p className="data-badge">Fictional example · no customer data</p>}
    <ReportWorkspace key={exampleMode ? example.source.ownerId : ownerId} source={exampleMode ? example.source : liveSource}
      records={exampleMode ? exampleRecords : records} studio={exampleMode ? undefined : studio} timezone={exampleMode ? 'UTC' : timezone}
      today={today} campaigns={exampleMode ? [] : campaigns} />
  </section>
}

function ReportWorkspace({ source, records, studio, timezone, today, campaigns }: {
  source: CampaignSource; records: readonly CollaborationRecord[]; studio?: StudioState; timezone?: string; today: string; campaigns: readonly Campaign[]
}) {
  const access=usePlan()
  const [saved, setSaved] = useState<ReportSettings[]>([])
  const [active, setActive] = useState('')
  const [editing, setEditing] = useState<ReportSettings | null>(null)
  const [now, setNow] = useState('')
  const [printable, setPrintable] = useState<{ document: SharedReport; revision: string } | null>(null)
  const [printMessage, setPrintMessage] = useState('')
  const key = settingsKey(source.ownerId, source.accountId)
  const selectionKey = key + ':selected'
  const choices = useMemo(() => reportCollaborations(records, source.ownerId), [records, source.ownerId])
  const choicesById = useMemo(() => new Map(choices.map(record => [record.id, record])), [choices])
  useEffect(() => {
    function refresh() {
      try { setSaved(restoreReports(localStorage.getItem(key), source.ownerId, source.accountId)) } catch { setSaved([]) }
      setNow(new Date().toISOString())
    }
    try { setActive(localStorage.getItem(selectionKey) ?? '') } catch { /* Selection is optional. */ }
    refresh()
    const onStorage = (event: StorageEvent) => { if (event.key === key || event.key === null) refresh() }
    const interval = window.setInterval(refresh, 60_000)
    window.addEventListener('storage', onStorage)
    window.addEventListener('focus', refresh)
    return () => {
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('focus', refresh)
      window.clearInterval(interval)
    }
  }, [key, selectionKey, source.ownerId, source.accountId])

  const config = saved.find(item => item.id === active)
  const record = config ? choicesById.get(config.collaborationId) : undefined
  const opportunity = record?.campaignId ? campaigns.find(campaign => campaign.id === record.campaignId) : undefined
  const report = useMemo(() => config && record && now && access.fresh('FUN-017').allowed ? access.operations.report({ settings: config, record, source, now, studio, timezone, opportunity }) : null,
    [access,config, record, source, now, studio, timezone, opportunity])
  const preview = report ? projectReport(report, source) : null

  function select(id: string) {
    setActive(id)
    setPrintMessage('')
    try { localStorage.setItem(selectionKey, id) } catch { /* Selection is optional. */ }
  }
  function save(config: ReportSettings) {
    if (!access.fresh('FUN-017').allowed || !choicesById.has(config.collaborationId)) return false
    try {
      const latest = restoreReports(localStorage.getItem(key), source.ownerId, source.accountId)
      const previous = latest.find(item => item.id === config.id)
      if (config.shared && editing && previous && previous.updatedAt !== editing.updatedAt && !previous.shared) return false
      const next = [config, ...latest.filter(item => item.id !== config.id)].slice(0, 100)
      localStorage.setItem(key, JSON.stringify(next))
      window.dispatchEvent(new Event('ccb:campaign-report-settings'))
      setSaved(next)
      setEditing(config)
      setNow(new Date().toISOString())
      select(config.id)
      return true
    } catch { return false }
  }
  function newReport() {
    const first = choices[0]
    if (!first) return
    const end = first.endDate && isDateOnly(first.endDate) ? addDateDays(first.endDate, 1)! : today
    const start = first.startDate && isDateOnly(first.startDate) && first.startDate < end ? first.startDate : addDateDays(end, -7)!
    setEditing({ version: 1, id: crypto.randomUUID(), ownerId: source.ownerId, accountId: source.accountId, collaborationId: first.id,
      title: first.title.slice(0, 120), start, end: source.fixture ? first.endDate : end, scope: 'organic', basis: 'interval', contentIds: null,
      objective: '', commentary: '', targets: [], sections: [...sections], updatedAt: new Date().toISOString(),
      confidential: true, shared: false, shareDelivery: false, shareCommentary: false, shareMetric: null })
  }

  // The print portal exists only during the native print operation and receives only a fresh shared projection.
  useEffect(() => {
    const clear = () => setPrintable(null)
    window.addEventListener('afterprint', clear)
    return () => window.removeEventListener('afterprint', clear)
  }, [])
  function print() {
    if (!access.fresh('FUN-017').allowed || !access.fresh('FUN-046').allowed) {setPrintMessage('Export unavailable.');return}
    let current: { document: SharedReport; revision: string } | null = null
    try {
      const settings = restoreReports(localStorage.getItem(key), source.ownerId, source.accountId).find(row => row.id === active)
      const currentRecord = settings ? choicesById.get(settings.collaborationId) : undefined
      if (settings && currentRecord && settings.updatedAt === config?.updatedAt) {
        const document = access.operations.printableReport({ settings, record: currentRecord, source, now: new Date().toISOString(), studio, timezone })
        if (document) current = { document, revision: settings.updatedAt }
      }
    } catch { /* No current authorization means no print. */ }
    if (!current) {
      setPrintable(null)
      setPrintMessage('Printing is unavailable. Check the current sharing settings.')
      return
    }
    flushSync(() => setPrintable(current))
    window.print()
  }

  const editContent = editing && report && editing.collaborationId === report.settings.collaborationId ?
    (report.evidence?.candidates ?? []).map((id, i) => ({ id, title: report.evidence?.content.find(row => row.mediaId === id)?.title ?? 'Verified post ' + (i + 1) })) : []
  return <>
    <div className="toolkit-report-actions c15-controls">
      <label>Saved report <select value={config && record ? active : ''} onChange={event => { select(event.target.value); setEditing(null) }}>
        <option value="">Select a report</option>
        {saved.filter(item => choicesById.has(item.collaborationId)).map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
      </select></label>
      <button type="button" className="small-button primary" disabled={!choices.length} onClick={newReport}>New report</button>
      {config && record && <button type="button" className="small-button" onClick={() => setEditing(config)}>Edit report</button>}
      {editing && <button type="button" className="small-button" onClick={() => setEditing(null)}>Close settings</button>}
    </div>
    {!choices.length && <p>No eligible collaborations are available. Confirm scope in Collaborations to include delivery status.</p>}
    {editing && <CampaignReportEditor key={'editor-' + editing.id} initial={editing} choices={choices} content={editContent} onSave={save}
      sourceConfidential={source.confidentialIds?.has(editing.collaborationId) ?? false}
      onRevoke={() => {
        const existing = saved.find(row => row.id === editing.id)
        return !!existing && save({ ...existing, shared: false, confidential: true, updatedAt: new Date().toISOString() })
      }} />}
    {report && <CampaignReportResults key={'results-' + report.settings.id} report={report} />}
    {preview && <section className="c15-preview"><h3>Shareable preview</h3>
      <CampaignReportDocument report={preview} />
      <div className="c14-print-controls"><button type="button" className="small-button primary" onClick={print}>Print / Save as PDF</button>
        <p className="field-hint">Copies saved outside CCB cannot be recalled.</p></div>
    </section>}
    {printMessage && <p role="status">{printMessage}</p>}
    {printable && preview && config?.updatedAt === printable.revision &&
      createPortal(<div className="c14-print-route c15-print-root"><CampaignReportDocument report={printable.document} /></div>, document.body)}
  </>
}

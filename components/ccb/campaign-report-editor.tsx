import { useState, type FormEvent } from 'react'
import type { CollaborationRecord } from '@/lib/professional-data'
import { basisLabels } from '@/lib/campaign-reporting/report'
import { measurementBases } from '@/lib/campaign-reporting/evidence'
import { paidScopes } from '@/lib/content-intelligence/contracts'
import { restoreReport, restoreTarget, sections, shareMetrics, targetUnits, type ReportSettings } from '@/lib/campaign-reporting/settings'
import { displayNumber, lifecycleLabel } from './campaign-report-document'

const sectionNames = { delivery: 'Delivery', performance: 'Content performance', targets: 'KPI targets',
  comparisons: 'Content comparisons', outcomes: 'Campaign outcomes', commentary: 'Creator commentary' }
export const targetLabels: Record<keyof typeof targetUnits, string> = {
  views: 'Content views', 'summed-content-reach': 'Summed content reach', 'total-interactions': 'Content interactions',
  'unique-reach': 'Unique campaign reach', 'interaction-rate': 'Interactions per reach', conversions: 'Attributed conversions',
}
export function targetLabel(target: ReportSettings['targets'][number]) {
  const threshold = target.direction === 'range' ? displayNumber(target.value) + ' to ' + displayNumber(target.upper ?? null) :
    (target.direction === 'maximum' ? 'At most ' : 'At least ') + displayNumber(target.value)
  return targetLabels[target.metric as keyof typeof targetLabels] + ' · ' + threshold + ' ' + target.unit
}

export function CampaignReportEditor({ initial, choices, content, onSave, onRevoke, sourceConfidential }: {
  initial: ReportSettings; choices: readonly CollaborationRecord[]; content: readonly { id: string; title: string }[]
  onSave: (config: ReportSettings) => boolean; onRevoke: () => boolean; sourceConfidential: boolean
}) {
  const [draft, setDraft] = useState(initial)
  const [status, setStatus] = useState('')
  const [targetField, setTargetField] = useState<keyof typeof targetUnits>('views')
  const [targetDirection, setTargetDirection] = useState<ReportSettings['targets'][number]['direction']>('minimum')
  const [threshold, setThreshold] = useState('')
  const [upper, setUpper] = useState('')
  const [objective, setObjective] = useState('')
  const update = (change: Partial<ReportSettings>) => { setDraft(current => ({ ...current, ...change })); setStatus('') }
  const addTarget = () => {
    const target = threshold.trim() && (targetDirection !== 'range' || upper.trim()) && restoreTarget({
      objective, scope: draft.scope, basis: draft.basis, windowStart: draft.start, windowEnd: draft.end, metric: targetField,
      unit: targetUnits[targetField], direction: targetDirection, value: Number(threshold), upper: Number(upper),
    })
    if (!target) { setStatus('Enter an agreed target with a valid reporting period and value.'); return }
    update({ targets: [...draft.targets, target] })
    setThreshold(''); setUpper(''); setObjective('')
  }
  const save = (event: FormEvent) => {
    event.preventDefault()
    const report = restoreReport({ ...draft, updatedAt: new Date().toISOString() }, initial.ownerId, initial.accountId)
    if (!report) { setStatus('Enter a title and a reporting end date after the start date.'); return }
    setStatus(onSave(report) ? 'Report settings saved.' : 'Report settings could not be saved.')
  }
  return <form onSubmit={save} className="c15-editor">
    <div className="toolkit-form-grid c15-fields">
      <label>Collaboration<select value={draft.collaborationId} onChange={e => {
        const row = choices.find(r => r.id === e.target.value)
        if (row) update({ collaborationId: row.id, title: row.title, contentIds: null, objective: '', commentary: '', targets: [],
          shared: false, confidential: true, shareDelivery: false, shareCommentary: false, shareMetric: null })
      }}><option value="">Select a collaboration</option>{choices.map(row => <option key={row.id} value={row.id}>
        {row.title} · {row.workflow?.sourceKind === 'external' ? 'External' : 'CCB'} · {lifecycleLabel(row.workflow?.lifecycle ?? '')}
      </option>)}</select></label>
      <label>Report title<input required maxLength={120} value={draft.title} onChange={e => update({ title: e.target.value })} /></label>
      <label>Start date<input type="date" required value={draft.start} onChange={e => update({ start: e.target.value })} /></label>
      <label>End date (excluded)<input type="date" required value={draft.end} onChange={e => update({ end: e.target.value })} /></label>
      <label>Measurement basis<select value={draft.basis} onChange={e => update({ basis: e.target.value as ReportSettings['basis'] })}>
        {measurementBases.map(basis => <option key={basis} value={basis}>{basisLabels[basis]}</option>)}
      </select></label>
      <label>Paid scope<select value={draft.scope} onChange={e => update({ scope: e.target.value as ReportSettings['scope'] })}>
        {paidScopes.map(scope => <option key={scope} value={scope}>{scope === 'unknown' ? 'Unspecified' : scope === 'organic' ? 'Organic' : 'Organic and paid'}</option>)}
      </select></label>
      <label>Creator-recorded objective<textarea maxLength={1000} value={draft.objective} onChange={e => update({ objective: e.target.value })} /></label>
      <label>Creator commentary<textarea maxLength={6000} value={draft.commentary} onChange={e => update({ commentary: e.target.value })} /></label>
    </div>
    {!!content.length && initial.collaborationId === draft.collaborationId && <fieldset><legend>Campaign content</legend>
      <label><input type="checkbox" checked={draft.contentIds === null} onChange={e => update({ contentIds: e.target.checked ? null : content.map(item => item.id) })} /> All verified campaign content</label>
      {draft.contentIds !== null && content.map(item => <label key={item.id}><input type="checkbox" checked={draft.contentIds?.includes(item.id)}
        onChange={e => update({ contentIds: e.target.checked ? [...draft.contentIds!, item.id] : draft.contentIds!.filter(id => id !== item.id) })} /> {item.title}</label>)}
    </fieldset>}
    <fieldset><legend>Report sections</legend><div className="c15-options">{sections.map(section => <label key={section}><input type="checkbox" checked={draft.sections.includes(section)}
      onChange={e => update({ sections: e.target.checked ? [...draft.sections, section] : draft.sections.filter(item => item !== section) })} /> {sectionNames[section]}</label>)}</div></fieldset>
    <details className="toolkit-disclosure"><summary>Agreed KPI targets</summary>
      <p className="field-hint">Record targets from your agreement. Each target keeps the period, audience scope and measurement basis shown when you add it.</p>
      <ul className="c15-target-list">{draft.targets.map((target, i) => <li key={i}>{targetLabel(target)}{target.objective && ' · ' + target.objective}
        <button type="button" className="small-button" onClick={() => update({ targets: draft.targets.filter((_, j) => j !== i) })}>Remove target</button></li>)}</ul>
      <div className="toolkit-form-grid c15-fields">
        <label>Target objective<input value={objective} maxLength={160} onChange={e => setObjective(e.target.value)} /></label>
        <label>KPI metric<select value={targetField} onChange={e => setTargetField(e.target.value as typeof targetField)}>
          {Object.keys(targetUnits).map(key => <option key={key} value={key}>{targetLabels[key as typeof targetField]}</option>)}
        </select></label>
        <label>Target direction<select value={targetDirection} onChange={e => setTargetDirection(e.target.value as typeof targetDirection)}>
          <option value="minimum">At least</option><option value="maximum">At most</option><option value="range">Range</option>
        </select></label>
        <label>Target value<input type="number" step="any" min="0" value={threshold} onChange={e => setThreshold(e.target.value)} /></label>
        {targetDirection === 'range' && <label>Upper target<input type="number" min="0" step="any" value={upper} onChange={e => setUpper(e.target.value)} /></label>}
      </div>
      <button type="button" className="small-button" disabled={draft.targets.length >= 24} onClick={addTarget}>Add agreed target</button>
    </details>
    <fieldset><legend>Shareable report</legend>
      {sourceConfidential && <p>This collaboration is confidential under the source policy.</p>}
      <label><input type="checkbox" checked={draft.confidential} disabled={sourceConfidential} onChange={e => update({ confidential: e.target.checked, shared: false })} /> Keep the report private</label>
      <label><input type="checkbox" checked={draft.shared} disabled={draft.confidential || sourceConfidential} onChange={e => update({ shared: e.target.checked })} /> Authorize external preview and printing</label>
      <label><input type="checkbox" disabled={!draft.shared} checked={draft.shareDelivery} onChange={e => update({ shareDelivery: e.target.checked })} /> Include delivery summary</label>
      <label><input type="checkbox" disabled={!draft.shared} checked={draft.shareCommentary} onChange={e => update({ shareCommentary: e.target.checked })} /> Include creator commentary</label>
      <label>Share one campaign metric<select disabled={!draft.shared} value={draft.shareMetric ?? ''} onChange={e => update({ shareMetric: (e.target.value || null) as ReportSettings['shareMetric'] })}>
        <option value="">No performance metric</option>{shareMetrics.map(metric => <option key={metric} value={metric}>{metric === 'reach' ? 'Summed content reach' : metric === 'views' ? 'Content views' : 'Content interactions'}</option>)}
      </select></label>
      <p className="field-hint">Shared metrics require coverage for the full campaign. Copies saved outside CCB cannot be recalled.</p>
    </fieldset>
    <div className="toolkit-report-actions">
      <button type="submit" className="small-button primary">Save and generate report</button>
      {initial.shared && <button type="button" className="small-button" onClick={() => {
        if (onRevoke()) { update({ shared: false, confidential: true }); setStatus('Sharing revoked.') }
      }}>Revoke sharing</button>}
    </div>
    {status && <p role="status">{status}</p>}
  </form>
}

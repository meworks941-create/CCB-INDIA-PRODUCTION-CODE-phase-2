import { useState } from 'react'
import type { GeneratedReport } from '@/lib/campaign-reporting/report'
import { basisLabels } from '@/lib/campaign-reporting/report'
import { displayNumber, lifecycleLabel, percent } from './campaign-report-document'
import { targetLabel } from './campaign-report-editor'

export function CampaignReportResults({ report }: { report: GeneratedReport }) {
  const { settings, delivery, summary, outcomes } = report
  const [sort, setSort] = useState('title')
  const [filter, setFilter] = useState('all')
  const has = (section: typeof settings.sections[number]) => settings.sections.includes(section)
  const content = (report.evidence?.content ?? []).filter(row => filter === 'all' || Object.keys(row.counts).length)
    .sort((a, b) => sort === 'views' ? (b.counts.views ?? -1) - (a.counts.views ?? -1) || a.mediaId.localeCompare(b.mediaId) :
      a.title.localeCompare(b.title) || a.mediaId.localeCompare(b.mediaId))
  const eligibleTargets = report.targets.filter(target => target.observed !== null)
  const achieved = eligibleTargets.filter(target => target.status === 'achieved').length
  return <article className="toolkit-report-card c15-results">
    <div className="toolkit-report-head"><div><h3>{settings.title}</h3><p>{report.sourceKind === 'external' ? 'Creator-recorded external collaboration' : 'CCB collaboration'} · {lifecycleLabel(report.lifecycle)}</p></div>
      <span className="data-badge">{report.final ? 'Completed campaign' : report.lifecycle === 'cancelled' ? 'Cancelled campaign' : 'Progress report'}</span></div>
    <p>{settings.start} to {settings.end} (end excluded) · {basisLabels[settings.basis]} · {settings.scope === 'unknown' ? 'Paid scope unspecified' : settings.scope === 'organic' ? 'Organic' : 'Organic and paid'}</p>
    {report.evidence && <p>Source {report.evidence.context.provider} · {report.evidence.context.timezone}</p>}
    {report.listedObjective && <p><strong>Opportunity objective</strong> {report.listedObjective}</p>}
    {settings.objective && <p className="c15-commentary"><strong>Creator-recorded objective</strong> {settings.objective}</p>}
    {has('delivery') && <section><h4>Delivery</h4>{delivery ? <>
      <div className="toolkit-report-metrics">
        <span>Required complete <strong>{delivery.requiredCompleted} / {delivery.requiredTotal} · {percent(delivery.progressPercent)}</strong></span>
        <span>Optional complete <strong>{delivery.optionalCompleted} / {delivery.optionalTotal}</strong></span>
        <span>Submitted / awaiting review <strong>{delivery.submitted}</strong></span>
        <span>Changes requested <strong>{delivery.changesRequested}</strong></span>
        <span>Approvals recorded <strong>{delivery.approved}</strong></span>
        <span>Published <strong>{delivery.published}</strong></span>
        <span>Required work outstanding <strong>{delivery.requiredTotal - delivery.requiredCompleted}</strong></span>
        <span>Overdue outstanding <strong>{delivery.overdueOutstanding}</strong></span>
        <span>On time <strong>{percent(delivery.onTimePercent)}</strong><small>{delivery.onTime} of {delivery.onTimeEligible} with completion dates and deadlines</small></span>
      </div>
      {delivery.reason && <p>{delivery.reason}</p>}
      {!!report.deliverables.length && <ul>{report.deliverables.map(row => <li key={row.id}>
        <strong>{row.title}</strong> · {row.required ? 'Required' : 'Optional'} · {row.state.replaceAll('-', ' ')}
        {row.due && ' · Due ' + row.due}{row.referenceStatus && ' · ' + row.referenceStatus}
        {row.link && <> · <a href={row.link} target="_blank" rel="noreferrer">Instagram reference</a></>}
      </li>)}</ul>}
    </> : <p>Delivery completion is unavailable until the scope is confirmed.</p>}</section>}
    {has('performance') && <section><h4>Campaign content performance</h4>
      {report.metrics.some(m => m.value !== null) ? <div className="toolkit-report-metrics">{report.metrics.filter(m => m.value !== null).map(m => <span key={m.metric}>{m.label}
        <strong>{displayNumber(m.value)}</strong><small>{m.coverage.eligible} of {m.coverage.applicable} applicable posts</small></span>)}</div> :
        <p>Campaign analytics are unavailable for the selected posts and period.</p>}
      {summary?.interaction.applicableCount ? <p>Weighted interactions per summed content reach <strong>{percent(summary.interaction.weightedPercent)}</strong>.
        Mean {percent(summary.interaction.meanPercent)} · median {percent(summary.interaction.medianPercent)}.
        Paired evidence for {summary.interaction.eligibleCount} of {summary.interaction.applicableCount} posts ({percent(summary.interaction.pairedCoveragePercent)}).</p> : null}
      {!!report.evidence?.content.length && <>
        <div className="c15-options">
          <label>Sort content <select value={sort} onChange={e => setSort(e.target.value)}><option value="title">Title</option><option value="views">Views</option></select></label>
          <label>Show content <select value={filter} onChange={e => setFilter(e.target.value)}><option value="all">All verified publications</option><option value="measured">With analytics</option></select></label>
        </div>
        <ul>{content.map(row => <li key={row.mediaId}><strong>{row.title}</strong> · {row.format} · {row.observedAt === null ? 'Analytics unavailable' :
          <>Observed {new Date(row.observedAt).toISOString().slice(0, 10)} · Views {displayNumber(row.counts.views ?? null)} · Reach {displayNumber(row.counts.reach ?? null)} · Interactions {displayNumber(row.counts.totalInteractions ?? null)}</>}
          {row.overlaps && ' · Also linked to another campaign'}
        </li>)}</ul>
      </>}
    </section>}
    {has('targets') && <section><h4>Agreed KPI targets</h4>
      {!report.targets.length ? <p>No agreed targets recorded.</p> : <>
        <p>{achieved} confirmed achieved · {eligibleTargets.length} assessable · {report.targets.length} recorded</p>
        <ul>{report.targets.map((row, i) => <li key={i}><strong>{targetLabel(row.target)}</strong>{row.target.objective && ' · ' + row.target.objective}
          <div>{row.target.windowStart} to {row.target.windowEnd} · {basisLabels[row.target.basis]} · {row.target.scope}</div>
          <div>Result {displayNumber(row.observed)} · {row.status.replaceAll('-', ' ')}{row.achievementPercent !== null && ' · ' + percent(row.achievementPercent) + ' of target'}</div>
        </li>)}</ul>
      </>}
    </section>}
    {has('comparisons') && <section><h4>Content comparisons</h4>
      {!report.rankings.length && !report.comparisons.length && <p>No comparable content or historical baseline is available. Select first seven days to use compatible historical observations when available.</p>}
      {report.rankings.map((group, i) => <p key={i}>{group.format} · {group.count} compatible posts · mean {displayNumber(group.mean)} views · median {displayNumber(group.median)} · range {displayNumber(group.min)} to {displayNumber(group.max)}.
        {' '}Highest views {report.evidence?.content.find(row => row.mediaId === group.ranked[0].id)?.title} ({displayNumber(group.ranked[0].value)}).</p>)}
      {report.comparisons.map(row => <p key={row.id}><strong>{row.title}</strong> · compared with earlier {row.baseline.format} posts at seven days.
        {row.viewDifference && <> Views difference {displayNumber(row.viewDifference.absolute)} ({percent(row.viewDifference.relativePercent)} relative), {row.baseline.viewsCount} reference posts.</>}
        {row.rateDifference && <> Interaction rate difference {displayNumber(row.rateDifference.percentagePoints)} percentage points ({percent(row.rateDifference.relativePercent)} relative), {row.baseline.rateCount} reference posts.</>}
        {' '}Historical period {row.baseline.start.slice(0, 10)} to {row.baseline.end}.</p>)}
      {(report.rankings.length > 0 || report.comparisons.length > 0) && <p>These comparisons describe the available posts. Small samples limit generalization, and differences do not establish a campaign effect.</p>}
    </section>}
    {has('outcomes') && <section><h4>Observed and attributed outcomes</h4>
      <p>Unique campaign reach {displayNumber(outcomes.uniqueReach)} · Attributed conversions {displayNumber(outcomes.conversions)} · Attributed follows {displayNumber(outcomes.campaignAttributedGrowth)}.</p>
      <p>Contextual account follower change {displayNumber(outcomes.contextualGrowth.followers)} ({percent(outcomes.contextualGrowth.percent)}).</p>
      {outcomes.attributionDefinitions.map(d => <p key={d.event}>{d.event === 'conversion' ? 'Conversion' : 'Follower'} attribution · {d.source} · {d.rule} · {d.lookbackDays} days.</p>)}
    </section>}
    {has('commentary') && settings.commentary && <section><h4>Creator commentary</h4><p className="c15-commentary">{settings.commentary}</p></section>}
    <details className="toolkit-disclosure"><summary>Measurement notes</summary><ul>{report.limitations.map(note => <li key={note}>{note}</li>)}</ul></details>
  </article>
}

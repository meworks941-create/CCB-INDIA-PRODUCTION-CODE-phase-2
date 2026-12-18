import type { SharedReport } from '@/lib/campaign-reporting/report'

const number = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 })
export const displayNumber = (value: number | null) => value === null ? 'Unavailable' : number.format(value)
export const percent = (value: number | null) => value === null ? 'Unavailable' : displayNumber(value) + '%'
export const lifecycleLabel = (value: string) => ({
  'awaiting-agreement': 'Scope pending', confirmed: 'Confirmed', 'in-progress': 'In progress', completed: 'Completed', cancelled: 'Cancelled',
})[value] ?? value

export function CampaignReportDocument({ report }: { report: SharedReport }) {
  return <article className="c14-document c15-document">
    <header>
      {report.example && <p className="data-badge">Fictional example · no customer data</p>}
      <h2>{report.title}</h2>
      <p>{lifecycleLabel(report.lifecycle)} · {report.from} to {report.until} (end excluded)</p>
      <p>{report.basis} · {report.scope === 'unknown' ? 'Paid scope unspecified' : report.scope === 'organic' ? 'Organic' : 'Organic and paid'} · {report.timezone}</p>
      <p>Generated {report.generatedAt.slice(0, 16).replace('T', ' ')} UTC</p>
    </header>
    {report.delivery && <section><h3>Delivery summary</h3><p>{report.delivery.completed} of {report.delivery.required} required deliverables complete · {percent(report.delivery.percent)}</p></section>}
    {report.metrics.length > 0 && <section><h3>Campaign performance</h3>
      <dl>{report.metrics.map(metric => <div key={metric.id}><dt>{metric.label}</dt><dd>{displayNumber(metric.value)} {metric.unit}</dd></div>)}</dl>
      {report.metrics.some(metric => metric.id === 'reach') && <p>Summed content reach can count the same account for multiple posts.</p>}
    </section>}
    {report.commentary && <section><h3>Creator commentary</h3>{report.commentary.split(/\n\s*\n/).map((paragraph, i) =>
      <p key={i} className={paragraph.length <= 500 ? 'c15-commentary c15-keep-paragraph' : 'c15-commentary'}>{paragraph}</p>)}</section>}
  </article>
}

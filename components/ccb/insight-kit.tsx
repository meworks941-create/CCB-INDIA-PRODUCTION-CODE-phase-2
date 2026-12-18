'use client'
// Shared customer-facing presentation kit for the Creator intelligence modules (C01–C06).
// Presentation only: every value shown comes from the module engines; nothing here calculates or estimates data.
import {InsightDialog} from './insight-dialog'
import {useState} from 'react'
import type { ReactNode } from 'react'
import { ArrowRight, CircleDashed, HelpCircle, Lightbulb, Sparkles } from 'lucide-react'

export type Tone = 'positive' | 'neutral' | 'attention' | 'empty'

/** Data selector: the creator's own account first, then clearly labelled example accounts for previewing populated states. */
export function DataSelect<T extends string>({ value, onChange, examples, id }: { value: T | ''; onChange: (v: T | '') => void; examples: readonly { value: T; label: string }[]; id: string }) {
  return <label className="ix-field" htmlFor={id}><span>Data</span>
    <select id={id} className="ix-select" value={value} onChange={e => onChange(e.target.value as T | '')}>
      <option value="">Your account</option>
      <optgroup label="Example accounts">{examples.map(x => <option key={x.value} value={x.value}>{x.label}</option>)}</optgroup>
    </select></label>
}

export function PeriodSelect<P extends number>({ value, onChange, options, id, note }: { value: P; onChange: (p: P) => void; options: readonly P[]; id: string; note?: (p: P) => string }) {
  return <label className="ix-field" htmlFor={id}><span>Period</span>
    <select id={id} className="ix-select" value={value} onChange={e => onChange(Number(e.target.value) as P)}>
      {options.map(p => <option key={p} value={p}>Last {p} days{note ? note(p) : ''}</option>)}
    </select></label>
}

/** Top of a module: one headline answering what is happening, why it matters and what to do next. */
export function Headline({ tone, label, title, why, next, controls, example }: { tone: Tone; label: string; title?: string; why?: string; next?: string; controls?: ReactNode; example?: boolean }) {
  return <section className={'ix-headline ' + tone} aria-label={label}>
    <div className="ix-headline-top">
      <span className="ix-eyebrow">{label}{example && <span className="ix-example-tag">Example data</span>}</span>
      {controls && <div className="ix-controls">{controls}</div>}
    </div>
    {title && <h2 className="ix-headline-title">{title}</h2>}
    {(why || next) && <div className="ix-headline-grid">
      {why && <div><span>Why it matters</span><p>{why}</p></div>}
      {next && <div><span>What to do next</span><p>{next}</p></div>}
    </div>}
  </section>
}

export interface MetricItem { label: string; value: string; note?: string; trend?: 'up' | 'down' | 'flat' | null }
export function Metrics({ items, label }: { items: readonly MetricItem[]; label: string }) {
  return <dl className="ix-metrics" aria-label={label}>{items.map(m => <div key={m.label} className="ix-metric">
    <dt>{m.label}</dt><dd><strong className={m.trend ? 'trend-' + m.trend : ''}>{m.value}</strong>{m.note && <small>{m.note}</small>}</dd></div>)}</dl>
}

export function Section({ id, title, subtitle, actions, children, wide }: { id: string; title: string; subtitle?: string; actions?: ReactNode; children: ReactNode; wide?: boolean }) {
  return <section className={'ix-section' + (wide ? ' wide' : '')} aria-labelledby={id}>
    <header className="ix-section-head"><div><h2 id={id}>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>{actions && <div className="ix-section-actions">{actions}</div>}</header>
    {children}
  </section>
}

/** The single empty state for a section. It explains what is missing and how to unlock it; it never shows placeholder values. */
export function EmptyState({ title, body, hint, list, compact }: { title: string; body: string; hint?: string; list?: readonly string[]; compact?: boolean }) {
  return <div className={'ix-empty' + (compact ? ' compact' : '')} role="status">
    <CircleDashed size={compact ? 18 : 22} aria-hidden="true" />
    <div><strong>{title}</strong><p>{body}</p>{list && list.length > 0 && <ul>{list.map(l => <li key={l}>{l}</li>)}</ul>}{hint && <small>{hint}</small>}</div>
  </div>
}

/** Compact, optional plain-language explanation of how an insight is derived. */
export function Explainer({ title = 'How this is calculated', children }: { title?: string; children: ReactNode }) {
  const [open,show]=useState(false)
  return <><button type="button" className="vi-info" aria-haspopup="dialog" onClick={()=>show(true)}><HelpCircle size={15} aria-hidden="true"/>{title}</button>
   {open&&<InsightDialog title={title} close={()=>show(false)}><div className="ix-explainer-body">{children}</div></InsightDialog>}</>
}

export interface InsightItem { id: string; kind: 'opportunity' | 'attention' | 'context' | 'gap'; title: string; body: string; action?: string; why?: readonly string[]; facts?: readonly { label: string; value: string }[] }
const kindLabel: Record<InsightItem['kind'], string> = { opportunity: 'Opportunity', attention: 'Worth a look', context: 'Context', gap: 'Missing data' }
export function InsightCard({ item }: { item: InsightItem }) {
  return <article className={'ix-insight ' + item.kind}>
    <span className="ix-insight-kind">{item.kind === 'opportunity' ? <Sparkles size={12} aria-hidden="true" /> : null}{kindLabel[item.kind]}</span>
    <h3>{item.title}</h3>
    <p>{item.body}</p>
    {item.facts && item.facts.length > 0 && <dl className="ix-facts">{item.facts.slice(0, 3).map(f => <div key={f.label}><dt>{f.label}</dt><dd>{f.value}</dd></div>)}</dl>}
    {item.action && <p className="ix-action"><Lightbulb size={14} aria-hidden="true" /><span>{item.action}</span></p>}
    {item.why && item.why.length > 0 && <Explainer title="Supporting evidence"><ul>{item.why.map(w => <li key={w}>{w}</li>)}</ul></Explainer>}
  </article>
}
export function Insights({ items, empty }: { items: readonly InsightItem[]; empty: { title: string; body: string } }) {
  return items.length ? <div className="ix-insights">{items.map(i => <InsightCard key={i.id} item={i} />)}</div> : <EmptyState compact title={empty.title} body={empty.body} />
}

export interface BarRow { id: string; label: string; value: number; display: string; note?: string; muted?: boolean; highlight?: boolean }
/** Horizontal bars scaled to the largest row. Values are drawn only from supplied rows. */
export function Bars({ rows, label, compare }: { rows: readonly BarRow[]; label: string; compare?: readonly (number | null)[] }) {
  const max = Math.max(...rows.map(r => r.value), ...(compare ?? []).map(v => v ?? 0)) || 1
  return <ul className="ix-bars" aria-label={label}>{rows.map((r, i) => <li key={r.id} className={(r.muted ? 'muted ' : '') + (r.highlight ? 'highlight' : '')}>
    <span className="ix-bar-label">{r.label}</span>
    <span className="ix-bar-track" aria-hidden="true">
      <b style={{ width: Math.max(1.5, 100 * r.value / max) + '%' }} />
      {compare && compare[i] !== null && compare[i] !== undefined && <i style={{ width: Math.max(1.5, 100 * compare[i]! / max) + '%' }} />}
    </span>
    <span className="ix-bar-value"><strong>{r.display}</strong>{r.note && <small>{r.note}</small>}</span>
  </li>)}</ul>
}

export function Legend({ items }: { items: readonly { label: string; kind: 'primary' | 'secondary' | 'range' }[] }) {
  return <div className="ix-legend" aria-hidden="true">{items.map(i => <span key={i.label}><i className={i.kind} />{i.label}</span>)}</div>
}

export function NextStep({ children }: { children: ReactNode }) {
  return <p className="ix-next"><ArrowRight size={14} aria-hidden="true" /><span>{children}</span></p>
}

/** One quiet line of footnote text (privacy, freshness) at the bottom of a module. */
export function Footnote({ children }: { children: ReactNode }) {
  return <p className="ix-footnote">{children}</p>
}

/** Turn a provider or engine sentence into a clean customer sentence (capitalised, single trailing full stop). */
export const sentence = (t: string | null | undefined) => !t ? '' : t[0].toUpperCase() + t.slice(1) + (/[.!?]$/.test(t) ? '' : '.')
export const kolkataToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** '2026-12-06' → '6 Dec 2026' (or '6 Dec' without the year). */
export const niceDate = (iso: string | null | undefined, year = true) => {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return iso ?? ''
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return d + ' ' + months[m - 1] + (year ? ' ' + y : '')
}
export const compact = (n: number | null | undefined, digits = 1) => n === null || n === undefined || !Number.isFinite(n) ? '—'
  : Math.abs(n) >= 1e6 ? (n / 1e6).toFixed(digits).replace(/\.0$/, '') + 'M' : Math.abs(n) >= 1e4 ? (n / 1e3).toFixed(digits).replace(/\.0$/, '') + 'K'
  : n.toLocaleString('en-IN', { maximumFractionDigits: digits })
export const signedNum = (n: number | null | undefined, digits = 0) => n === null || n === undefined || !Number.isFinite(n) ? '—'
  : (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toLocaleString('en-IN', { maximumFractionDigits: digits })

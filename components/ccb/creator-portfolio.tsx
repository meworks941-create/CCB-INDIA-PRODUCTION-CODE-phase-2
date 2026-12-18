'use client'

import { useEffect, useMemo, useState, type FormEvent, useRef } from 'react'
import { ArrowDown, ArrowUp, Eye, FileText, Globe2, Plus, Printer, ShieldCheck } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import {usePlan,Locked} from './subscription'
import { Button } from '@/components/ui/button'
import { PORTFOLIO_ENQUIRIES_KEY, portfolioPath, portfolioTemplates, type PortfolioProfile } from '@/lib/portfolio-data'
import { nextPortfolioDayMs } from '@/lib/portfolio-analytics'
import { eligibleMetric, metricIds, metricRegistry } from '@/lib/portfolio-disclosure'
import { currentMediaKit, portfolioOwner, portfolioSources } from '@/lib/portfolio-consumers'
import { isMediaKit, initialPortfolioSettings, portfolioSections, previewPortfolio, publishPortfolio, sectionLabels, unpublishPortfolio,
  validatePortfolio, type PortfolioSection, type PortfolioSettings } from '@/lib/portfolio-projection'
import { instagramReference, professionalLink } from '@/lib/portfolio-references'
import type { CollaborationRecord } from '@/lib/professional-data'
import { EmptyState } from './insight-kit'
import { formatPortfolioMetric, SafePortfolio } from './safe-portfolio'

type Props = {
  portfolio: PortfolioProfile
  collaborations: CollaborationRecord[]
  studio: unknown
  onChange: (profile: PortfolioProfile) => void
  onNavigate: (page: string) => void
  onToast: (message: string) => void
  focusSharing?: boolean
  kitMode?: boolean
}

function toggle(list: readonly string[], value: string, checked: boolean) {
  return checked ? [...new Set([...list, value])] : list.filter(item => item !== value)
}
const textLists = [
  ['categories', 'Content categories'], ['skills', 'Skills'], ['languages', 'Languages'],
  ['services', 'Collaboration formats and services'], ['projects', 'Project descriptions'], ['achievements', 'Professional achievements'],
] as const

export function CreatorPortfolio({ portfolio, onChange, onToast, onNavigate, collaborations, studio, focusSharing = false, kitMode = false }: Props) {
  const access=usePlan()
  const [previewMode, setPreviewMode] = useState(false)
  const [showLink, setShowLink] = useState(false)
  const [asOf, setAsOf] = useState(() => new Date())
  useEffect(() => {
    const refresh = () => setAsOf(new Date())
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [])

  const settings = portfolio.disclosure ?? initialPortfolioSettings(portfolioOwner.id)
  const source = useMemo(() => portfolioSources(collaborations, studio, asOf), [collaborations, studio, asOf])
  const availableMetrics = useMemo(() => {
    const rows = new Map()
    for (const row of source.evidence) {
      const metric = eligibleMetric(row, portfolioOwner.id, source.asOf)
      if (metric && (!rows.has(metric.id) || rows.get(metric.id).observedOn < metric.observedOn)) rows.set(metric.id, metric)
    }
    return rows
  }, [source])
  const preview = useMemo(() => kitMode
    ? currentMediaKit({ portfolio, collaborations, studio }, asOf)
    : previewPortfolio(portfolio, settings, portfolioOwner, source),
  [kitMode, portfolio, settings, source, collaborations, studio, asOf])
  const validation = validatePortfolio(portfolio, settings.selectedSections)
  const published = !!(portfolio.published && portfolio.publishedSnapshot)
  const portfolioUrl = portfolioPath(portfolioOwner.handle)
  const kitUrl = portfolioPath(portfolioOwner.handle, true)
  const localLink = (kitMode ? kitUrl : portfolioUrl)
  const update = (patch: Partial<PortfolioProfile>) => onChange({ ...portfolio, ...patch })
  const changeSettings = (patch: Partial<PortfolioSettings>) => update({ disclosure: { ...settings, ...patch } })
  const changeKit = (patch: Partial<PortfolioSettings>) => {
    const at = new Date().toISOString()
    changeSettings({ ...patch, kitCreatedAt: settings.kitCreatedAt ?? at, kitUpdatedAt: at })
  }
  const publish = () => {
    if (!access.fresh('FUN-016').allowed) return
    const result = publishPortfolio(portfolio, settings, portfolioOwner, source.content)
    if (!result.ok) {
      onToast('Review these portfolio fields: ' + [...result.validation.missingRequired, ...result.validation.invalid].join(', ') + '.')
      return
    }
    onChange(result.value)
    onToast(result.value === portfolio ? 'Your published portfolio is current.' : 'Your portfolio is published in this browser.')
  }
  const addReference = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const url = instagramReference(form.get('url'))
    const references = portfolio.references ?? []
    if (!url || references.some(item => item.url === url) || references.length >= 40) {
      onToast('Enter a new Instagram Reel, post, or video link. You can save up to 40 links.')
      return
    }
    const title = String(form.get('title') ?? '').trim()
    const description = String(form.get('description') ?? '').trim()
    if (!title) { onToast('Add a title for this link.'); return }
    const id = 'manual:' + crypto.randomUUID()
    update({ references: [...references, { id, title, url, description, format: String(form.get('format')) }],
      disclosure: { ...settings, selectedContentIds: [...settings.selectedContentIds, id] } })
    event.currentTarget.reset()
  }
  const addLink = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const url = professionalLink(new FormData(event.currentTarget).get('url'))
    if (!url || (portfolio.links ?? []).includes(url) || (portfolio.links?.length ?? 0) >= 10) {
      onToast('Enter a new HTTPS portfolio link. You can save up to 10 links.')
      return
    }
    update({ links: [...(portfolio.links ?? []), url] })
    event.currentTarget.reset()
  }
  const sharing = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    if (!focusSharing || !sharing.current) return
    sharing.current.open = true
    sharing.current.querySelector('summary')?.focus()
    sharing.current.scrollIntoView({ block: 'center' })
  }, [focusSharing])
  const moveSection = (section: string, index: number, direction: number) => {
    const sections = [...(kitMode ? settings.kitSections : settings.selectedSections)]
    const next = index + direction
    if (next < 0 || next >= sections.length) return
    sections[index] = sections[next]
    sections[next] = section
    if (kitMode) changeKit({ kitSections: sections })
    else changeSettings({ selectedSections: sections })
  }
  const order = kitMode ? settings.kitSections : settings.selectedSections
  const orderedSections = [...order, ...portfolioSections.filter(section => !order.includes(section))]
  const kit = isMediaKit(preview) ? preview : undefined
  const ownedCompleted = collaborations.filter(item => item.workflow?.ownerCreatorId === portfolioOwner.id && item.workflow.lifecycle === 'completed')
  const contentOptions = [...source.content, ...(portfolio.references ?? [])]
  const missingContent = settings.selectedContentIds.filter(id => !contentOptions.some(item => item.id === id))
  if (!kitMode && !access.feature('FUN-016').allowed) return <><Locked result={access.feature('FUN-016')}/><section className="panel"><h2>Analytics sharing</h2>
    <p>Review your published profile or withdraw its disclosure.</p><button className="small-button" onClick={()=>onNavigate('View as Brand')}>View as Brand</button>
    {published&&<button className="small-button" onClick={()=>{if(access.fresh('FUN-044').allowed)onChange(unpublishPortfolio(portfolio,portfolioOwner.id))}}>Unpublish portfolio and revoke sharing</button>}
    {settings.selectedMetrics.map(id=><button key={id} className="small-button" onClick={()=>{if(access.fresh('FUN-044').allowed)changeSettings({selectedMetrics:settings.selectedMetrics.filter(m=>m!==id)})}}>Revoke {id}</button>)}</section></>
  return <>
    <div className="portfolio-titlebar">
      <div className="portfolio-status"><span className={'portfolio-status-dot' + (published ? ' is-live' : '')} />
        {kitMode ? 'Media kit' : published ? 'Portfolio published in this browser' : 'Portfolio draft'}
        <span className="portfolio-status-separator">·</span>{kitMode ? 'Configuration saves as you edit' : 'Profile edits are saved as a draft'}</div>
      <div className="portfolio-actions">
        <Button variant="outline" size="sm" onClick={() => setPreviewMode(!previewMode)}><Eye data-icon="inline-start" />{previewMode ? 'Back to editing' : 'Focus preview'}</Button>
        <Button variant="outline" size="sm" onClick={() => onNavigate(kitMode ? 'My Portfolio' : 'Media Kit')}><FileText data-icon="inline-start" />{kitMode ? 'Edit portfolio' : 'Open media kit'}</Button>
        {published && <Button variant="outline" size="sm" onClick={() => setShowLink(!showLink)} aria-expanded={showLink}>{showLink ? 'Hide local link' : 'Show local link'}</Button>}
        {!kitMode && <><Button variant="outline" size="sm" onClick={() => onNavigate('View as Brand')}>View as Brand</Button><Button className="c14-publish-action" size="sm" onClick={publish}><Globe2 data-icon="inline-start" />{published ? 'Publish changes' : 'Publish portfolio'}</Button>
          {published && <Button variant="outline" size="sm" onClick={() => { onChange(unpublishPortfolio(portfolio, portfolioOwner.id)); onToast('Portfolio unpublished.') }}>Unpublish</Button>}</>}
      </div>
    </div>
    {published && showLink && <section className="panel c14-link-panel">
      <QRCodeSVG value={new URL(localLink, window.location.origin).href} size={96} title="Local preview link" />
      <div><p>This preview uses data saved in this browser. Share a saved PDF with someone on another device.</p>
        <a className="small-button" href={localLink} target="_blank" rel="noreferrer">Open local preview</a>
        <button className="small-button" onClick={async () => {
          try { if(!access.fresh('FUN-046').allowed){onToast('Export unavailable.');return} await navigator.clipboard.writeText(new URL(localLink, window.location.origin).href); onToast('Local preview link copied.') }
          catch { onToast('Clipboard access is unavailable. Open the preview and copy its address.') }
        }}>Copy local link</button></div>
    </section>}

    <div className={'portfolio-builder-grid' + (previewMode ? ' c14-preview-only' : '')}>
      {!previewMode && <aside className="panel portfolio-editor">
        <div className="portfolio-editor-heading"><div><h2>{kitMode ? 'Media kit settings' : 'Portfolio details'}</h2></div></div>
        {kitMode ? <div className="form-stack">
          <label className="form-field">Kit title<input maxLength={120} value={settings.kitTitle ?? ''} placeholder="Creator media kit" onChange={event => changeKit({ kitTitle: event.target.value })} /></label>
          <label className="form-field">Layout<select value={settings.kitLayout ?? 'editorial'} onChange={event => changeKit({ kitLayout: event.target.value === 'compact' ? 'compact' : 'editorial' })}>
            <option value="editorial">Editorial</option><option value="compact">Compact</option></select></label>
          <p className="field-hint">The kit uses your published portfolio and current sharing permissions. Copies saved outside CCB cannot be recalled.</p>
        </div> : <>
          <div className="form-stack">
            <label className="form-field">Display name<input value={portfolio.name} maxLength={100} onChange={event => update({ name: event.target.value })} /></label>
            <label className="form-field">Connected Instagram account<input value={portfolioOwner.handle} readOnly /></label>
            <label className="form-field">Professional headline<input value={portfolio.headline} maxLength={100} onChange={event => update({ headline: event.target.value })} /></label>
            <label className="form-field">Biography<textarea value={portfolio.bio} maxLength={3000} rows={5} onChange={event => update({ bio: event.target.value })} /></label>
            <label className="form-field">Location<input value={portfolio.location} maxLength={160} onChange={event => update({ location: event.target.value })} /></label>
            {textLists.map(([key, label]) => <ListField key={key} label={label} values={portfolio[key] ?? []}
              onChange={values => update({ [key]: values })} />)}
            <label className="form-field">Professional email<input type="email" maxLength={200} value={portfolio.email} onChange={event => update({ email: event.target.value })} /></label>
            <label className="form-field">Portfolio template<select value={portfolio.template} onChange={event => {
              const next = portfolioTemplates.find(template => template.id === event.target.value)
              if (next) update({ template: next.id })
            }}>{portfolioTemplates.map(template => <option key={template.id} value={template.id}>{template.name}</option>)}</select></label>
            <p className="field-hint">{validation.satisfied} of {validation.applicable} profile details filled. Analytics sharing is optional.</p>
          </div>
          <details className="c14-editor-section">
            <summary>Professional links</summary>
            <form className="form-stack" onSubmit={addLink}><label className="form-field">Website or portfolio URL<input name="url" type="url" required maxLength={400} /></label><Button size="sm" variant="outline" type="submit">Add link</Button></form>
            {(portfolio.links ?? []).map(link => <div className="c14-control-line" key={link}><span>{link}</span><button className="small-button" onClick={() => update({ links: portfolio.links?.filter(item => item !== link) })}>Remove</button></div>)}
          </details>
          <details className="c14-editor-section">
            <summary>Featured content</summary>
            <p className="field-hint">Choose published Content Studio records or add an Instagram link. Supplied links are not verified.</p>
            {contentOptions.map(item => <label className="portfolio-stat-toggle" key={item.id}>
              <input type="checkbox" checked={settings.selectedContentIds.includes(item.id)} onChange={event => changeSettings({
                selectedContentIds: toggle(settings.selectedContentIds, item.id, event.target.checked),
              })} /><span>{item.title}</span></label>)}
            {missingContent.map(id => <div className="c14-control-line" key={id}><span>Content no longer available</span><button className="small-button" onClick={() => changeSettings({ selectedContentIds: toggle(settings.selectedContentIds, id, false) })}>Clear selection</button></div>)}
            <form className="form-stack" onSubmit={addReference}>
              <label className="form-field">Instagram post URL<input name="url" type="url" required maxLength={240} /></label>
              <label className="form-field">Title<input name="title" required maxLength={160} /></label>
              <label className="form-field">Format<select name="format"><option>Reel</option><option>Post</option><option>Carousel</option><option>Video</option><option>Photo</option></select></label>
              <label className="form-field">Context<textarea name="description" maxLength={650} rows={2} /></label>
              <Button size="sm" variant="outline" type="submit"><Plus data-icon="inline-start" />Add content link</Button>
            </form>
            {portfolio.references?.map(item => <div className="c14-control-line" key={item.id}><span>{item.title}</span>
              <button className="small-button" onClick={() => update({ references: portfolio.references?.filter(row => row.id !== item.id), disclosure: {
                ...settings, selectedContentIds: toggle(settings.selectedContentIds, item.id, false),
              } })}>Remove link</button></div>)}
          </details>
          <details className="c14-editor-section"><summary>Completed collaborations</summary>
            <p className="field-hint">Choose anonymized summaries. Brand names and private agreement details stay private.</p>
            {!ownedCompleted.length && <p className="field-hint">No completed collaborations are available.</p>}
            {ownedCompleted.map(item => <label className="portfolio-stat-toggle" key={item.id}><input type="checkbox"
              checked={settings.selectedCollaborationIds.includes(item.id)} onChange={event => changeSettings({
                selectedCollaborationIds: toggle(settings.selectedCollaborationIds, item.id, event.target.checked),
              })} /><span>{item.title}{item.workflow?.sourceKind === 'external' ? ' · Creator reported' : ''}</span></label>)}
          </details>
        </>}

        <details className="c14-editor-section" open={kitMode || undefined}>
          <summary>{kitMode ? 'Kit sections and order' : 'Portfolio sections and order'}</summary>
          {!kitMode && <p className="field-hint">Publish to add new sections. Removing a section takes effect immediately.</p>}
          {orderedSections.map(section => {
            const index = order.indexOf(section)
            const label = sectionLabels[section as PortfolioSection]
            return <div key={section} className="c14-control-line">
              <label><input type="checkbox" checked={index >= 0} onChange={event => {
                if (kitMode) changeKit({ kitSections: toggle(order, section, event.target.checked) })
                else changeSettings({ selectedSections: toggle(order, section, event.target.checked) })
              }} /> {label}</label>
              {index >= 0 && <span><button className="small-button" aria-label={'Move ' + label + ' up'} disabled={index === 0} onClick={() => moveSection(section, index, -1)}><ArrowUp size={14} /></button>
                <button className="small-button" aria-label={'Move ' + label + ' down'} disabled={index === order.length - 1} onClick={() => moveSection(section, index, 1)}><ArrowDown size={14} /></button></span>}
            </div>
          })}
        </details>

        <details className="c14-editor-section" ref={sharing} open={kitMode || undefined}><summary><ShieldCheck size={15} /> {kitMode ? 'Kit analytics' : 'Analytics sharing'}</summary>
          <p className="field-hint">{kitMode ? 'Choose a subset of the metrics allowed on your portfolio.' : 'Analytics are private until selected. Turning a metric off removes it from the portfolio and kit immediately.'}</p>
          {!availableMetrics.size && <p className="field-hint">No dated measurements are available for your connected account. Your choices can be saved for when eligible measurements become available.</p>}
          {[...new Set(metricIds.map(id => metricRegistry[id].group))].map(group => <fieldset className="c14-metric-group" key={group}>
            <legend>{group}</legend>
            {metricIds.filter(id => metricRegistry[id].group === group).map(id => {
              const selected = kitMode ? settings.kitMetrics : settings.selectedMetrics
              const displayed = preview?.metrics.find(metric => metric.id === id)
              const privateValue = availableMetrics.get(id)
              return <label className="portfolio-stat-toggle" key={id}><input type="checkbox" checked={selected.includes(id)}
                disabled={kitMode && !settings.selectedMetrics.includes(id) && !selected.includes(id)}
                onChange={event => {
                  if (kitMode) changeKit({ kitMetrics: toggle(selected, id, event.target.checked) })
                  else changeSettings({ selectedMetrics: toggle(selected, id, event.target.checked) })
                }} /><span><strong>{metricRegistry[id].label}</strong><small>{privateValue && !privateValue.distribution && !privateValue.referenceId && !privateValue.format && `${formatPortfolioMetric(privateValue.value, privateValue.unit)} · `}{displayed?.context ?? privateValue?.context ?? 'No eligible dated data'}</small></span></label>
            })}
          </fieldset>)}
          {!kitMode&&<fieldset className="c14-metric-group"><legend>Brand evaluation details</legend>
            <p className="field-hint">Publish to enable a new choice. Turning a choice off takes effect immediately.</p>
            {(['growthTrend','postEngagement'] as const).map(key=><label key={key} className="portfolio-stat-toggle"><input type="checkbox"
              checked={settings.evaluationGrants?.includes(key)??false} onChange={e=>changeSettings({evaluationGrants:e.target.checked
                ? [...(settings.evaluationGrants??[]),key] : settings.evaluationGrants?.filter(k=>k!==key)})}/>
              <span>{key==='growthTrend'?'Share the historical trend and sample size for shared net follower change':'Share seven-day reach and interaction counts and rates for selected posts with shared views'}</span></label>)}
          </fieldset>}
        </details>
      </aside>}
      <section className="portfolio-preview-column">
        <div className="portfolio-preview-label"><span><Eye size={14} />{kitMode ? 'Current media kit' : 'Brand preview of your draft'}</span>
          {published && <a className="small-button" href={kitMode ? kitUrl : portfolioUrl} target="_blank" rel="noreferrer">{kitMode ? <><Printer size={14} /> Open printable kit</> : 'Open published portfolio'}</a>}</div>
        {preview ? <SafePortfolio value={preview} kit={kit} /> : <EmptyState title={kitMode ? 'Publish your portfolio to build a kit' : 'Finish the required portfolio details'} body={kitMode ? 'Your media kit uses your current published portfolio.' : 'Add a display name and professional headline and review any invalid links or content selections.'} />}
      </section>
    </div>
    {!kitMode && !previewMode && <PortfolioInbox name={portfolio.name} onToast={onToast} />}
  </>
}

/** Keep the intermediate delimiter while typing and commit only on blur. */
function ListField({ label, values, onChange }: { label: string; values: readonly string[]; onChange: (values: string[]) => void }) {
  return <label className="form-field">{label}<textarea key={values.join('\n')} defaultValue={values.join('\n')} rows={2}
    onBlur={event => onChange([...new Set(event.target.value.split('\n').map(item => item.trim()).filter(Boolean))])} /><small>One item per line</small></label>
}

type Enquiry = { id: string; ownerId?: string; creatorHandle?: string; creator?: string; name: string; email: string; message: string; status: string }
function PortfolioInbox({ name, onToast }: { name: string; onToast: (text: string) => void }) {
  const [entries, setEntries] = useState<Enquiry[]>([])
  const read = (): Enquiry[] => {
    const data: unknown = JSON.parse(localStorage.getItem(PORTFOLIO_ENQUIRIES_KEY) ?? '[]')
    return Array.isArray(data) ? data.filter(item => item && typeof item.id === 'string') : []
  }
  const belongs = (item: Enquiry) => item.ownerId === portfolioOwner.id || (!item.ownerId && (item.creatorHandle === portfolioOwner.handle || item.creator === name))
  useEffect(() => {
    const refresh = () => {
      try { setEntries(read().filter(belongs)) } catch { setEntries([]) }
    }
    refresh()
    window.addEventListener('storage', refresh)
    window.addEventListener('ccb:portfolio-enquiry', refresh)
    return () => { window.removeEventListener('storage', refresh); window.removeEventListener('ccb:portfolio-enquiry', refresh) }
  }, [name])
  const review = (id: string) => {
    try {
      const entries = read().map(item => belongs(item) && item.id === id ? { ...item, status: 'Reviewed' } : item)
      localStorage.setItem(PORTFOLIO_ENQUIRIES_KEY, JSON.stringify(entries))
      setEntries(entries.filter(belongs))
    } catch { onToast('The enquiry could not be updated.') }
  }
  return <section className="panel portfolio-inbox"><div className="panel-head"><div><h2 className="panel-title">Collaboration enquiries</h2>
    <p className="panel-description">Enquiries saved from this browser appear here.</p></div></div>
    {!entries.length ? <EmptyState title="No enquiries yet" body="When contact is shared, the published profile includes a local enquiry form." /> : entries.map(item =>
      <article className="portfolio-enquiry-row" key={item.id}><strong>{item.name}</strong><p>{item.message}</p>
        {item.status === 'New' ? <button className="small-button" onClick={() => review(item.id)}>Mark reviewed</button> : <span>Reviewed</span>}</article>)}</section>
}

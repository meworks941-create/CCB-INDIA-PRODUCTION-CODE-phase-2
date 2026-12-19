'use client'
import {useWorkspaceDialog} from './use-workspace-dialog'
import {commercialWorkspaceLabel} from '@/lib/campaigns/identity'

import { useMemo, useState, useRef } from 'react'
import { CircleHelp, ShieldCheck, X } from 'lucide-react'
import type { Campaign, CampaignDeliverableFormat, CampaignDeliverableRequirement, CampaignMoney } from '@/lib/ccb-data'
import type { OpportunityCriteria } from '@/lib/opportunity-contracts'
import { demoBrandId } from '@/lib/campaigns/identity'
import { demoCampaignCurrencies, parseMoneyMinorUnits, totalBudgetMoney } from '@/lib/campaigns/money'
import { normalizeCampaignCriteria } from '@/lib/campaigns/requirements'
import { localCampaignDate, isCampaignDateOnly } from '@/lib/campaigns/time'
import { campaignCategories, campaignObjectives, campaignFormatLabels, validateCampaign, validateCampaignFields, type CampaignValidationIssue } from '@/lib/campaigns/validation'

const campaignSteps = ['Basics', 'Audience', 'Creators', 'Deliverables', 'Budget & dates', 'Review']
const formatOptions: CampaignDeliverableFormat[] = ['reel', 'feed-post', 'story', 'carousel', 'custom']
const languageOptions = ['English', 'Hindi', 'Telugu', 'Tamil', 'Kannada', 'Malayalam', 'Bengali', 'Marathi', 'Urdu']
const ageOptions = ['13–17', '18–24', '25–34', '35–44', '45+']
const timezones = ['Asia/Kolkata', 'Asia/Dubai', 'Europe/London', 'Europe/Berlin', 'America/New_York', 'America/Los_Angeles', 'UTC']

function splitTerms(value: string): string[] {
  return [...new Map(value.split(',').map((part) => part.normalize('NFC').trim().replace(/\s+/g, ' ')).filter(Boolean)
    .map((part) => [part.toLocaleLowerCase('en-IN'), part])).values()]
}
function list(value?: readonly string[]): string { return value?.join(', ') ?? '' }
function selectedAttribute(criteria: OpportunityCriteria | undefined, key: 'categories'|'skills'|'formats'|'languages', mode: 'required'|'preferred'): string {
  return list(criteria?.[key]?.[mode])
}
function moneyInput(value: CampaignMoney | undefined): string { return value ? (value.minorUnits / 100).toFixed(value.minorUnits % 100 ? 2 : 0) : '' }
function defaultId(): string { return `campaign:${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`}` }
function errorFor(issues: readonly CampaignValidationIssue[], field: string): string | undefined { return issues.find((item) => item.field === field)?.message }

export type CampaignComposerProps = {
  brandName: string
  existing?: Campaign | null
  onClose: () => void
  onSubmit: (campaign: Campaign, mode: 'draft'|'publish') => boolean | Promise<boolean>
  authenticatedSide?: 'brand'|'agent'
}

export function CampaignComposer({ brandName, existing = null, onClose, onSubmit, authenticatedSide }: CampaignComposerProps) {
  const [saving, setSaving] = useState(false)
  const dirty=useRef(false)
  const dialog=useWorkspaceDialog(!!authenticatedSide,onClose,saving,dirty)
  const closeEditor=()=>authenticatedSide?dialog.dismiss():onClose()
  const initialCriteria = existing?.opportunityCriteria
  const [step, setStep] = useState(0)
  const [campaignId] = useState(() => existing?.id ?? (authenticatedSide ? crypto.randomUUID() : defaultId()))
  const [title, setTitle] = useState(existing?.title ?? '')
  const [description, setDescription] = useState(existing?.description ?? '')
  const [objective, setObjective] = useState(existing?.objective ?? '')
  const [category, setCategory] = useState(existing?.category ?? '')
  const [city, setCity] = useState(existing?.city ?? '')
  const [targetCountry, setTargetCountry] = useState(existing?.targetCountry ?? '')
  const [targetCity, setTargetCity] = useState(initialCriteria?.audience?.city?.targets.join(', ') ?? '')
  const [ageGroups, setAgeGroups] = useState<string[]>(existing?.targetAgeGroups ?? [...(initialCriteria?.audience?.age?.targets ?? [])])
  const [audienceMode, setAudienceMode] = useState<'required'|'preferred'>(initialCriteria?.audience?.country?.mode ?? initialCriteria?.audience?.age?.mode ?? 'preferred')
  const [audienceShare, setAudienceShare] = useState(() => {
    const value = initialCriteria?.audience?.country ?? initialCriteria?.audience?.age
    return value?.minimumShare === undefined ? '' : String(value.minimumShare * 100)
  })
  const [categoryMode, setCategoryMode] = useState<'required'|'preferred'>(initialCriteria?.categories?.required?.length ? 'required' : 'preferred')
  const [skillsRequired, setSkillsRequired] = useState(selectedAttribute(initialCriteria, 'skills', 'required'))
  const [skillsPreferred, setSkillsPreferred] = useState(selectedAttribute(initialCriteria, 'skills', 'preferred'))
  const [preferredLanguages, setPreferredLanguages] = useState(selectedAttribute(initialCriteria, 'languages', 'preferred'))
  const [creatorLocationsRequired, setCreatorLocationsRequired] = useState(list(initialCriteria?.location?.required?.cities))
  const [creatorLocationsPreferred, setCreatorLocationsPreferred] = useState(list(initialCriteria?.location?.preferred?.cities))
  const [creatorLanguage, setCreatorLanguage] = useState(existing?.requiredLanguages?.[0] ?? initialCriteria?.languages?.required?.[0] ?? '')
  const [creatorFormatMode, setCreatorFormatMode] = useState<'required'|'preferred'>(initialCriteria?.formats?.required?.length ? 'required' : 'required')
  const [followerMinimum, setFollowerMinimum] = useState(initialCriteria?.performance?.followers?.minimum ? String(initialCriteria.performance.followers.minimum) : '')
  const [followerMaximum, setFollowerMaximum] = useState(initialCriteria?.performance?.followers?.maximum ? String(initialCriteria.performance.followers.maximum) : '')
  const [followerMode, setFollowerMode] = useState<'required'|'preferred'>(initialCriteria?.performance?.followers?.mode ?? 'required')
  const [engagementMinimum, setEngagementMinimum] = useState(initialCriteria?.performance?.engagementPerReach ? String(initialCriteria.performance.engagementPerReach.minimum) : '')
  const [engagementWindow, setEngagementWindow] = useState<7|14|30|60>(initialCriteria?.performance?.engagementPerReach?.windowDays ?? 30)
  const [engagementMode, setEngagementMode] = useState<'required'|'preferred'>(initialCriteria?.performance?.engagementPerReach?.mode ?? 'preferred')
  const existingFormats = existing?.deliverableRequirements?.map((item) => item.format)
    ?? (existing?.requiredFormats ?? []).flatMap((format) => formatOptions.filter((key) => campaignFormatLabels[key].toLocaleLowerCase() === format.toLocaleLowerCase() || key.toLocaleLowerCase() === format.toLocaleLowerCase()))
  const [formats, setFormats] = useState<CampaignDeliverableFormat[]>(existingFormats)
  const [quantities, setQuantities] = useState<Record<string,string>>(() => Object.fromEntries(existing?.deliverableRequirements?.map((item) => [item.format, String(item.quantityPerCreator)])
    ?? formats.map((format) => [format, String(existing?.deliverableCount ?? '')])))
  const [deliveryDueDates, setDeliveryDueDates] = useState<Record<string,string>>(() => Object.fromEntries(existing?.deliverableRequirements?.flatMap((item) => item.dueDate ? [[item.format, item.dueDate]] : []) ?? []))
  const [guidelines, setGuidelines] = useState(existing?.contentGuidelines ?? '')
  const [creatorSlots, setCreatorSlots] = useState(existing && existing.creators > 0 ? String(existing.creators) : '')
  const [currency, setCurrency] = useState(() => totalBudgetMoney(existing ?? { budget: 0 })?.currency ?? 'INR')
  const [budget, setBudget] = useState(() => { const value = totalBudgetMoney(existing ?? { budget: 0 }); return value ? (value.minorUnits / 100).toFixed(value.minorUnits % 100 ? 2 : 0) : '' })
  const [maximumPerCreator, setMaximumPerCreator] = useState(moneyInput(existing?.maximumPerCreator))
  const [perDeliverableRate, setPerDeliverableRate] = useState(moneyInput(existing?.perDeliverableRate))
  const [deadline, setDeadline] = useState(existing?.deadline ?? '')
  const [startDate, setStartDate] = useState(existing?.startDate ?? '')
  const [endDate, setEndDate] = useState(existing?.endDate ?? '')
  const [timezone, setTimezone] = useState(existing?.timezone ?? 'Asia/Kolkata')
  const [issues, setIssues] = useState<CampaignValidationIssue[]>([])
  const now = new Date().toISOString()
  const today = localCampaignDate(now, timezone) ?? localCampaignDate(now, 'Asia/Kolkata') ?? ''

  const deliverableRequirements = useMemo<CampaignDeliverableRequirement[]>(() => formats.map((format) => ({
    id: `deliverable:${format}`,
    format,
    quantityPerCreator: Number(quantities[format] ?? 0),
    ...(deliveryDueDates[format] ? { dueDate: deliveryDueDates[format] } : {}),
  })), [formats, quantities, deliveryDueDates])

  function makeCriteria(): OpportunityCriteria {
    const result: OpportunityCriteria = {}
    const categoryTerms = category ? [category] : []
    if (categoryTerms.length) result.categories = categoryMode === 'required' ? { required: categoryTerms } : { preferred: categoryTerms }
    const requiredSkills = splitTerms(skillsRequired), preferredSkills = splitTerms(skillsPreferred)
    if (requiredSkills.length || preferredSkills.length) result.skills = { ...(requiredSkills.length ? { required: requiredSkills } : {}), ...(preferredSkills.length ? { preferred: preferredSkills } : {}) }
    const requiredLangs = creatorLanguage ? [creatorLanguage] : [], preferredLangs = splitTerms(preferredLanguages)
    if (requiredLangs.length || preferredLangs.length) result.languages = { ...(requiredLangs.length ? { required: requiredLangs } : {}), ...(preferredLangs.length ? { preferred: preferredLangs } : {}) }
    if (formats.length) result.formats = creatorFormatMode === 'required' ? { required: formats.map((format) => campaignFormatLabels[format]) } : { preferred: formats.map((format) => campaignFormatLabels[format]) }
    const requiredLocations = splitTerms(creatorLocationsRequired), preferredLocations = splitTerms(creatorLocationsPreferred)
    if (requiredLocations.length || preferredLocations.length) result.location = {
      ...(requiredLocations.length ? { required: { cities: requiredLocations } } : {}),
      ...(preferredLocations.length ? { preferred: { cities: preferredLocations } } : {}),
    }
    const share = audienceShare.trim() ? Number(audienceShare) / 100 : undefined
    const audience: NonNullable<OpportunityCriteria['audience']> = {}
    if (targetCountry.trim()) audience.country = audienceMode === 'required'
      ? { mode: 'required', targets: splitTerms(targetCountry), minimumShare: share ?? 0 }
      : { mode: 'preferred', targets: splitTerms(targetCountry), ...(share === undefined ? {} : { minimumShare: share }) }
    if (targetCity.trim()) audience.city = audienceMode === 'required'
      ? { mode: 'required', targets: splitTerms(targetCity), minimumShare: share ?? 0 }
      : { mode: 'preferred', targets: splitTerms(targetCity), ...(share === undefined ? {} : { minimumShare: share }) }
    if (ageGroups.length) audience.age = audienceMode === 'required'
      ? { mode: 'required', targets: ageGroups, minimumShare: share ?? 0 }
      : { mode: 'preferred', targets: ageGroups, ...(share === undefined ? {} : { minimumShare: share }) }
    if (Object.keys(audience).length) result.audience = audience
    const minimum = followerMinimum.trim() ? Number(followerMinimum) : undefined
    const maximum = followerMaximum.trim() ? Number(followerMaximum) : undefined
    if (minimum !== undefined) result.performance = { ...(result.performance ?? {}), followers: { minimum, ...(maximum === undefined ? {} : { maximum }), mode: followerMode } }
    else if (maximum !== undefined) result.performance = { ...(result.performance ?? {}), followers: { minimum: 1, maximum, mode: followerMode } }
    if (engagementMinimum.trim()) result.performance = { ...(result.performance ?? {}), engagementPerReach: {
      minimum: Number(engagementMinimum), mode: engagementMode, windowDays: engagementWindow, scope: 'organic',
    } }
    if (maximumPerCreator.trim()) {
      const minorUnits = parseMoneyMinorUnits(maximumPerCreator)
      if (minorUnits !== null) result.compensation = { currency, basis: 'per-creator', maximum: minorUnits / 100, mode: 'required' }
    } else if (perDeliverableRate.trim()) {
      const minorUnits = parseMoneyMinorUnits(perDeliverableRate)
      if (minorUnits !== null) result.compensation = { currency, basis: 'per-deliverable', minimum: minorUnits / 100, maximum: minorUnits / 100, mode: 'preferred' }
    }
    return normalizeCampaignCriteria(result) ?? result
  }

  function buildCampaign(): Campaign {
    const totalMinorUnits = parseMoneyMinorUnits(budget)
    const maxCreatorMinor = maximumPerCreator.trim() ? parseMoneyMinorUnits(maximumPerCreator) : null
    const perDeliveryMinor = perDeliverableRate.trim() ? parseMoneyMinorUnits(perDeliverableRate) : null
    const criteria = makeCriteria()
    const normalized = Object.keys(criteria).length ? criteria : undefined
    return {
      id: campaignId,
      title: title.trim(),
      brand: brandName,
      ownerBrandId: demoBrandId(brandName) ?? undefined,
      category: category.trim(),
      city: city.trim(),
      budget: totalMinorUnits === null ? 0 : totalMinorUnits / 100,
      totalBudget: { currency, minorUnits: totalMinorUnits ?? 0 },
      ...(maxCreatorMinor === null ? {} : { maximumPerCreator: { currency, minorUnits: maxCreatorMinor } }),
      ...(perDeliveryMinor === null ? {} : { perDeliverableRate: { currency, minorUnits: perDeliveryMinor } }),
      creators: creatorSlots.trim() ? Number(creatorSlots) : 0,
      status: existing?.status ?? 'Draft',
      deadline: deadline.trim(),
      description: description.trim(),
      ...(objective ? { objective } : {}),
      ...(targetCountry.trim() ? { targetCountry: splitTerms(targetCountry).join(', ') } : {}),
      ...(ageGroups.length ? { targetAgeGroups: [...ageGroups] } : {}),
      ...(creatorLanguage ? { requiredLanguages: [creatorLanguage] } : {}),
      ...(formats.length ? { requiredFormats: formats.map((format) => campaignFormatLabels[format]) } : {}),
      ...(formats.length && deliverableRequirements.length ? { deliverableCount: Math.max(...deliverableRequirements.map((item) => item.quantityPerCreator)) } : {}),
      ...(guidelines.trim() ? { contentGuidelines: guidelines.trim() } : {}),
      ...(startDate ? { startDate } : {}), ...(endDate ? { endDate } : {}),
      timezone,
      ...(deliverableRequirements.length ? { deliverableRequirements } : { deliverableRequirements: [] }),
      ...(normalized ? { opportunityCriteria: normalized } : {}),
      ...(existing?.createdAt ? { createdAt: existing.createdAt } : {}),
      ...(existing?.updatedAt ? { updatedAt: existing.updatedAt } : {}),
      ...(existing?.revision ? { revision: existing.revision } : {}),
      ...(existing?.requirementsRevision ? { requirementsRevision: existing.requirementsRevision } : {}),
    }
  }

  async function submit(mode: 'draft'|'publish') {
    if (saving) return
    const campaign = buildCampaign()
    const extra: CampaignValidationIssue[] = []
    if (budget.trim() && parseMoneyMinorUnits(budget) === null) extra.push({ field: 'budget', kind: 'field', code: 'invalid-amount', message: 'Enter an amount with at most two decimal places.' })
    if (maximumPerCreator.trim() && parseMoneyMinorUnits(maximumPerCreator) === null) extra.push({ field: 'maximumPerCreator', kind: 'field', code: 'invalid-amount', message: 'Enter a per-creator maximum with at most two decimal places.' })
    if (perDeliverableRate.trim() && parseMoneyMinorUnits(perDeliverableRate) === null) extra.push({ field: 'perDeliverableRate', kind: 'field', code: 'invalid-amount', message: 'Enter a per-deliverable rate with at most two decimal places.' })
    if (creatorSlots.trim() && !/^(?:[1-9]\d{0,2})$/.test(creatorSlots)) extra.push({ field: 'creators', kind: 'field', code: 'invalid-slots', message: 'Use a whole number from 1 to 500.' })
    if (followerMinimum.trim() && !/^\d+$/.test(followerMinimum) || followerMaximum.trim() && !/^\d+$/.test(followerMaximum)) extra.push({ field: 'opportunityCriteria.performance.followers', kind: 'field', code: 'invalid-followers', message: 'Follower bounds must be whole-number counts.' })
    if (audienceShare.trim() && (!Number.isFinite(Number(audienceShare)) || Number(audienceShare) <= 0 || Number(audienceShare) > 100)) extra.push({ field: 'opportunityCriteria.audience', kind: 'field', code: 'invalid-share', message: 'Enter an audience share greater than 0% and at most 100%.' })
    if (formats.some((format) => !Number.isSafeInteger(Number(quantities[format])) || Number(quantities[format]) < 1 || Number(quantities[format]) > 100)) extra.push({ field: 'deliverableRequirements', kind: 'field', code: 'invalid-quantity', message: 'Each format needs a positive whole-number quantity per creator.' })
    const effectiveMode = mode === 'publish' || existing?.status === 'Open' ? 'publish' : 'draft'
    const validation = (authenticatedSide ? validateCampaignFields : validateCampaign)(campaign, { mode: effectiveMode, today })
    const all = [...extra, ...validation]
    const distinct = [...new Map(all.map((item) => [`${item.field}:${item.code}`, item])).values()]
    setIssues(distinct)
    if (distinct.length) { setStep(campaignSteps.length - 1); return }
    setSaving(true)
    try {
      if (await onSubmit(campaign, mode)) onClose()
    } finally { setSaving(false) }
  }

  const planned = deliverableRequirements.reduce((sum, row) => sum + row.quantityPerCreator * (Number(creatorSlots) || 0), 0)
  const issueFor = (field: string) => errorFor(issues, field)
  const toggleFormat = (format: CampaignDeliverableFormat) => {
    setFormats((current) => current.includes(format) ? current.filter((item) => item !== format) : [...current, format])
    setQuantities((current) => ({ ...current, [format]: current[format] || '1' }))
  }

  return <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) closeEditor() }}>
    <section ref={dialog.panel} onChangeCapture={()=>{dirty.current=true}} className="dialog-card campaign-wizard" role="dialog" aria-modal="true" aria-labelledby="campaign-dialog-title" aria-describedby="campaign-dialog-description">
      <div className="drawer-head"><div><h2 id="campaign-dialog-title">{existing ? existing.status === 'Draft' ? 'Edit campaign draft' : 'Edit published campaign' : 'Create campaign'}</h2><p id="campaign-dialog-description" className="panel-description">Describe the work, budget and timeline. Review the brief before publishing.</p></div><button type="button" className="drawer-close" disabled={saving} onClick={closeEditor} aria-label="Close campaign editor"><X size={16} /></button></div>
      <ol className="campaign-wizard-progress" aria-label={`Step ${step + 1} of ${campaignSteps.length}: ${campaignSteps[step]}`}>
        {campaignSteps.map((label, index) => <li key={label} aria-current={index===step?"step":undefined} className={index === step ? 'current' : index < step ? 'complete' : ''}><span>{index + 1}</span><strong>{label}</strong></li>)}
      </ol>
      <div className="campaign-wizard-content" key={step}>
        {step === 0 && <div className="form-stack">
          <div className="form-field"><label htmlFor="campaign-title">Campaign name</label><input id="campaign-title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Build your first portfolio" maxLength={90} required autoFocus={!authenticatedSide} aria-invalid={Boolean(issueFor('title'))} />{issueFor('title')&&<span className="field-error">{issueFor('title')}</span>}</div>
          <div className="form-row"><div className="form-field"><label htmlFor="campaign-brand">{authenticatedSide === 'agent' ? 'Agency workspace' : authenticatedSide === 'brand' ? 'Brand workspace' : commercialWorkspaceLabel(brandName)}</label><input id="campaign-brand" value={brandName} readOnly /></div><div className="form-field"><label htmlFor="campaign-category">Campaign category</label><select id="campaign-category" value={category} onChange={(event) => setCategory(event.target.value)}><option value="">Choose a category</option>{campaignCategories.map((item) => <option key={item}>{item}</option>)}</select></div></div>
          <div className="form-field"><label htmlFor="campaign-objective">Campaign objective</label><select id="campaign-objective" value={objective} onChange={(event) => setObjective(event.target.value)}><option value="">Choose an objective</option>{campaignObjectives.map((item) => <option key={item}>{item}</option>)}</select>{objective === 'Lead generation' && <span className="field-hint">This is planning context. Conversion tracking is not connected in this demo.</span>}</div>
          <div className="form-row"><div className="form-field"><label htmlFor="campaign-city">Target city (optional)</label><input id="campaign-city" value={city} onChange={(event) => setCity(event.target.value)} maxLength={120} placeholder="e.g. Hyderabad" /></div><div className="form-field"><label htmlFor="campaign-description">Creator-facing description</label><textarea id="campaign-description" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="What should creators help your brand achieve?" rows={3} maxLength={600} /></div></div>
        </div>}
        {step === 1 && <div className="form-stack">
          <div className="form-row"><div className="form-field"><label htmlFor="campaign-country">Target audience country</label><input id="campaign-country" value={targetCountry} onChange={(event) => setTargetCountry(event.target.value)} placeholder="e.g. India" /></div><div className="form-field"><label htmlFor="campaign-audience-city">Target audience city (optional)</label><input id="campaign-audience-city" value={targetCity} onChange={(event) => setTargetCity(event.target.value)} placeholder="e.g. Hyderabad" /></div></div>
          <fieldset className="campaign-choice-group"><legend>Target audience age groups <span>(optional)</span></legend><div className="campaign-choice-options">{ageOptions.map((item) => <label key={item}><input type="checkbox" checked={ageGroups.includes(item)} onChange={() => setAgeGroups((current) => current.includes(item) ? current.filter((value) => value !== item) : [...current, item])} />{item}</label>)}</div></fieldset>
          <div className="form-row"><label className="form-field" htmlFor="campaign-audience-mode"><span>Audience priority</span><select id="campaign-audience-mode" value={audienceMode} onChange={(event) => setAudienceMode(event.target.value as 'required'|'preferred')}><option value="preferred">Preferred</option><option value="required">Mandatory</option></select></label><label className="form-field" htmlFor="campaign-audience-share"><span>Minimum audience share (%)</span><input id="campaign-audience-share" inputMode="decimal" value={audienceShare} onChange={(event) => setAudienceShare(event.target.value)} placeholder="Optional" /></label></div>
          <div className="insight-callout"><CircleHelp size={15} /><span>Audience population targets are distinct from creator location. Missing demographic evidence remains unconfirmed; it is not inferred from a name.</span></div>
        </div>}
        {step === 2 && <div className="form-stack">
          <div className="form-row"><label className="form-field" htmlFor="campaign-category-priority"><span>Creator category priority</span><select id="campaign-category-priority" value={categoryMode} onChange={(event) => setCategoryMode(event.target.value as 'required'|'preferred')}><option value="required">Mandatory</option><option value="preferred">Preferred</option></select></label><label className="form-field" htmlFor="campaign-language"><span>Mandatory creator language</span><select id="campaign-language" value={creatorLanguage} onChange={(event) => setCreatorLanguage(event.target.value)}><option value="">Any language</option>{languageOptions.map((item) => <option key={item}>{item}</option>)}</select></label></div>
          <div className="form-field"><label htmlFor="campaign-required-skills">Mandatory creator skills</label><input id="campaign-required-skills" value={skillsRequired} onChange={(event) => setSkillsRequired(event.target.value)} placeholder="Separate skills with commas" /></div>
          <div className="form-field"><label htmlFor="campaign-preferred-skills">Preferred creator skills</label><input id="campaign-preferred-skills" value={skillsPreferred} onChange={(event) => setSkillsPreferred(event.target.value)} placeholder="Separate skills with commas" /></div>
          <div className="form-field"><label htmlFor="campaign-preferred-language">Preferred creator languages</label><input id="campaign-preferred-language" value={preferredLanguages} onChange={(event) => setPreferredLanguages(event.target.value)} placeholder="Separate languages with commas" /></div>
          <div className="form-row"><div className="form-field"><label htmlFor="campaign-required-location">Mandatory creator locations</label><input id="campaign-required-location" value={creatorLocationsRequired} onChange={(event) => setCreatorLocationsRequired(event.target.value)} placeholder="Cities, comma-separated" /></div><div className="form-field"><label htmlFor="campaign-preferred-location">Preferred creator locations</label><input id="campaign-preferred-location" value={creatorLocationsPreferred} onChange={(event) => setCreatorLocationsPreferred(event.target.value)} placeholder="Cities, comma-separated" /></div></div>
          <fieldset className="campaign-choice-group"><legend>Follower range <span>(optional, fresh account evidence required)</span></legend><div className="form-row"><label className="form-field" htmlFor="campaign-followers-min"><span>Minimum followers</span><input id="campaign-followers-min" type="number" min="1" step="1" value={followerMinimum} onChange={(event) => setFollowerMinimum(event.target.value)} /></label><label className="form-field" htmlFor="campaign-followers-max"><span>Maximum followers</span><input id="campaign-followers-max" type="number" min="1" step="1" value={followerMaximum} onChange={(event) => setFollowerMaximum(event.target.value)} /></label></div><label className="form-field" htmlFor="campaign-followers-mode"><span>Follower range priority</span><select id="campaign-followers-mode" value={followerMode} onChange={(event) => setFollowerMode(event.target.value as 'required'|'preferred')}><option value="required">Mandatory</option><option value="preferred">Preferred</option></select></label></fieldset>
          <div className="form-row"><label className="form-field" htmlFor="campaign-engagement-min"><span>Interactions per reach minimum (optional)</span><input id="campaign-engagement-min" type="number" min="0.01" step="any" value={engagementMinimum} onChange={(event) => setEngagementMinimum(event.target.value)} /></label><label className="form-field" htmlFor="campaign-engagement-window"><span>Measurement window</span><select id="campaign-engagement-window" value={engagementWindow} onChange={(event) => setEngagementWindow(Number(event.target.value) as 7|14|30|60)}><option value={7}>7 days</option><option value={14}>14 days</option><option value={30}>30 days</option><option value={60}>60 days</option></select></label></div>
          {engagementMinimum && <label className="form-field" htmlFor="campaign-engagement-mode"><span>Engagement priority</span><select id="campaign-engagement-mode" value={engagementMode} onChange={(event) => setEngagementMode(event.target.value as 'required'|'preferred')}><option value="preferred">Preferred</option><option value="required">Mandatory</option></select></label>}
          <div className="insight-callout"><CircleHelp size={15} /><span>Mandatory and preferred criteria stay distinct. The matching workspace only uses measurement definitions it already supports.</span></div>
        </div>}
        {step === 3 && <div className="form-stack">
          <fieldset className="campaign-choice-group"><legend>Deliverable formats</legend><div className="campaign-choice-options">{formatOptions.map((item) => <label key={item}><input type="checkbox" checked={formats.includes(item)} onChange={() => toggleFormat(item)} />{campaignFormatLabels[item]}</label>)}</div></fieldset>
          {formats.map((format) => <div className="form-row campaign-deliverable-input" key={format}><label className="form-field" htmlFor={`campaign-quantity-${format}`}><span>{campaignFormatLabels[format]} quantity per creator</span><input id={`campaign-quantity-${format}`} type="number" min="1" max="100" step="1" value={quantities[format] ?? '1'} onChange={(event) => setQuantities((current) => ({ ...current, [format]: event.target.value }))} /></label><label className="form-field" htmlFor={`campaign-due-${format}`}><span>{campaignFormatLabels[format]} deadline (optional)</span><input id={`campaign-due-${format}`} type="date" value={deliveryDueDates[format] ?? ''} onChange={(event) => setDeliveryDueDates((current) => ({ ...current, [format]: event.target.value }))} /></label></div>)}
          <div className="form-row"><label className="form-field" htmlFor="campaign-slots"><span>Planned creator slots</span><input id="campaign-slots" type="number" min="1" max="500" step="1" value={creatorSlots} onChange={(event) => setCreatorSlots(event.target.value)} placeholder="Add a plan or leave blank for draft" /></label><label className="form-field" htmlFor="campaign-format-priority"><span>Format priority for matching</span><select id="campaign-format-priority" value={creatorFormatMode} onChange={(event) => setCreatorFormatMode(event.target.value as 'required'|'preferred')}><option value="required">Mandatory</option><option value="preferred">Preferred</option></select></label></div>
          <div className="form-field"><label htmlFor="campaign-guidelines">Creator instructions and review notes</label><textarea id="campaign-guidelines" value={guidelines} onChange={(event) => setGuidelines(event.target.value)} placeholder="Key messages, disclosure requirements, review expectations" rows={3} maxLength={2_000} /><span className="field-hint">These instructions appear in the published Creator opportunity. Assigned deliverables are created only by the later agreement workflow.</span></div>
          <div className="campaign-budget-preview"><span>Planned deliverables across {creatorSlots.trim() || 'an unspecified number of'} creator slots</span><strong>{formats.length && creatorSlots ? planned.toLocaleString('en-IN') : 'Not specified'}</strong><small>This is a plan, not an assigned or completed deliverable count.</small></div>
        </div>}
        {step === 4 && <div className="form-stack">
          <div className="form-row"><label className="form-field" htmlFor="campaign-currency"><span>Campaign currency</span><select id="campaign-currency" value={currency} onChange={(event) => setCurrency(event.target.value)}>{(authenticatedSide ? ['INR'] : demoCampaignCurrencies).map((item) => <option key={item}>{item}</option>)}</select></label><label className="form-field" htmlFor="campaign-budget"><span>Total campaign budget</span><input id="campaign-budget" inputMode="decimal" value={budget} onChange={(event) => setBudget(event.target.value)} placeholder="Amount in selected currency" /></label></div>
          <div className="form-row"><label className="form-field" htmlFor="campaign-creator-cap"><span>Maximum per creator (optional)</span><input id="campaign-creator-cap" inputMode="decimal" value={maximumPerCreator} onChange={(event) => setMaximumPerCreator(event.target.value)} placeholder="Same currency" /></label><label className="form-field" htmlFor="campaign-deliverable-rate"><span>Per-deliverable rate (optional)</span><input id="campaign-deliverable-rate" inputMode="decimal" value={perDeliverableRate} onChange={(event) => setPerDeliverableRate(event.target.value)} placeholder="Same currency" /></label></div>
          <div className="form-row"><label className="form-field" htmlFor="campaign-deadline"><span>Application deadline</span><input id="campaign-deadline" type="date" value={deadline} onChange={(event) => setDeadline(event.target.value)} /></label><label className="form-field" htmlFor="campaign-timezone"><span>Campaign time zone</span><select id="campaign-timezone" value={timezone} onChange={(event) => setTimezone(event.target.value)}>{timezones.map((item) => <option key={item}>{item}</option>)}</select></label></div>
          <div className="form-row"><label className="form-field" htmlFor="campaign-start"><span>Campaign start date</span><input id="campaign-start" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} /></label><label className="form-field" htmlFor="campaign-end"><span>Campaign end date</span><input id="campaign-end" type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} /></label></div>
          {(currency !== 'INR') && <div className="insight-callout"><CircleHelp size={15} /><span>The current Creator application flow accepts INR proposals only. This campaign can be saved as a draft, but it cannot be published in another currency until that workflow supports it.</span></div>}
          <div className="insight-callout"><CircleHelp size={15} /><span>Total budget, per-creator maximum and per-deliverable rate are separate. The total is a budget ceiling, not spending, and no currency conversion is performed.</span></div>
        </div>}
        {step === 5 && <div className="campaign-review-grid">
          <section><span className="toolkit-eyebrow">CAMPAIGN</span><h3>{title.trim() || 'Untitled campaign'}</h3><p>{description.trim() || 'Creator-facing description not specified.'}</p><div className="toolkit-chip-row"><span>{brandName}</span><span>{category || 'Category not specified'}</span><span>{objective || 'Objective not specified'}</span></div></section>
          <section><span className="toolkit-eyebrow">AUDIENCE & CREATOR FIT</span><strong>{[targetCountry, targetCity].filter(Boolean).join(' · ') || city || 'Target audience not specified'}</strong><p>{ageGroups.length ? ageGroups.join(', ') : 'Audience age not specified'} · {audienceMode}</p><p>{splitTerms(skillsRequired).length ? `Mandatory skills: ${splitTerms(skillsRequired).join(', ')}` : 'Mandatory skills not specified'}</p><p>{splitTerms(skillsPreferred).length ? `Preferred skills: ${splitTerms(skillsPreferred).join(', ')}` : 'Preferred skills not specified'}</p></section>
          <section><span className="toolkit-eyebrow">DELIVERABLE PLAN</span><strong>{formats.length ? formats.map((format) => `${campaignFormatLabels[format]} × ${quantities[format] || '—'} per creator`).join(' · ') : 'No formats specified'}</strong><p>{creatorSlots ? `${creatorSlots} planned creator slots · ${planned} planned deliverables` : 'Creator count and planned total not specified'}</p><p>{guidelines.trim() || 'Creator instructions not specified'}</p></section>
          <section><span className="toolkit-eyebrow">BUDGET & DATES</span><strong>{budget.trim() ? `${currency} ${budget}` : 'Total budget not specified'}</strong><p>{maximumPerCreator.trim() ? `Per-creator maximum: ${currency} ${maximumPerCreator}` : 'Per-creator maximum not specified'}</p><p>{perDeliverableRate.trim() ? `Per-deliverable rate: ${currency} ${perDeliverableRate}` : 'Per-deliverable rate not specified'}</p><p>{startDate || 'Start not specified'} – {endDate || 'End not specified'} · applications close {deadline || 'date not specified'} · {timezone}</p></section>
          {issues.length > 0 && <div className="campaign-validation-summary" role="alert"><strong>Review these items before you continue</strong><ul>{issues.map((item, index) => <li key={`${item.field}-${item.code}-${index}`}>{item.message}</li>)}</ul></div>}
          {issues.length === 0 && <div className="insight-callout"><ShieldCheck size={15} /><span>Publishing makes only this allowlisted campaign summary visible to Creators. Applications and later agreements remain separate records.</span></div>}
        </div>}
      </div>
      <div className="dialog-actions campaign-wizard-actions">
        <button type="button" className="small-button" disabled={saving} onClick={step === 0 ? closeEditor : () => setStep((current) => Math.max(0, current - 1))}>{step === 0 ? 'Cancel' : 'Back'}</button>
        {step < campaignSteps.length - 1 ? <button type="button" className="small-button primary" onClick={() => setStep((current) => Math.min(campaignSteps.length - 1, current + 1))}>Continue</button> : <>
          <button type="button" className="small-button" disabled={saving} onClick={() => submit('draft')}>{existing ? 'Save changes' : 'Save draft'}</button>
          {(existing?.status ?? 'Draft') === 'Draft' && <button type="button" className="small-button primary" disabled={saving} onClick={() => submit('publish')}>Review and publish</button>}
          {existing?.status === 'Open' && <span className="field-hint">This listing is already published; requirements with dependent applications are locked.</span>}
        </>}
      </div>
      <p className="field-hint dialog-footnote">{authenticatedSide?'Campaigns stay on CCB India. No payment or Instagram publishing occurs.':'Local demonstration only. No payment or Instagram publishing occurs.'}</p>
    </section>
  </div>
}

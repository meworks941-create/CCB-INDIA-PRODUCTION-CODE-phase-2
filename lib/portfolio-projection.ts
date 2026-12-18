import { evaluationGrants, type EvaluationGrant, type ReleasedDetail } from './creator-evaluation/disclosure.ts'
import { initialPortfolio, portfolioTemplates, type PortfolioProfile, type PortfolioSnapshot } from './portfolio-data.ts'
import type { CollaborationRecord } from './professional-data'
import { allowsDisclosure, discloseMetrics, isPortfolioMetric, safeMetricCombination, type MetricEvidence, type SafeMetric } from './portfolio-disclosure.ts'
import { manualReferences, professionalLink, selectContent, type ContentReference, type SafeContent } from './portfolio-references.ts'

export const portfolioSections = ['about', 'expertise', 'services', 'projects', 'collaborations', 'achievements', 'contact', 'analytics'] as const
export type PortfolioSection = typeof portfolioSections[number]
export const sectionLabels: Record<PortfolioSection, string> = {
  about: 'About', expertise: 'Expertise and languages', services: 'Formats and services', projects: 'Featured work',
  collaborations: 'Past collaborations', achievements: 'Achievements', contact: 'Contact and links', analytics: 'Analytics',
}
export type SafeCollaboration = { id: string; title: string; source: 'CCB India' | 'Creator-reported'; status: 'Completed' }
export type PortfolioProjection = {
  name: string; handle: string; headline: string; bio?: string; location?: string
  categories: string[]; skills: string[]; languages: string[]; services: string[]; projects: string[]
  collaborations: SafeCollaboration[]; email?: string; metrics: SafeMetric[]; sections: PortfolioSection[]
  evaluationDetail?: ReleasedDetail
  content?: SafeContent[]; links?: string[]; achievements?: string[]; template?: PortfolioProfile['template']
}
export type PortfolioPolicy = {
  evaluationGrants?: readonly EvaluationGrant[]
  ownerId: string; selectedMetrics: readonly string[]; selectedSections: readonly string[]
  selectedCollaborationIds: readonly string[]; selectedContentIds?: readonly string[]
}
export type PortfolioSettings = {
  evaluationGrants?: EvaluationGrant[]
  ownerId: string; selectedMetrics: string[]; selectedSections: string[]; selectedCollaborationIds: string[];
  selectedContentIds: string[]; kitSections: string[]; kitMetrics: string[]; kitTitle?: string; kitLayout?: 'editorial' | 'compact';
  kitCreatedAt?: string; kitUpdatedAt?: string;
}
type Sources = { evidence: readonly MetricEvidence[]; collaborations: readonly CollaborationRecord[]; content?: readonly ContentReference[]; asOf: string }

const cleanText = (value: unknown, max: number): string => typeof value === 'string' ? value.trim().slice(0, max) : ''
const cleanList = (value: unknown, max = 160): string[] => Array.isArray(value) ? [...new Set(value.slice(0, 40).map(item => cleanText(item, max)).filter(Boolean))] : []
const isSection = (value: string): value is PortfolioSection => Object.hasOwn(sectionLabels, value)
const uniqueSections = (value: readonly string[]): PortfolioSection[] => [...new Set(value.filter(isSection))]
const emailOkay = (value: string) => value.length <= 200 && /^[^\s@?#%]+@[^\s@?#%]+\.[^\s@?#%]+$/.test(value)
const object = (value: unknown): Record<string, unknown> | null => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null
const list = (value: unknown): string[] => Array.isArray(value) ? [...new Set(value.slice(0, 100).filter((item): item is string => typeof item === 'string' && item.length > 0 && item.length <= 200))] : []
const dateTime = (value: unknown) => typeof value === 'string' && value.length <= 30 && Number.isFinite(Date.parse(value)) ? value : undefined

export function restorePortfolioSettings(value: unknown, ownerId: string): PortfolioSettings {
  const raw = object(value)
  const data = raw?.ownerId === ownerId ? raw : null
  return {
    evaluationGrants:evaluationGrants(data?.evaluationGrants),
    ownerId, selectedMetrics: list(data?.selectedMetrics).filter(isPortfolioMetric), selectedSections: uniqueSections(list(data?.selectedSections)),
    selectedCollaborationIds: list(data?.selectedCollaborationIds), selectedContentIds: list(data?.selectedContentIds),
    kitSections: uniqueSections(list(data?.kitSections)), kitMetrics: list(data?.kitMetrics).filter(isPortfolioMetric),
    kitTitle: cleanText(data?.kitTitle, 120), kitLayout: data?.kitLayout === 'compact' ? 'compact' : 'editorial',
    kitCreatedAt: dateTime(data?.kitCreatedAt), kitUpdatedAt: dateTime(data?.kitUpdatedAt),
  }
}

export function initialPortfolioSettings(ownerId: string): PortfolioSettings {
  const initial = restorePortfolioSettings(null, ownerId)
  const sections: PortfolioSection[] = ['about', 'expertise', 'services', 'projects']
  return { ...initial, selectedSections: sections, kitSections: [...sections] }
}

/** A01. Applicable checks are explicit. A caller may evaluate a subset, including no checks. */
export function completeness(requirements: readonly { applicable: boolean; satisfied: boolean }[]) {
  let applicable = 0, satisfied = 0
  for (const check of requirements) {
    if (!check.applicable) continue
    applicable++
    if (check.satisfied) satisfied++
  }
  return { applicable, satisfied, completeness: applicable ? satisfied / applicable * 100 : null }
}

export function validatePortfolio(profile: PortfolioSnapshot, sections: readonly string[], options?: { handle?: string; contentIds: readonly string[]; eligibleContent: readonly ContentReference[]; ownerId: string }) {
  const invalid: string[] = []
  if (!Array.isArray(sections) || sections.some(section => !isSection(section)) || new Set(sections).size !== sections.length) invalid.push('section selection')
  if (!object(profile)) return { valid: false, missingRequired: ['name', 'handle', 'headline'], invalid: ['profile'], ...completeness([]), suggestions: [] }
  const checks = {
    name: !!cleanText(profile.name, 100),
    handle: typeof profile.handle === 'string' && /^@[A-Za-z0-9._]{1,30}$/.test(profile.handle),
    headline: !!cleanText(profile.headline, 100),
    biography: !!cleanText(profile.bio, 3000),
    location: !!cleanText(profile.location, 160),
    categories: cleanList(profile.categories).length > 0,
    languages: cleanList(profile.languages).length > 0,
    formats: cleanList(profile.services).length > 0,
  }
  const missingRequired = (['name', 'handle', 'headline'] as const).filter(key => !checks[key])
  for (const [key, limit] of [['name', 100], ['headline', 100], ['bio', 3000], ['location', 160], ['email', 200]] as const) {
    if (typeof profile[key] !== 'string' || profile[key].length > limit) invalid.push(key)
  }
  if (options?.handle && options.handle !== profile.handle) invalid.push('connected account')
  if (profile.email && !emailOkay(profile.email)) invalid.push('email')
  const fields = ['categories', 'languages', 'skills', 'services', 'projects', 'achievements'] as const
  for (const key of fields) {
    const value = profile[key]
    if (value === undefined && key === 'achievements') continue
    const limit = key === 'projects' || key === 'achievements' ? 650 : 160
    if (!Array.isArray(value) || value.length > 40 || value.some(item => typeof item !== 'string' || !item.trim() || item.length > limit)) invalid.push(key)
  }
  if (profile.links !== undefined && (!Array.isArray(profile.links) || profile.links.length > 10 || profile.links.some(link => !professionalLink(link)) || new Set(profile.links.map(professionalLink)).size !== profile.links.length)) invalid.push('professional links')
  if (profile.references !== undefined && manualReferences(profile.references).length !== profile.references.length) invalid.push('Instagram links')
  if (!portfolioTemplates.some(template => template.id === profile.template)) invalid.push('template')
  if (options && selectContent(options.eligibleContent, options.contentIds, options.ownerId).length !== options.contentIds.length) invalid.push('featured content')
  return { valid: !missingRequired.length && !invalid.length, missingRequired, invalid,
    ...completeness(Object.values(checks).map(satisfied => ({ applicable: true, satisfied }))),
    suggestions: Object.entries(checks).filter(([key, satisfied]) => !satisfied && !missingRequired.includes(key as 'name')).map(([key]) => key),
  }
}

export function selectCollaborations(records: readonly CollaborationRecord[], selected: readonly string[], ownerId: string): SafeCollaboration[] {
  if (!selected.length) return []
  const requested = new Set(selected)
  const index = new Map<string, 'CCB India' | 'Creator-reported'>()
  const conflicting = new Set<string>()
  for (const record of records) {
    if (!record || !requested.has(record.id) || record.workflow?.ownerCreatorId !== ownerId || record.workflow.lifecycle !== 'completed') continue
    if (record.workflow.scopeConfirmed === false || (record.workflow.sourceKind === 'internal' && record.workflow.provenance !== 'accepted-application')) continue
    if (index.has(record.id)) conflicting.add(record.id)
    index.set(record.id, record.workflow.sourceKind === 'external' ? 'Creator-reported' : 'CCB India')
  }
  return [...requested].flatMap(id => {
    const source = index.get(id)
    return source && !conflicting.has(id) ? [{ id, title: 'Completed collaboration', source, status: 'Completed' as const }] : []
  })
}

function toSnapshot(profile: PortfolioSnapshot, policy: PortfolioPolicy, revision: number): PortfolioSnapshot {
  return {
    ownerId: policy.ownerId, revision, evaluationGrants:evaluationGrants(policy.evaluationGrants),
    name: profile.name.trim(), handle: profile.handle, headline: profile.headline.trim(), bio: profile.bio.trim(), location: profile.location.trim(),
    email: profile.email.trim(), categories: cleanList(profile.categories), languages: cleanList(profile.languages), skills: cleanList(profile.skills),
    services: cleanList(profile.services), projects: cleanList(profile.projects, 650), achievements: cleanList(profile.achievements, 650),
    links: (profile.links ?? []).flatMap(link => { const safe = professionalLink(link); return safe ? [safe] : [] }), references: manualReferences(profile.references),
    template: profile.template, sections: uniqueSections(policy.selectedSections), contentIds: list(policy.selectedContentIds), collaborationIds: list(policy.selectedCollaborationIds),
  }
}

function withManualContent(content: readonly ContentReference[], references: unknown, ownerId: string): ContentReference[] {
  return [...content, ...manualReferences(references).map(row => ({
    ...row, ownerId, status: 'published' as const, source: 'Creator-provided link' as const,
  }))]
}

/** A07. Validate and publish atomically. Identical publishes retain the current revision. */
export function publishPortfolio(profile: PortfolioProfile, policy: PortfolioSettings, owner: { id: string; handle: string }, content: readonly ContentReference[]) {
  const validation = validatePortfolio(profile, policy.selectedSections, {
    handle: owner.handle, ownerId: owner.id, contentIds: policy.selectedContentIds,
    eligibleContent: withManualContent(content, profile.references, owner.id),
  })
  if (!owner.id || policy.ownerId !== owner.id || !validation.valid) return { ok: false as const, validation }
  const prior = profile.publishedSnapshot
  const revision = prior?.revision ?? profile.publicationRevision ?? 0
  const snapshot = toSnapshot(profile, policy, revision)
  if (profile.published && JSON.stringify(snapshot) === JSON.stringify(prior)) return { ok: true as const, value: profile, validation }
  return { ok: true as const, value: { ...profile, disclosure: policy, published: true, publicationRevision: revision + 1,
    publishedSnapshot: { ...snapshot, revision: revision + 1 } }, validation }
}

export function unpublishPortfolio(profile: PortfolioProfile, ownerId: string): PortfolioProfile {
  return profile.disclosure?.ownerId === ownerId && profile.published
    ? { ...profile, published: false, publicationRevision: (profile.publicationRevision ?? profile.publishedSnapshot?.revision ?? 0) + 1, publishedSnapshot: undefined }
    : profile
}

export function restorePortfolio(value: unknown, owner: { id: string; handle: string }): PortfolioProfile {
  const raw = object(value)
  const disclosure = raw?.disclosure === undefined ? initialPortfolioSettings(owner.id) : restorePortfolioSettings(raw.disclosure, owner.id)
  const snapshot = object(raw?.publishedSnapshot) as PortfolioSnapshot | null
  const belongs = snapshot?.ownerId === owner.id && snapshot.handle === owner.handle
  const validSnapshot = belongs && raw?.published === true && object(raw.disclosure)?.ownerId === owner.id &&
    Array.isArray(snapshot.sections) && Array.isArray(snapshot.contentIds) && Array.isArray(snapshot.collaborationIds) &&
    Number.isSafeInteger(snapshot.revision) && Number(snapshot.revision) > 0 && validatePortfolio(snapshot, snapshot.sections).valid ? snapshot : undefined
  const previous = validSnapshot && toSnapshot(validSnapshot, {
    evaluationGrants:evaluationGrants(validSnapshot.evaluationGrants), ownerId: owner.id, selectedMetrics: [], selectedSections: validSnapshot.sections ?? [],
    selectedContentIds: list(validSnapshot.contentIds), selectedCollaborationIds: list(validSnapshot.collaborationIds),
  }, validSnapshot.revision ?? 0)
  return {
    ...initialPortfolio, disclosure, handle: owner.handle, published: !!previous, publishedSnapshot: previous,
    publicationRevision: Number.isSafeInteger(raw?.publicationRevision) && Number(raw?.publicationRevision) >= 0 ? Number(raw?.publicationRevision) : previous?.revision,
    name: cleanText(raw?.name ?? initialPortfolio.name, 100), headline: cleanText(raw?.headline ?? initialPortfolio.headline, 100),
    bio: cleanText(raw?.bio ?? initialPortfolio.bio, 3000), location: cleanText(raw?.location ?? initialPortfolio.location, 160),
    email: cleanText(raw?.email ?? initialPortfolio.email, 200),
    categories: cleanList(raw?.categories ?? initialPortfolio.categories), languages: cleanList(raw?.languages ?? initialPortfolio.languages),
    skills: cleanList(raw?.skills ?? initialPortfolio.skills), services: cleanList(raw?.services ?? initialPortfolio.services),
    projects: cleanList(raw?.projects ?? initialPortfolio.projects, 650), achievements: cleanList(raw?.achievements, 650), references: manualReferences(raw?.references),
    // Earlier editor-only fields are preserved for the existing business data integration.
    caseStudies: Array.isArray(raw?.caseStudies) ? raw.caseStudies.slice(0, 40) : [],
    collaborations: cleanList(raw?.collaborations ?? initialPortfolio.collaborations),
    testimonials: cleanList(raw?.testimonials ?? initialPortfolio.testimonials, 650),
    rateCard: cleanText(raw?.rateCard ?? initialPortfolio.rateCard, 650),
    showRateCard: raw?.showRateCard === true,
    links: list(raw?.links).flatMap(link => { const safe = professionalLink(link); return safe ? [safe] : [] }).slice(0, 10),
    template: portfolioTemplates.find(template => template.id === raw?.template)?.id ?? initialPortfolio.template,
    visibleStats: initialPortfolio.visibleStats,
  }
}

function currentIds(published: readonly string[] | undefined, allowed: readonly string[]) {
  const available = new Set(allowed)
  return Array.isArray(published) ? published.filter(id => available.has(id)) : allowed
}

/** A03/A05/A07. Published content and current permissions must both allow every output. */
export function projectPortfolio(input: { profile: PortfolioProfile; policy: PortfolioPolicy; expectedOwnerId: string; viewerRole: string; surface: string } & Sources): PortfolioProjection | null {
  const { profile, policy, expectedOwnerId } = input
  const snapshot = profile.publishedSnapshot
  if (policy.ownerId !== expectedOwnerId || !allowsDisclosure(expectedOwnerId, input.viewerRole, input.surface, profile.published) ||
      !snapshot || snapshot.ownerId && snapshot.ownerId !== expectedOwnerId || !validatePortfolio(snapshot, policy.selectedSections).valid) return null
  const sections = uniqueSections(currentIds(snapshot.sections, policy.selectedSections))
  const has = (section: PortfolioSection) => sections.includes(section)
  const content = has('projects') ? selectContent(withManualContent(input.content ?? [], snapshot.references, expectedOwnerId),
    currentIds(snapshot.contentIds, policy.selectedContentIds ?? []), expectedOwnerId) : []
  const safeCollaborations = has('collaborations')
    ? selectCollaborations(input.collaborations, currentIds(snapshot.collaborationIds, policy.selectedCollaborationIds), expectedOwnerId) : []
  const accountContent = new Map(content.filter(item => item.source === 'Instagram reference').map(item => [item.id, item.title]))
  const completedInternalCount = safeCollaborations.filter(item => item.source === 'CCB India').length
  const collaborationEvidence: MetricEvidence[] = completedInternalCount ? [{
    metric: 'completedCollaborations', value: completedInternalCount, provenance: 'measured',
    accountId: expectedOwnerId, observedOn: input.asOf,
  }] : []
  const metrics = has('analytics') ? discloseMetrics({ ownerId: expectedOwnerId, viewerRole: input.viewerRole, surface: input.surface,
    published: true, selected: policy.selectedMetrics, evidence: [...input.evidence, ...collaborationEvidence],
    asOf: input.asOf, contentIds: new Set(accountContent.keys()),
  }).map(metric => metric.referenceId ? { ...metric, label: accountContent.get(metric.referenceId) + ' · views' } : metric) : []
  return {
    name: snapshot.name.trim(), handle: snapshot.handle, headline: snapshot.headline.trim(), template: snapshot.template,
    ...(has('about') ? { bio: snapshot.bio, location: snapshot.location } : {}),
    categories: has('expertise') ? cleanList(snapshot.categories) : [],
    skills: has('expertise') ? cleanList(snapshot.skills) : [],
    languages: has('expertise') ? cleanList(snapshot.languages) : [],
    services: has('services') ? cleanList(snapshot.services) : [],
    projects: has('projects') ? cleanList(snapshot.projects, 650) : [], content,
    achievements: has('achievements') ? cleanList(snapshot.achievements, 650) : [],
    collaborations: safeCollaborations.map((entry, index) => ({ ...entry, id: snapshot.ownerId ? 'collaboration-' + (index + 1) : entry.id })),
    ...(has('contact') && emailOkay(snapshot.email.trim()) ? { email: snapshot.email.trim() } : {}),
    links: has('contact') ? (snapshot.links ?? []).flatMap(link => { const safe = professionalLink(link); return safe ? [safe] : [] }) : [],
    metrics,
    sections,
  }
}

export function previewPortfolio(profile: PortfolioProfile, policy: PortfolioSettings, owner: { id: string; handle: string }, sources: Sources) {
  const result = publishPortfolio({ ...profile, published: false }, policy, owner, sources.content ?? [])
  if (!result.ok) return null
  return projectPortfolio({ ...sources, profile: result.value, policy, expectedOwnerId: owner.id, viewerRole: 'brand', surface: 'portfolio' })
}

export type MediaKit = PortfolioProjection & { title: string; layout: 'editorial' | 'compact'; generatedAt?: string }

export function isMediaKit(value: PortfolioProjection | null | undefined): value is MediaKit {
  return !!value && 'title' in value && typeof value.title === 'string' && 'layout' in value
    && (value.layout === 'editorial' || value.layout === 'compact')
}

/** A06. Consumer composition uses the same post-policy projection for preview and print. */
export function composeMediaKit(projection: PortfolioProjection, sections: readonly string[], metrics: readonly string[], config?: { title?: string; layout?: 'editorial' | 'compact'; generatedAt?: string }): MediaKit {
  const enabled = new Set(projection.sections)
  const ordered = uniqueSections(sections).filter(section => enabled.has(section))
  const metricIds = new Set(metrics)
  const has = (section: PortfolioSection) => ordered.includes(section)
  return {
    name: projection.name, handle: projection.handle, headline: projection.headline, title: cleanText(config?.title, 120) || 'Creator media kit',
    layout: config?.layout ?? 'editorial', generatedAt: dateTime(config?.generatedAt),
    ...(has('about') ? { bio: projection.bio, location: projection.location } : {}),
    categories: has('expertise') ? projection.categories : [], skills: has('expertise') ? projection.skills : [], languages: has('expertise') ? projection.languages : [],
    services: has('services') ? projection.services : [], projects: has('projects') ? projection.projects : [], content: has('projects') ? projection.content : [],
    achievements: has('achievements') ? projection.achievements : [], collaborations: has('collaborations') ? projection.collaborations : [],
    ...(has('contact') && projection.email ? { email: projection.email } : {}), links: has('contact') ? projection.links : [],
    metrics: has('analytics') ? safeMetricCombination(projection.metrics.filter(metric =>
      metricIds.has(metric.id) && (metric.id !== 'contentViews' || has('projects')))) : [],
    sections: ordered,
  }
}

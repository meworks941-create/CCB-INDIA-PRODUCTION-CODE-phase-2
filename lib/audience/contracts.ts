// CR03 audience data contracts. Demographic records are aggregate population distributions,
// not daily time series, so they use their own contract instead of the C01 Observation type.
import { retention } from '../growth/contracts.ts'
export { retention }
export const definitionVersion = 'cr03-audience-v1' as const
export const populations = ['followers', 'reached', 'engaged'] as const
export type Population = typeof populations[number]
export const populationLabels: Record<Population, string> = { followers: 'Followers', reached: 'Reached accounts', engaged: 'Engaged accounts' }
export const dimensions = ['country', 'city', 'age', 'gender'] as const
export type Dimension = typeof dimensions[number]
export const dimensionLabels: Record<Dimension, string> = { country: 'Country', city: 'City', age: 'Age', gender: 'Gender' }
/** Provider reporting timeframe, preserved verbatim. `unspecified` means the source did not record one. */
export const timeframes = ['this_week', 'this_month', 'last_14_days', 'last_30_days', 'last_90_days', 'prev_month', 'lifetime', 'custom', 'unspecified'] as const
export type Timeframe = typeof timeframes[number]
export const availabilities = ['available', 'provider-withheld', 'not-collected', 'unsupported'] as const
export type Availability = typeof availabilities[number]
export type Provenance = 'measured' | 'derived' | 'simulated'
/** exhaustive: every nonzero category is listed, so an omitted category is a true zero.
 *  top-n: the provider returned only its largest categories. unknown: no coverage guarantee. */
export const completenessValues = ['exhaustive', 'top-n', 'unknown'] as const
export type Completeness = typeof completenessValues[number]
export const states = ['available', 'insufficient data', 'provider withheld', 'not collected', 'unsupported', 'invalid data', 'incompatible comparison'] as const
export type State = typeof states[number]
export const availabilityState: Record<Exclude<Availability, 'available'>, State> = {
  'provider-withheld': 'provider withheld', 'not-collected': 'not collected', unsupported: 'unsupported',
}
/** Followers are measured at a moment; reached and engaged accounts are counted over a reporting window. */
export const populationKind: Record<Population, 'snapshot' | 'period'> = { followers: 'snapshot', reached: 'period', engaged: 'period' }
export const providerMetrics: Record<Population, string> = {
  followers: 'follower_demographics', reached: 'reached_audience_demographics', engaged: 'engaged_audience_demographics',
}
export interface RawCategory {
  /** One label per breakdown dimension. A plain string is accepted for single-dimension breakdowns. */
  label: string | readonly string[]
  value: number | null
  /** `withheld`: the provider named the category but suppressed its value. */
  status?: 'reported' | 'withheld'
}
export interface AudienceDataset {
  version: typeof definitionVersion
  account: string
  population: Population
  /** One dimension, or an explicitly supplied joint breakdown such as ['age', 'gender']. */
  breakdown: readonly Dimension[]
  unit: 'count' | 'percentage'
  /** Required for percentages: whether they are shares of the whole population or of the returned categories. */
  percentBase?: 'population' | 'reported-categories'
  /** Independently known total of the same population, window and collection. Null when unknown or incompatible. */
  populationTotal: number | null
  /** Provider-declared sum of the returned categories, used only as a consistency check. */
  reportedTotal: number | null
  timeframe: Timeframe
  /** Inclusive first day and exclusive end day (YYYY-MM-DD) when the provider states them. */
  periodStart: string | null
  periodEnd: string | null
  /** ISO 8601 timestamp with an offset. Null when the source did not record it. */
  collectedAt: string | null
  zone: string | null
  provider: string
  metric: string
  apiVersion: string | null
  availability: Availability
  provenance: Provenance
  completeness: Completeness
  truncationLimit: number | null
  /** True when the provider indicates that unlisted categories were suppressed. */
  suppressed: boolean
  categories: readonly RawCategory[]
}
export interface AudienceProfile {
  account: string
  provenance: 'measured' | 'simulated'
  label: string
  datasets: readonly unknown[]
}
/** Presentation and stability policy. These are display safeguards, not reliability classifications. */
export const audienceConfig = {
  /** Allowed gap between a provider-declared total and the category sum: max(absolute, relative × total). */
  countSumTolerance: { absolute: 1, relative: 0.005 },
  /** Percentage inputs are assumed rounded to one decimal place: at most 0.05 points error per category. */
  percentRoundingPerCategory: 0.05,
  /** Representation ratios are shown only above these baseline sizes; percentage-point differences are always shown. */
  ratioMinBaselineShare: 0.02,
  ratioMinBaselineCount: 20,
  /** Segments below these sizes do not produce insights. */
  insightMinCount: 10,
  insightMinShare: 0.02,
  opportunityMinDifference: 5,
  historyMinDifference: 5,
  concentrationNotable: 0.6,
  spreadMinEffective: 4,
  dominantUnknownShare: 0.5,
  maxCategories: 500,
  maxDatasets: 200,
  maxInsights: 6,
} as const
export const ageBands = ['13-17', '18-24', '25-34', '35-44', '45-54', '55-64', '65+'] as const
/** Fixed known-category universes used for normalized entropy. Countries and cities have no fixed universe. */
export const knownUniverse: Partial<Record<Dimension, number>> = { age: ageBands.length, gender: 2 }
const iso = ('AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ ' +
  'CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR ' +
  'GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP ' +
  'KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ ' +
  'NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW ' +
  'SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ ' +
  'UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW').split(' ')
/** ISO 3166-1 alpha-2 officially assigned codes. */
export const countryCodes: ReadonlySet<string> = new Set(iso)
const countryAliases: Record<string, string> = { uae: 'AE', usa: 'US', 'united states of america': 'US', uk: 'GB', 'great britain': 'GB' }
let names: { display: (code: string) => string; lookup: Map<string, string> } | null = null
function countryNames() {
  if (names) return names
  let display = (code: string) => code
  const lookup = new Map<string, string>()
  try {
    const intl = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' })
    display = code => intl.of(code) ?? code
    for (const code of iso) lookup.set(clean(display(code)).toLowerCase(), code)
  } catch { /* Without Intl region names, only codes and explicit aliases are recognized. */ }
  for (const [alias, code] of Object.entries(countryAliases)) lookup.set(alias, code)
  return names = { display, lookup }
}
const clean = (label: string) => label.normalize('NFC').replace(/\s+/g, ' ').trim()
export type CategoryKind = 'known' | 'unknown' | 'other'
export interface CategoryIdentity { id: string; label: string; kind: CategoryKind; recognized: boolean }
/** Stable dimension-specific identifier. Raw labels are preserved by the caller; nothing is guessed or merged. */
export function categoryIdentity(dimension: Dimension, raw: string): CategoryIdentity | null {
  const label = clean(raw)
  if (!label || label.length > 120) return null
  const lower = label.toLowerCase()
  if (/^(u|unknown|unspecified|undisclosed|not specified)$/.test(lower)) return { id: dimension + ':unknown', label: dimension === 'gender' ? 'Unspecified' : 'Unknown', kind: 'unknown', recognized: true }
  if (lower === 'other') return { id: dimension + ':other', label: 'Other', kind: 'other', recognized: true }
  if (dimension === 'age') {
    const band = lower.replace(/[\u2010-\u2015\u2212]/g, '-').replace(/\s/g, '')
    return (ageBands as readonly string[]).includes(band)
      ? { id: 'age:' + band, label: band.replace('-', '\u2013'), kind: 'known', recognized: true }
      : { id: 'age:raw:' + lower, label, kind: 'known', recognized: false }
  }
  if (dimension === 'gender') {
    if (lower === 'f' || lower === 'female') return { id: 'gender:female', label: 'Female', kind: 'known', recognized: true }
    if (lower === 'm' || lower === 'male') return { id: 'gender:male', label: 'Male', kind: 'known', recognized: true }
    return { id: 'gender:raw:' + lower, label, kind: 'known', recognized: false }
  }
  if (dimension === 'country') {
    const { display, lookup } = countryNames()
    const code = /^[a-z]{2}$/i.test(label) && countryCodes.has(label.toUpperCase()) ? label.toUpperCase() : lookup.get(lower)
    return code ? { id: 'country:' + code, label: display(code), kind: 'known', recognized: true } : { id: 'country:raw:' + lower, label, kind: 'known', recognized: false }
  }
  // Cities keep their full provider label, so "Hyderabad, Telangana" and "Hyderabad, Sindh" stay distinct.
  return { id: 'city:' + label, label, kind: 'known', recognized: true }
}

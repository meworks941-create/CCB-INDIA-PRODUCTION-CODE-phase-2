import { definitionVersion, providerMetrics, type AudienceDataset, type AudienceProfile, type Dimension, type Population } from './contracts.ts'
type Rows = readonly { label: string; value: number }[]
/** Shape of the existing local demographic sample in lib/ccb-data.ts. */
export interface LegacyDemographics { age?: Rows; gender?: Rows; countries?: Rows; cities?: Rows }
const fields: Record<Dimension, keyof LegacyDemographics> = { country: 'countries', city: 'cities', age: 'age', gender: 'gender' }
/**
 * Converts an undated legacy sample without inventing metadata: no reporting window, collection date,
 * population total or completeness guarantee is assumed. Missing breakdowns become `not-collected`.
 */
export function legacyProfile(input: { account: string; label: string; provider: string; sources: Partial<Record<Population, LegacyDemographics>> }): AudienceProfile {
  const datasets: AudienceDataset[] = []
  for (const population of ['followers', 'reached', 'engaged'] as const) for (const dimension of Object.keys(fields) as Dimension[]) {
    const rows = input.sources[population]?.[fields[dimension]]
    datasets.push({
      version: definitionVersion, account: input.account, population, breakdown: [dimension], unit: 'count',
      populationTotal: null, reportedTotal: null, timeframe: 'unspecified', periodStart: null, periodEnd: null, collectedAt: null, zone: null,
      provider: input.provider, metric: providerMetrics[population], apiVersion: null, availability: rows ? 'available' : 'not-collected',
      provenance: 'measured', completeness: 'unknown', truncationLimit: null, suppressed: false,
      categories: rows ? rows.map(r => ({ label: r.label, value: r.value })) : [],
    })
  }
  return { account: input.account, provenance: 'measured', label: input.label, datasets }
}

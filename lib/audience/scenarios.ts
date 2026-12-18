// Deterministic, explicitly simulated audience scenarios. Each uses its own synthetic account and is
// never combined with the measured Wealthcrafter profile.
import { definitionVersion, providerMetrics, type AudienceDataset, type AudienceProfile, type Dimension, type Population } from './contracts.ts'
export const audienceDemoAsOf = '2026-12-06'
export const audienceScenarioNames = [
  'Balanced audience', 'Strong geographic concentration', 'Broad geographic diversity', 'Identical follower and reached distributions',
  'Different follower and reached distributions', 'Emerging target market', 'Truncated categories', 'Unknown population total',
  'Predominantly unspecified gender', 'Missing engaged demographics', 'Composition change over time', 'Incompatible reporting periods',
] as const
export type AudienceScenario = typeof audienceScenarioNames[number]
/** Default target markets shown with a scenario, as ISO country codes. */
export const scenarioTargets: Partial<Record<AudienceScenario, string[]>> = { 'Emerging target market': ['AE'] }
type Values = Record<string, number | null>
type Spec = Partial<Omit<AudienceDataset, 'categories' | 'population' | 'breakdown' | 'account' | 'version'>>
const window = { periodStart: '2026-11-06', periodEnd: '2026-12-06' }
const collected = '2026-12-06T06:00:00+05:30'
const scale = (values: Values, factor: number): Values => Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v === null ? null : Math.round(v * factor)]))
const age = { '13-17': 20, '18-24': 380, '25-34': 820, '35-44': 460, '45-54': 210, '55-64': 80, '65+': 30 }
const gender = { F: 900, M: 1020, U: 80 }
const countries = {
  balanced: { IN: 700, AE: 420, US: 380, GB: 300, SG: 200 },
  concentrated: { IN: 1720, BD: 120, US: 70, AE: 50, GB: 40 },
  broad: { IN: 260, US: 240, GB: 220, AE: 200, SG: 190, CA: 180, AU: 170, DE: 150, MY: 130, SA: 120, NP: 80, LK: 60 },
}
export function makeAudienceScenario(scenario: AudienceScenario): AudienceProfile {
  const account = 'synthetic-' + scenario.toLowerCase().replace(/[^a-z]+/g, '-')
  const datasets: AudienceDataset[] = []
  function add(population: Population, breakdown: Dimension[], values: Values, spec: Spec = {}) {
    datasets.push({
      version: definitionVersion, account, population, breakdown, unit: 'count', populationTotal: null, reportedTotal: null,
      timeframe: population === 'followers' ? 'lifetime' : 'this_month', ...(population === 'followers' ? { periodStart: null, periodEnd: null } : window),
      collectedAt: collected, zone: 'Asia/Kolkata', provider: 'synthetic-fixture', metric: providerMetrics[population], apiVersion: null,
      availability: 'available', provenance: 'simulated', completeness: 'exhaustive', truncationLimit: null, suppressed: false, ...spec,
      categories: Object.entries(values).map(([label, value]) => value === null ? { label, value: null, status: 'withheld' as const } : { label, value }),
    })
  }
  /** Adds follower, reached and engaged datasets for one breakdown, with optional per-population values. */
  function all(breakdown: Dimension[], f: Values, r: Values = scale(f, 2), e: Values = scale(f, 0.25), spec: Spec = {}) {
    add('followers', breakdown, f, spec); add('reached', breakdown, r, spec); add('engaged', breakdown, e, spec)
  }
  const cities = { 'Mumbai, Maharashtra': 420, 'Hyderabad, Telangana': 380, 'Dubai, Dubai': 260, 'London, England': 180, 'Bengaluru, Karnataka': 160 }
  switch (scenario) {
    case 'Balanced audience':
      all(['country'], countries.balanced, { IN: 1440, AE: 820, US: 780, GB: 560, SG: 400 }, { IN: 170, AE: 110, US: 95, GB: 75, SG: 50 })
      all(['age'], age, { '13-17': 50, '18-24': 800, '25-34': 1600, '35-44': 900, '45-54': 440, '55-64': 150, '65+': 60 })
      all(['gender'], gender); all(['city'], cities)
      break
    case 'Strong geographic concentration':
      all(['country'], countries.concentrated, { IN: 3560, BD: 160, US: 150, AE: 80, GB: 50 })
      all(['age'], age); all(['gender'], gender); all(['city'], { 'Hyderabad, Telangana': 900, 'Vijayawada, Andhra Pradesh': 420, 'Guntur, Andhra Pradesh': 260 })
      break
    case 'Broad geographic diversity':
      all(['country'], countries.broad); all(['age'], age); all(['gender'], gender)
      break
    case 'Identical follower and reached distributions':
      all(['country'], countries.balanced); all(['age'], age); all(['gender'], gender)
      break
    case 'Different follower and reached distributions':
      all(['country'], { IN: 1200, US: 500, GB: 300 }, { IN: 1200, US: 1800, GB: 400, CA: 600 }, { IN: 120, US: 260, GB: 40, CA: 80 })
      all(['age'], age, { '13-17': 40, '18-24': 1400, '25-34': 1500, '35-44': 700, '45-54': 250, '55-64': 80, '65+': 30 })
      all(['gender'], gender, { F: 2100, M: 1700, U: 200 })
      break
    case 'Emerging target market':
      all(['country'], { IN: 1500, AE: 80, US: 260, GB: 160 }, { IN: 2600, AE: 560, US: 500, GB: 340 }, { IN: 260, AE: 90, US: 50, GB: 30 })
      add('reached', ['country'], { IN: 2900, AE: 320, US: 480, GB: 300 }, { periodStart: '2026-10-07', periodEnd: '2026-11-06', collectedAt: '2026-11-06T06:00:00+05:30' })
      all(['age'], age); all(['gender'], gender)
      break
    case 'Truncated categories':
      // The provider returned its five largest countries; totals come from the same population and window.
      add('followers', ['country'], { IN: 2600, US: 700, AE: 450, GB: 330, SG: 220 }, { completeness: 'top-n', truncationLimit: 5, populationTotal: 5000 })
      add('reached', ['country'], { IN: 5200, US: 900, AE: 1100, GB: 400, CA: 300 }, { completeness: 'top-n', truncationLimit: 5, populationTotal: 9000 })
      add('followers', ['city'], { 'Mumbai, Maharashtra': 900, 'Pune, Maharashtra': 500, 'Dubai, Dubai': null }, { completeness: 'top-n', truncationLimit: 3, suppressed: true })
      all(['age'], age); all(['gender'], gender)
      break
    case 'Unknown population total':
      add('followers', ['country'], { IN: 2600, US: 700, AE: 450 }, { completeness: 'top-n', truncationLimit: 3 })
      add('reached', ['country'], { IN: 5200, AE: 1100, US: 900 }, { completeness: 'top-n', truncationLimit: 3 })
      all(['age'], age); all(['gender'], gender)
      break
    case 'Predominantly unspecified gender':
      all(['country'], countries.balanced); all(['age'], age)
      all(['gender'], { F: 120, M: 180, U: 1700 }, { F: 600, M: 900, U: 2500 })
      break
    case 'Missing engaged demographics':
      add('followers', ['country'], countries.concentrated); add('reached', ['country'], scale(countries.concentrated, 2))
      add('followers', ['age'], age); add('reached', ['age'], scale(age, 2))
      add('followers', ['gender'], gender); add('reached', ['gender'], scale(gender, 2))
      for (const d of ['country', 'age', 'gender', 'city'] as const) add('engaged', [d], {}, { availability: 'provider-withheld' })
      add('followers', ['city'], {}, { availability: 'not-collected' }); add('reached', ['city'], {}, { availability: 'not-collected' })
      break
    case 'Composition change over time': {
      const earlier = { collectedAt: '2026-11-06T06:00:00+05:30' }
      add('followers', ['country'], { IN: 1000, US: 500, GB: 300, AE: 200 }, earlier)
      add('followers', ['country'], { IN: 1300, US: 450, GB: 280, AE: 210 })
      add('followers', ['age'], age, earlier)
      add('followers', ['age'], { '13-17': 25, '18-24': 640, '25-34': 900, '35-44': 420, '45-54': 160, '55-64': 50, '65+': 20 })
      add('followers', ['gender'], gender)
      const previousWindow = { periodStart: '2026-10-07', periodEnd: '2026-11-06', collectedAt: '2026-11-06T06:00:00+05:30' }
      add('reached', ['country'], { IN: 2000, US: 1100, GB: 600, AE: 300 }, previousWindow)
      add('reached', ['country'], { IN: 2700, US: 900, GB: 500, AE: 400 })
      add('reached', ['age'], scale(age, 2)); add('reached', ['gender'], scale(gender, 2))
      break
    }
    case 'Incompatible reporting periods':
      add('followers', ['country'], countries.balanced, { collectedAt: '2026-10-20T06:00:00+05:30' })
      add('reached', ['country'], { IN: 1800, AE: 700, US: 600 })
      add('reached', ['country'], { IN: 1500, AE: 800, US: 700 }, { periodStart: '2026-10-22', periodEnd: '2026-11-21', collectedAt: '2026-11-21T06:00:00+05:30' })
      add('engaged', ['country'], { IN: 160, AE: 60, US: 40 }, { timeframe: 'this_week', periodStart: '2026-11-29', periodEnd: '2026-12-06' })
      add('followers', ['age'], age, { collectedAt: '2026-10-20T06:00:00+05:30' }); add('reached', ['age'], scale(age, 2))
      break
  }
  return { account, provenance: 'simulated', label: 'Demo \u00b7 ' + scenario, datasets }
}

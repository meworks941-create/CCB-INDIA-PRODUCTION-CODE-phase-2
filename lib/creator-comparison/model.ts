import type { DiscoveryRow } from '../discovery/projection'
import type { PortfolioProjection } from '../portfolio-projection'
import { isDateOnly } from '../collaborations/scheduling.ts'
import type { Candidate } from '../brand-matching/features'
import { comparisonIds } from './selection.ts'
import { differences, qualifyReleased, signatureKey, totalVariation, type Reading } from './measurements.ts'

type CommercialDisclosure = Pick<Candidate,'quote' | 'capacity'> & {
  /** A campaign-wide quote covers only this tenant and this exact revision of the deliverables. */
  packageReference?: {owner:string;campaign:string;requirementsRevision:number}
}
export type ComparisonProfile = {
  row: DiscoveryRow
  portfolio: Pick<PortfolioProjection, 'metrics' | 'collaborations' | 'content' | 'evaluationDetail'> | null
  commercial?: CommercialDisclosure
}
export function comparisonDirectory(rows: readonly DiscoveryRow[], owner: string, portfolio: PortfolioProjection | null) {
  const directory = new Map<string,ComparisonProfile>()
  for (const row of rows) {
    if (row.source === 'published') {
      if (!portfolio || row.id !== owner || row.handle !== portfolio.handle) continue
      directory.set(row.id, {row, portfolio: {metrics:portfolio.metrics,collaborations:portfolio.collaborations,content:portfolio.content,evaluationDetail:portfolio.evaluationDetail}})
    } else if (row.id !== owner) {
      directory.set(row.id, {row, portfolio:null})
    }
  }
  return directory
}

function readings(profile: ComparisonProfile, day: string): Reading[] {
  const {row,portfolio,commercial} = profile
  const released = portfolio?.metrics.flatMap(metric => {
    const projection = qualifyReleased(metric,day)
    return projection.status === 'qualified' ? [projection.reading] : []
  }) ?? []
  if (row.source === 'sample' && row.values.followers !== undefined && Number.isSafeInteger(row.values.followers) && row.values.followers >= 0) {
    released.push({key:'followers',label:'Followers',group:'Analytics',value:row.values.followers,
      signature:{metric:'followers',unit:'followers',population:'account',definition:'Declared fictional marketplace count',period:'undated sample',version:'sample/1'},
      context:'Fictional listing · undated',direction:'higher',scale:'ratio'})
  }
  const quote = commercial?.quote
  if (quote && quote.currency === 'INR' && ['per-reel','per-campaign'].includes(quote.unit)
      && !quote.negotiable && Number.isFinite(quote.amount) && quote.amount >= 0) {
    released.push({key:'price',label:'Declared price',group:'Commercial',value:quote.amount,
      signature:{metric:'price',unit:'INR '+quote.unit,population:'quote',definition:'Declared price',period:'current declaration',version:'quote/1'},
      context:'INR '+quote.unit.replaceAll('-',' '),direction:'lower',scale:'ratio'})
  }
  return released
}

export function availability(profile: ComparisonProfile, start: string, end: string) {
  if (!start && !end) return profile.row.fields.availability[0] ? profile.row.fields.availability[0] + ' · declared' : 'Requires confirmation'
  if (!isDateOnly(start) || !isDateOnly(end) || start > end) return 'Enter a valid date range'
  const capacity = profile.commercial?.capacity
  if (!capacity || capacity.zone !== 'Asia/Kolkata' || !isDateOnly(capacity.start) || !isDateOnly(capacity.end) || capacity.start > capacity.end) return 'Requires confirmation'
  if (capacity.state === 'blocked' && capacity.start <= end && capacity.end >= start) return 'Confirmed conflict'
  if (capacity.state === 'confirmed' && capacity.start <= start && capacity.end >= end) return 'Confirmed capacity for requested dates'
  return 'Requires confirmation'
}

export function buildComparison(directory: ReadonlyMap<string,ComparisonProfile>, selection: unknown, day: string, referenceId?: string) {
  const profiles = comparisonIds(selection,directory).map(id => directory.get(id)!)
  const pool = new Map<string,Map<string,Reading | null>>()
  for (const profile of profiles) {
    for (const reading of readings(profile,day)) {
      const cells = pool.get(reading.key) ?? new Map()
      if (cells.has(profile.row.id)) cells.set(profile.row.id,null)
      else cells.set(profile.row.id,reading)
      pool.set(reading.key,cells)
    }
  }
  const rows = [...pool].sort(([a],[b])=>a.localeCompare(b)).flatMap(([key,byProfile])=>{
    const groups = new Map<string,string[]>()
    for (const [id,reading] of byProfile) {
      if (!reading) continue
      const signature = signatureKey(reading.signature)
      const members = groups.get(signature) ?? []
      members.push(id)
      groups.set(signature,members)
    }
    const largest = [...groups].sort(([a,idsA],[b,idsB])=>idsB.length-idsA.length || a.localeCompare(b))[0]
    if (!largest) return []
    const [signature,members] = largest
    const metadata = byProfile.get(members[0])!
    const reference = referenceId ? byProfile.get(referenceId) : null
    const cells = profiles.map(({row:{id}})=>{
      const reading = byProfile.get(id) ?? null
      const againstReference = reading && reference && id !== referenceId && signatureKey(reading.signature) === signatureKey(reference.signature)
      const delta = againstReference ? differences(reading, reference) : null
      const tvd = againstReference && reading.distribution && reference.distribution ? totalVariation(reading.distribution,reference.distribution) : null
      const segmentPoints = new Map<string,number>()
      if (againstReference && reading.distribution && reference.distribution) {
        for (const [segment,share] of reading.distribution.shares) {
          const base = reference.distribution.shares.get(segment)
          if (base !== undefined) segmentPoints.set(segment,(share-base)*100)
        }
      }
      const status = !reading ? 'Unavailable' : groups.size > 1 && signatureKey(reading.signature) !== signature ? 'Incompatible measurement' : 'Qualified'
      return {id,reading,status,delta,tvd,segmentPoints}
    })
    // Comparisons are descriptive and confined to a unique largest aligned group.
    const coverage = members.length / profiles.length
    const highlightAllowed = members.length > 1 && metadata.direction !== 'neither' && [...groups.values()].filter(ids=>ids.length === members.length).length === 1
    const displayValue = (id: string) => roundedValue(byProfile.get(id)!)
    const extreme = highlightAllowed ? (metadata.direction === 'lower' ? Math.min : Math.max)(...members.map(displayValue)) : null
    const highlighted = extreme === null ? [] : members.filter(id=>displayValue(id) === extreme)
    return [{key,label:metadata.label,group:metadata.group,coverage,comparable:members.length,groups:groups.size,cells,highlighted,direction:metadata.direction}]
  })
  return {profiles,rows}
}

// Highlight precision is the same as presentation precision.
export function roundedValue(reading: Reading) {
  return Number(reading.value.toFixed(reading.signature.unit === '%' || reading.key === 'price' || reading.key.startsWith('formatViews:') ? 2 : 0))
}

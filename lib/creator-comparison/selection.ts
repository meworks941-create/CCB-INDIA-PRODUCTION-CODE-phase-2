export const comparisonLimit = 4

/** Resolve browser references against the current Brand-authorized directory, in selection order. */
export function comparisonIds(value: unknown, directory: ReadonlyMap<string, unknown>): string[] {
  if (!Array.isArray(value)) return []
  const selected = new Set<string>()
  for (const id of value) {
    if (typeof id === 'string' && directory.has(id)) selected.add(id)
    if (selected.size === comparisonLimit) break
  }
  return [...selected]
}

export function changeComparison(value: unknown, directory: ReadonlyMap<string, unknown>, id: string, replace?: string) {
  const current = comparisonIds(value, directory)
  if (!directory.has(id)) return current
  if (replace !== undefined) {
    if (!current.includes(replace) || current.includes(id)) return current
    return current.map(selected => selected === replace ? id : selected)
  }
  if (current.includes(id)) return current.filter(selected => selected !== id)
  return current.length < comparisonLimit ? [...current, id] : current
}

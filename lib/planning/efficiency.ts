/** Descriptive compensation or planning cost ratios for a compatible gross view denominator. */
export function grossViewEfficiency(minorUnits: number, grossViews: number | null) {
  if (!Number.isSafeInteger(minorUnits) || minorUnits < 0 || grossViews === null || !Number.isSafeInteger(grossViews) || grossViews <= 0) {
    return { perView: null, perThousand: null }
  }
  return { perView: minorUnits / 100 / grossViews, perThousand: minorUnits * 10 / grossViews }
}

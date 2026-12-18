export function quantile(values: number[], fraction: number): number | null {
  if (!values.length) return null
  const sorted = [...values].sort((a,b) => a-b)
  const index = (sorted.length-1)*fraction, lower = Math.floor(index)
  return sorted[lower] + (index-lower)*(sorted[Math.ceil(index)]-sorted[lower])
}
export function distribution(values: number[]) {
  const n = values.length
  const median = quantile(values, 0.5)
  const mean = n ? values.reduce((sum, x) => sum+x, 0)/n : null
  const positive = values.filter(x => x > 0)
  const negative = values.filter(x => x < 0)
  return {
    n, median, mean, meanMedianGap: mean !== null && median !== null ? mean-median : null,
    mad: n >= 3 ? quantile(values.map(x => Math.abs(x-median!)), 0.5) : null,
    iqr: n >= 4 ? quantile(values, 0.75)! - quantile(values, 0.25)! : null,
    positive: positive.length, negative: negative.length, flat: n-positive.length-negative.length,
    best: positive.length ? Math.max(...positive) : null, worst: negative.length ? Math.min(...negative) : null,
    concentration: positive.length ? 100*Math.max(...positive)/positive.reduce((sum,x) => sum+x,0) : null,
  }
}
export function senSlope(points: { day: number; followers: number }[]): number | null {
  if (points.length < 3) return null
  const slopes: number[] = []
  for (const [i, p] of points.entries()) {
    for (let j = i+1; j < points.length; j++) {
      const q = points[j]
      slopes.push((q.followers-p.followers)/(q.day-p.day))
    }
  }
  return quantile(slopes, 0.5)
}


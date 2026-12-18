export function nextMilestone(latest: number) {
  const step = latest < 1000 ? 100 : latest < 10000 ? 500 : latest < 100000 ? 1000 : 10000
  return (Math.floor(latest / step) + 1) * step
}

export function estimateMilestone(latest: number, path: readonly number[], target = nextMilestone(latest)) {
  if (latest >= target) return { target, status: 'achieved' as const, day: 0 }
  const index = path.findIndex(count => count >= target)
  return index < 0 ? { target, status: 'beyond' as const, day: null } : { target, status: 'projected' as const, day: index + 1 }
}

import { dayNumber, isoDay } from '../growth/contracts.ts'
import { goalProgress, type FollowerGoal } from './calculations.ts'
import type { EvidenceAction } from './evidence.ts'
import type { Placement, ScheduleReason } from './schedule.ts'

export interface Goal extends FollowerGoal {
  id: string
  account: string
  createdAt: string
  completedAt: string | null
}
export interface Action {
  id: string
  title: string
  description: string
  date: string
  minutes: number
  complete: boolean
  account?: string
  planWeek?: string
  priority?: number
  dependencies?: string[]
  releaseDate?: string
  releaseAt?: number
  deadline?: string
  completedAt?: number
  cancelled?: boolean
  locked?: boolean
  placement?: Placement
  scheduleReason?: ScheduleReason
  contentId?: string
}
export interface Plan {
  account: string
  week: string
  actions: Action[]
}
export interface PlannerState { version: 1; goals: Goal[]; plans: Plan[] }
export const emptyPlanner = (): PlannerState => ({ version: 1, goals: [], plans: [] })
const count = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0
const date = (s: unknown): s is string => typeof s === 'string' && Number.isFinite(dayNumber(s))
const string = (s: unknown): s is string => typeof s === 'string' && s.length > 0 && s.length <= 200
const actionIds = new Set(['review', 'routine', 'baseline', 'pace', 'content-format', 'engagement-strength', 'profile-review', 'posting-window', 'publishing-consistency'])
const validActionIdentifier = (id: string) => actionIds.has(id) || /^improve:[a-z0-9-]{1,90}$/.test(id)

export function readPlanner(value: unknown): PlannerState {
  if (!value || typeof value !== 'object') return emptyPlanner()
  const data = value as Partial<PlannerState>
  if (data.version !== 1) return emptyPlanner()
  const goalKeys = new Set<string>()
  const goals = (Array.isArray(data.goals) ? data.goals : []).filter(g => g && string(g.id) && string(g.account) && !goalKeys.has(g.id) && date(g.start) && date(g.deadline) &&
    count(g.baseline) && count(g.target) && g.target > g.baseline && dayNumber(g.deadline) > dayNumber(g.start) &&
    typeof g.createdAt === 'string' && Number.isFinite(Date.parse(g.createdAt)) &&
    (g.completedAt === null || date(g.completedAt) && g.completedAt >= g.start && g.completedAt <= g.deadline) && !!goalKeys.add(g.id))
  const planKeys = new Set<string>()
  const plans = (Array.isArray(data.plans) ? data.plans : []).flatMap(p => {
    if (!p || !string(p.account) || !date(p.week) || weekStart(p.week) !== p.week ||
        !Array.isArray(p.actions) || planKeys.has(p.account + '|' + p.week)) return []
    const ids = new Set<string>()
    const actions = p.actions.filter(a => a && string(a.id) && validActionIdentifier(a.id) && !ids.has(a.id) && string(a.title) &&
      string(a.description) && date(a.date) && a.date >= p.week && dayNumber(a.date) <= dayNumber(p.week) + 6 &&
      count(a.minutes) && a.minutes <= 480 && typeof a.complete === 'boolean' && !!ids.add(a.id)).slice(0, 32).map(a => ({
        id: a.id, title: a.title, description: a.description, date: a.date, minutes: a.minutes, complete: a.complete,
        ...(string(a.account) ? { account: a.account } : {}),
        ...(date(a.planWeek) ? { planWeek: a.planWeek } : {}),
        ...(Number.isFinite(a.priority) ? { priority: a.priority } : {}),
        ...(a.dependencies === undefined ? {} : { dependencies: Array.isArray(a.dependencies)
          ? a.dependencies.slice(0, 32).map(id => string(id) ? id : '@invalid') : ['@invalid'] }),
        ...(date(a.releaseDate) ? { releaseDate: a.releaseDate } : {}),
        ...(Number.isFinite(a.releaseAt) ? { releaseAt: a.releaseAt } : {}),
        ...(date(a.deadline) ? { deadline: a.deadline } : {}),
        ...(Number.isFinite(a.completedAt) ? { completedAt: a.completedAt } : {}),
        ...(a.cancelled === true ? { cancelled: true } : {}),
        ...(a.locked === true ? { locked: true } : {}),
        ...(a.placement && date(a.placement.date) && Number.isFinite(a.placement.start) && Number.isFinite(a.placement.end)
          ? { placement: { date: a.placement.date, start: a.placement.start, end: a.placement.end } } : {}),
        ...(string(a.scheduleReason) ? { scheduleReason: a.scheduleReason } : {}),
        ...(string(a.contentId) ? { contentId: a.contentId } : {}),
      }))
    if (p.actions.length && !actions.length) return []
    planKeys.add(p.account + '|' + p.week)
    return [{ account: p.account, week: p.week, actions }]
  })
  return { version: 1, goals, plans }
}

export function goalStatus(goal: Goal, current: number | null, observationDate: string | null, today: string) {
  if (goal.completedAt) return 'completed' as const
  if (current !== null && count(current) && observationDate && date(observationDate) && observationDate <= today && observationDate >= goal.start && observationDate <= goal.deadline && current >= goal.target) return 'completed' as const
  return today > goal.deadline ? 'expired' as const : 'active' as const
}

export const scoring = { goal: .35, opportunity: .30, evidence: .20, feasibility: .15 } as const
const clamp = (n: number) => Math.max(0, Math.min(1, n))
export function rankScore(goal: number, opportunity: number, evidence: number, feasibility: number) {
  return 100 * (scoring.goal * clamp(goal) + scoring.opportunity * clamp(opportunity) +
    scoring.evidence * clamp(evidence) + scoring.feasibility * clamp(feasibility))
}
export function weekStart(today: string) {
  const day = dayNumber(today)
  if (!Number.isFinite(day)) return null
  return isoDay(day - ((new Date(day * 86400000).getUTCDay() + 6) % 7))
}
export function weeklyCompletion(actions: readonly Action[]) {
  return actions.length ? { completed: actions.filter(a => a.complete).length, total: actions.length,
    percent: 100 * actions.filter(a => a.complete).length / actions.length } : null
}
type Candidate = { id: string; title: string; description: string; minutes: number; relevance: number; opportunity: number; evidence: number; group: string }
export function generatePlan(account: string, today: string, goals: readonly Goal[], current: number | null,
  observationDate: string | null, growth: { median: number; previous: number } | null, evidenceActions: readonly EvidenceAction[] = [],
  preferences?: { availableDays?: readonly string[]; unavailableDates?: readonly string[]; includeUnplaced?: boolean }): Plan | null {
  const week = weekStart(today)
  if (!week || !string(account)) return null
  const active = goals.filter(g => g.account === account && goalStatus(g, current, observationDate, today) === 'active')
  const urgencies = active.flatMap(g => {
    if (current === null || !observationDate || !date(observationDate) || observationDate > today) return []
    const p = goalProgress(g, current, today)
    return p.state === 'available' ? [p.urgency] : []
  })
  const relevance = active.length ? (urgencies.length ? 0.75 + .25 * Math.max(...urgencies) : 1) : .5
  const candidates: Candidate[] = [
    ...(active.length ? [{ id: 'review', title: 'Review your follower goal', description: 'Check your goal and decide what you want to focus on this week.', minutes: 15, relevance: 1, opportunity: .5, evidence: 0, group: 'review' }] : []),
    { id: 'routine', title: 'Choose a manageable publishing routine', description: 'Choose days that fit your schedule and plan an idea you can realistically create.', minutes: 30, relevance: .5, opportunity: .5, evidence: 0, group: 'routine' },
    ...(!growth ? [{ id: 'baseline', title: 'Build your growth baseline', description: 'Review your follower history again after more daily counts are available.', minutes: 10, relevance: 1, opportunity: .5, evidence: 0, group: 'baseline' }] : []),
  ]
  if (growth && Number.isFinite(growth.median) && Number.isFinite(growth.previous) && growth.median < growth.previous && growth.previous !== 0) {
    candidates.push({ id: 'pace', title: 'Review when growth changed', description: 'Recent daily growth was slower than the previous week. Compare those dates with your activity and note one idea to explore.',
      minutes: 20, relevance: 1, opportunity: clamp((growth.previous - growth.median) / Math.abs(growth.previous)), evidence: .7, group: 'pace' })
  }
  for (const item of evidenceActions.slice(0, 4)) {
    if (Number.isFinite(item.opportunity) && item.opportunity >= 0 && item.opportunity <= 1 &&
        Number.isFinite(item.evidence) && item.evidence > 0 && item.evidence <= 1 && count(item.minutes) && item.minutes <= 480)
      candidates.push({ ...item, relevance: .5 })
  }
  const ranked = candidates.map(candidate => ({ ...candidate, score: rankScore(active.length ? relevance * candidate.relevance : .5, candidate.opportunity, candidate.evidence,
    candidate.minutes <= 15 ? 1 : candidate.minutes <= 30 ? .8 : candidate.minutes <= 60 ? .6 : .4) }))
    .sort((a, b) => b.score - a.score || a.minutes - b.minutes || a.id.localeCompare(b.id))
  const seen = new Set<string>()
  const actions = ranked.filter(item => !seen.has(item.group) && !!seen.add(item.group)).slice(0, 5)
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
  const permitted = Array.from({ length: dayNumber(week) + 7 - dayNumber(today) }, (_, i) => dayNumber(today) + i)
    .filter(day => preferences?.includeUnplaced || ((!preferences?.availableDays?.length || preferences.availableDays.includes(days[new Date(day * 86400000).getUTCDay()])) &&
      !preferences?.unavailableDates?.includes(isoDay(day))))
  return { account, week, actions: permitted.length ? actions.map((item, index) => ({
    id: item.id, title: item.title, description: item.description, minutes: item.minutes, complete: false,
    ...(preferences?.includeUnplaced ? { priority: item.score } : {}),
    date: isoDay(permitted[Math.min(index, permitted.length - 1)]),
  })) : [] }
}

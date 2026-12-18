// IANA timezone helpers built on the platform Intl API. UTC offsets come from the zone rules at each instant, so DST,
// half-hour and other non-integer offsets are handled without a fixed-offset assumption.
import { dayMs, dayNumber, isoDay } from './contracts.ts'
const formatters = new Map<string, Intl.DateTimeFormat>()
function formatter(zone: string) {
  let f = formatters.get(zone)
  if (!f) { f = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'longOffset', hour: 'numeric' }); formatters.set(zone, f) }
  return f
}
/** True for an IANA region identifier (e.g. Asia/Kolkata) or UTC that the platform recognizes. Fixed offsets are refused. */
export function isValidZone(zone: unknown): zone is string {
  if (typeof zone !== 'string' || zone.length > 64 || !/^(UTC|[A-Za-z]+(\/[A-Za-z0-9_+\-]+)+)$/.test(zone)) return false
  try { formatter(zone); return true } catch { return false }
}
// Offsets are cached per zone and 15-minute instant bucket; transitions occur on such boundaries in current tz rules.
const cache = new Map<string, number>()
/** UTC offset in minutes at an instant (Asia/Kolkata → 330, America/New_York → −240 or −300). */
export function offsetMinutes(ms: number, zone: string): number {
  const key = zone + '|' + Math.floor(ms / 900000)
  const hit = cache.get(key)
  if (hit !== undefined) return hit
  const name = formatter(zone).formatToParts(new Date(ms)).find(p => p.type === 'timeZoneName')?.value ?? 'GMT'
  const m = /GMT(?:([+-])(\d{2}):(\d{2}))?/.exec(name)
  const value = m && m[1] ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : 0
  if (cache.size > 200000) cache.clear()
  cache.set(key, value)
  return value
}
export interface LocalTime { ms: number; zone: string; date: string; day: number; weekday: number; hour: number; minute: number; offset: number }
/** 0 = Monday … 6 = Sunday for a day number (1970-01-01 was a Thursday). */
export const weekdayOf = (dayNum: number) => ((dayNum + 3) % 7 + 7) % 7
/** Local calendar date, weekday, hour and minute of an instant in a zone, keeping the original instant. */
export function localParts(ms: number, zone: string): LocalTime {
  const offset = offsetMinutes(ms, zone), local = ms + offset * 60000, d = Math.floor(local / dayMs), within = local - d * dayMs
  return { ms, zone, date: isoDay(d), day: d, weekday: weekdayOf(d), hour: Math.floor(within / 3600000), minute: Math.floor(within / 60000) % 60, offset }
}
/**
 * All instants at which a zone's wall clock reads date hh:mm. Empty for a nonexistent local time (spring-forward gap),
 * two instants for an ambiguous one (fall-back overlap), otherwise one.
 */
export function zonedToUtc(date: string, hour: number, minute: number, zone: string): number[] {
  const d = dayNumber(date)
  if (!Number.isFinite(d) || !Number.isInteger(hour) || hour < 0 || hour > 23 || !Number.isInteger(minute) || minute < 0 || minute > 59) return []
  const wall = d * dayMs + hour * 3600000 + minute * 60000
  const offsets = new Set([-dayMs, 0, dayMs].map(shift => offsetMinutes(wall + shift, zone)))
  const out = new Set<number>()
  for (const o of offsets) {
    const candidate = wall - o * 60000, p = localParts(candidate, zone)
    if (p.day === d && p.hour === hour && p.minute === minute) out.add(candidate)
  }
  return [...out].sort((a, b) => a - b)
}
/** Wall-clock label such as 18:30 for minutes since local midnight. */
export const clock = (minutes: number) => { const m = ((minutes % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0') }
/** Short zone label for display, e.g. Asia/Kolkata (UTC+05:30) at the given instant. */
export function zoneLabel(zone: string, ms: number) {
  const o = offsetMinutes(ms, zone), sign = o < 0 ? '−' : '+', a = Math.abs(o)
  return zone + ' (UTC' + sign + String(Math.floor(a / 60)).padStart(2, '0') + ':' + String(a % 60).padStart(2, '0') + ')'
}

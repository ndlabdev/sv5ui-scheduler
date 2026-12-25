import { CalendarDate } from '@internationalized/date'
import type { TimeZoneId, WeekDay } from '../types/range.types.js'
import { DAY_MS, steadyOffset } from '../core/time/offsets.js'
import { allOf, firstOf, type Properties, type ZoneComponent } from './components.js'
import { readParts, readWeekDay } from './rule-parts.js'
import { dateAt, dayNumber, gregorian, readMoment, readOffset, wallMs } from './values.js'

export interface ZoneDefinition {
    readonly offsetAt: (wall: number) => number
}

type Parts = ReadonlyMap<string, string>

interface YearlyRule {
    readonly month: number
    readonly monthDays: readonly number[]
    readonly weekDay: WeekDay | null
    readonly ordinal: number | null
    readonly clock: number
    readonly until: number
}

interface Observance {
    readonly start: number
    readonly from: number
    readonly to: number
    readonly extra: readonly number[]
    readonly rule: YearlyRule | null
}

const MAX_OBSERVANCES = 500
const DAYS_PER_WEEK = 7
const EPOCH_WEEK_DAY = 4
const MONTHS_PER_YEAR = 12
const NOON = DAY_MS / 2
const WEEKS_COMPARED = 52
const FIRST_COMPARED_YEAR = 2000
const LAST_COMPARED_YEAR = 2037
const UNDERSTOOD = ['FREQ', 'INTERVAL', 'BYMONTH', 'BYMONTHDAY', 'BYDAY', 'UNTIL', 'WKST']

export function readDefinition(zone: ZoneComponent): ZoneDefinition | null {
    if (zone.observances.length === 0 || zone.observances.length > MAX_OBSERVANCES) return null
    const observances: Observance[] = []
    for (const properties of zone.observances) {
        const observance = readObservance(properties)
        if (!observance) return null
        observances.push(observance)
    }
    observances.sort((a, b) => a.start - b.start)
    return { offsetAt: (wall) => offsetIn(observances, wall) }
}

function offsetIn(observances: readonly Observance[], wall: number): number {
    let latest = -Infinity
    let offset = observances[0].from
    for (const observance of observances) {
        if (observance.start > wall) break
        const onset = latestOnset(observance, wall)
        if (onset < latest) continue
        latest = onset
        offset = observance.to
    }
    return offset
}

function readObservance(properties: Properties): Observance | null {
    const valueOf = (name: string) => firstOf(properties, name)?.value ?? ''
    const start = readMoment(valueOf('DTSTART'))
    const from = readOffset(valueOf('TZOFFSETFROM'))
    const to = readOffset(valueOf('TZOFFSETTO'))
    if (!start || from === null || to === null) return null
    const startMs = start.kind === 'time' ? wallMs(start.wall) : dayNumber(start.date) * DAY_MS
    const written = valueOf('RRULE')
    const rule = written ? readYearlyRule(readParts(written), startMs, from) : null
    if (written && !rule) return null
    return { start: startMs, from, to, rule, extra: readExtra(properties) }
}

function readExtra(properties: Properties): number[] {
    return allOf(properties, 'RDATE')
        .flatMap(({ value }) => value.split(',').map(readMoment))
        .flatMap((moment) => (moment?.kind === 'time' ? [wallMs(moment.wall)] : []))
        .sort((a, b) => a - b)
}

function readYearlyRule(parts: Parts, start: number, from: number): YearlyRule | null {
    const { month: firstMonth, day: firstDay } = dateAt(start)
    const month = Number(parts.get('BYMONTH') ?? firstMonth)
    if (!isYearly(parts) || !isMonth(month)) return null
    const rule = {
        month,
        clock: start - Math.floor(start / DAY_MS) * DAY_MS,
        until: readUntil(parts.get('UNTIL'), from)
    }
    const monthDays = (parts.get('BYMONTHDAY') ?? '').split(',').filter(Boolean).map(Number)
    const written = parts.get('BYDAY')
    if (written === undefined) {
        const days = monthDays.length > 0 ? monthDays : [firstDay]
        return { ...rule, monthDays: days, weekDay: null, ordinal: null }
    }
    const weekDay = readWeekDay(written)
    return weekDay && { ...rule, monthDays, weekDay: weekDay.day, ordinal: weekDay.ordinal }
}

function isYearly(parts: Parts): boolean {
    if (parts.get('FREQ') !== 'YEARLY' || (parts.get('INTERVAL') ?? '1') !== '1') return false
    return [...parts.keys()].every((name) => UNDERSTOOD.includes(name))
}

function isMonth(month: number): boolean {
    return Number.isInteger(month) && month >= 1 && month <= MONTHS_PER_YEAR
}

function readUntil(value: string | undefined, from: number): number {
    const moment = value ? readMoment(value) : null
    if (!moment) return Infinity
    if (moment.kind === 'date') return (dayNumber(moment.date) + 1) * DAY_MS - 1
    return wallMs(moment.wall) + (moment.utc ? from : 0)
}

function latestOnset({ start, extra, rule }: Observance, wall: number): number {
    const listed = Math.max(start, lastAtOrBefore(extra, wall))
    if (!rule) return listed
    const limit = Math.min(wall, rule.until)
    const { year } = dateAt(limit)
    const onset = [year, year - 1].map((y) => onsetIn(rule, y)).find((ms) => ms <= limit)
    return Math.max(listed, onset ?? -Infinity)
}

function onsetIn({ month, monthDays, weekDay, ordinal, clock }: YearlyRule, year: number): number {
    const first = new CalendarDate(year, month, 1)
    const firstDay = dayNumber(first)
    const length = gregorian.getDaysInMonth(first)
    const lead = weekDayOfNumber(firstDay)
    for (let day = 1; day <= length; day++) {
        if (weekDay !== null && (lead + day - 1) % DAYS_PER_WEEK !== weekDay) continue
        if (ordinal !== null && !isNth(day, length, ordinal)) continue
        if (monthDays.length > 0 && !monthDays.some((d) => d === day || d === day - length - 1)) {
            continue
        }
        return (firstDay + day - 1) * DAY_MS + clock
    }
    return Infinity
}

function isNth(day: number, length: number, ordinal: number): boolean {
    if (ordinal > 0) return Math.ceil(day / DAYS_PER_WEEK) === ordinal
    return Math.floor((length - day) / DAYS_PER_WEEK) + 1 === -ordinal
}

function weekDayOfNumber(day: number): number {
    return (((day + EPOCH_WEEK_DAY) % DAYS_PER_WEEK) + DAYS_PER_WEEK) % DAYS_PER_WEEK
}

function lastAtOrBefore(sorted: readonly number[], value: number): number {
    let low = 0
    let high = sorted.length
    while (low < high) {
        const middle = (low + high) >> 1
        if (sorted[middle] <= value) low = middle + 1
        else high = middle
    }
    return low === 0 ? -Infinity : sorted[low - 1]
}

export function matchZone(
    { offsetAt }: ZoneDefinition,
    wall: number,
    candidates: readonly TimeZoneId[]
): TimeZoneId | null {
    const year = Math.min(Math.max(dateAt(wall).year, FIRST_COMPARED_YEAR), LAST_COMPARED_YEAR)
    const firstDay = dayNumber(new CalendarDate(year, 1, 1))
    const samples = Array.from({ length: WEEKS_COMPARED }, (_, week) => {
        const noon = (firstDay + week * DAYS_PER_WEEK) * DAY_MS + NOON
        const offset = offsetAt(noon)
        return { instant: noon - offset, offset }
    })
    const fits = (zone: TimeZoneId) =>
        samples.every(({ instant, offset }) => {
            const actual = steadyOffset(instant, instant, zone)
            return actual === null || actual === offset
        })
    return candidates.find(fits) ?? null
}

import { toZoned, type CalendarDate, type ZonedDateTime } from '@internationalized/date'
import type { WeekDay } from '../types/range.types.js'
import type {
    OrdinalWeekDay,
    RecurrenceFrequency,
    RecurrenceRule
} from '../types/recurrence.types.js'
import { endOfDay } from '../core/time/zone.js'
import { readParts, readWeekDay } from './rule-parts.js'
import { UnreadableError } from './unreadable.js'
import { readMoment } from './values.js'

type Parts = ReadonlyMap<string, string>

interface NumberList {
    readonly part: string
    readonly field: 'byMonth' | 'byWeekNo' | 'byYearDay' | 'byMonthDay' | 'bySetPos'
    readonly max: number
    readonly signed: boolean
}

const FREQUENCIES: ReadonlyMap<string, RecurrenceFrequency> = new Map([
    ['DAILY', 'daily'],
    ['WEEKLY', 'weekly'],
    ['MONTHLY', 'monthly'],
    ['YEARLY', 'yearly']
])
const SHORTER_THAN_A_DAY = ['SECONDLY', 'MINUTELY', 'HOURLY']
const NUMBER_LISTS: readonly NumberList[] = [
    { part: 'BYMONTH', field: 'byMonth', max: 12, signed: false },
    { part: 'BYWEEKNO', field: 'byWeekNo', max: 53, signed: true },
    { part: 'BYYEARDAY', field: 'byYearDay', max: 366, signed: true },
    { part: 'BYMONTHDAY', field: 'byMonthDay', max: 31, signed: true },
    { part: 'BYSETPOS', field: 'bySetPos', max: 366, signed: true }
]
const DEFAULTS: readonly (readonly [string, string])[] = [
    ['RSCALE', 'GREGORIAN'],
    ['SKIP', 'OMIT']
]
const MONDAY: WeekDay = 1
const UNSET = '-1'
const WHOLE_NUMBER = /^[+-]?\d{1,9}$/

export interface RuleContext {
    readonly start: ZonedDateTime
    readonly allDay: boolean
}

export function readRule(value: string, context: RuleContext): RecurrenceRule {
    const parts = readParts(value)
    const rule: RecurrenceRule = { freq: readFrequency(parts) }
    requireRepresentable(parts, context)
    const interval = readCount(parts, 'INTERVAL')
    const count = readCount(parts, 'COUNT')
    const until = parts.get('UNTIL')
    if (interval !== undefined && interval > 1) rule.interval = interval
    if (count !== undefined) rule.count = count
    else if (until) rule.until = readUntil(until, context)
    for (const list of NUMBER_LISTS) {
        const numbers = readNumbers(parts, list)
        if (numbers.length > 0) rule[list.field] = numbers
    }
    const byDay = readByDay(parts)
    if (byDay.length > 0) rule.byDay = byDay
    const weekStart = readWeekStart(parts, rule)
    if (weekStart !== undefined) rule.weekStart = weekStart
    return rule
}

function readFrequency(parts: Parts): RecurrenceFrequency {
    const name = parts.get('FREQ') ?? ''
    const freq = FREQUENCIES.get(name)
    if (freq) return freq
    const reason = SHORTER_THAN_A_DAY.includes(name) ? 'unsupported' : 'invalid'
    throw new UnreadableError(reason, `FREQ=${name}`)
}

function requireRepresentable(parts: Parts, { start, allDay }: RuleContext): void {
    const clock = allDay
        ? []
        : [
              ['BYHOUR', start.hour],
              ['BYMINUTE', start.minute],
              ['BYSECOND', start.second]
          ]
    for (const [part, usual] of [...clock, ...DEFAULTS]) {
        const value = parts.get(String(part))
        const same = typeof usual === 'number' ? Number(value) === usual : value === usual
        if (value && !same) throw new UnreadableError('unsupported', `${part}=${value}`)
    }
}

function readCount(parts: Parts, part: string): number | undefined {
    const value = parts.get(part)
    if (value === undefined || value === UNSET) return undefined
    if (!WHOLE_NUMBER.test(value) || Number(value) < 1) {
        throw new UnreadableError('invalid', `${part}=${value}`)
    }
    return Number(value)
}

function readUntil(value: string, { start, allDay }: RuleContext): ZonedDateTime {
    const moment = readMoment(value)
    if (!moment) throw new UnreadableError('invalid', `UNTIL=${value}`)
    const midnight = (date: CalendarDate) => toZoned(date, start.timeZone)
    if (moment.kind === 'date') {
        const day = midnight(moment.date)
        return allDay ? day : endOfDay(day).subtract({ seconds: 1 })
    }
    if (allDay) return midnight(moment.date)
    return toZoned(moment.wall, moment.utc ? 'UTC' : start.timeZone)
}

function readNumbers(parts: Parts, { part, max, signed }: NumberList): number[] {
    const values = listOf(parts, part)
    return values.map((value) => {
        const number = Number(value)
        const inRange = Math.abs(number) >= 1 && Math.abs(number) <= max && (signed || number > 0)
        if (!WHOLE_NUMBER.test(value) || !inRange) {
            throw new UnreadableError('invalid', `${part}=${parts.get(part)}`)
        }
        return number
    })
}

function readByDay(parts: Parts): Array<WeekDay | OrdinalWeekDay> {
    return listOf(parts, 'BYDAY').map((value) => {
        const read = readWeekDay(value)
        if (!read) throw new UnreadableError('invalid', `BYDAY=${parts.get('BYDAY')}`)
        const { day, ordinal } = read
        return ordinal === null ? day : { day, ordinal }
    })
}

function readWeekStart(parts: Parts, rule: RecurrenceRule): WeekDay | undefined {
    const named = readWeekDay(parts.get('WKST') ?? '')
    if (named) return named.day
    const matters = rule.freq === 'weekly' && ((rule.interval ?? 1) > 1 || rule.bySetPos)
    return matters ? MONDAY : undefined
}

function listOf(parts: Parts, part: string): string[] {
    return (parts.get(part) ?? '')
        .split(',')
        .map((value) => value.trim())
        .filter((value) => value !== '')
}

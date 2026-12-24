import { toTimeZone } from '@internationalized/date'
import type { SchedulerEvent } from '../types/event.types.js'
import type { WeekDay } from '../types/range.types.js'
import type { RecurrenceRule } from '../types/recurrence.types.js'
import { filtersOf } from '../core/recurrence/filters.js'
import { weekDayName } from './rule-parts.js'
import { writeDate, writeDateTime } from './values.js'

export function writeRule(
    { start, allDay }: SchedulerEvent,
    rule: RecurrenceRule,
    weekStartsOn: WeekDay
): string {
    const interval = Math.max(Math.floor(rule.interval ?? 1), 1)
    const { weekDays, ordinals, months, weeks, yearDays, monthDays, positions } = filtersOf(rule)
    const days = [
        ...(weekDays ?? []).map(weekDayName),
        ...ordinals.map(({ day, ordinal }) => `${ordinal}${weekDayName(day)}`)
    ]
    const parts: [string, string | number | null][] = [
        ['FREQ', rule.freq.toUpperCase()],
        ['INTERVAL', interval > 1 ? interval : null],
        ['COUNT', rule.count ?? null],
        ['UNTIL', writeUntil(rule, start.timeZone, allDay)],
        ['BYMONTH', listOf(months)],
        ['BYWEEKNO', listOf(weeks)],
        ['BYYEARDAY', listOf(yearDays)],
        ['BYMONTHDAY', listOf(monthDays)],
        ['BYDAY', listOf(days)],
        ['BYSETPOS', listOf(positions)],
        ['WKST', writeWeekStart(rule, interval, weekStartsOn)]
    ]
    return parts
        .filter(([, value]) => value !== null)
        .map(([name, value]) => `${name}=${value}`)
        .join(';')
}

function writeUntil({ until, count }: RecurrenceRule, zone: string, allDay = false): string | null {
    if (!until || count !== undefined) return null
    if (allDay) return writeDate(toTimeZone(until, zone))
    return `${writeDateTime(toTimeZone(until, 'UTC'))}Z`
}

function writeWeekStart(
    { freq, weekStart, bySetPos }: RecurrenceRule,
    interval: number,
    weekStartsOn: WeekDay
): string | null {
    if (weekStart !== undefined) return weekDayName(weekStart)
    const matters = freq === 'weekly' && (interval > 1 || bySetPos?.length)
    return matters ? weekDayName(weekStartsOn) : null
}

function listOf(values: readonly (string | number)[] | null): string | null {
    return values && values.length > 0 ? values.join(',') : null
}

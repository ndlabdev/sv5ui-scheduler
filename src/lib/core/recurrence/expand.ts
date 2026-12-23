import {
    toCalendarDate,
    toTimeZone,
    type CalendarDate,
    type ZonedDateTime
} from '@internationalized/date'
import type { SchedulerEvent } from '../../types/event.types.js'
import type { DateRange, TimeZoneId, WeekDay } from '../../types/range.types.js'
import type { RecurrenceRule } from '../../types/recurrence.types.js'
import { warnOnce } from '../utils/dev.js'
import { overlaps } from '../time/range.js'
import { isAfter, isBefore } from '../time/zone.js'
import { occurrenceDates } from './dates.js'

export interface ExpandOptions {
    readonly weekStartsOn: WeekDay
    readonly limit?: number
    readonly timeZone?: TimeZoneId
}

const DEFAULT_LIMIT = 1000

const UNSUPPORTED: readonly (keyof RecurrenceRule)[] = [
    'rDates',
    'bySetPos',
    'byMonthDay',
    'byMonth',
    'byWeekNo',
    'byYearDay'
]

export function unsupportedFields(rule: RecurrenceRule): string[] {
    const fields = UNSUPPORTED.filter((field) => rule[field] !== undefined).map(String)
    if (rule.byDay?.some((day) => typeof day !== 'number')) fields.push('byDay ordinals')
    return fields
}

export function expandSeries<T>(
    series: SchedulerEvent<T>,
    range: DateRange,
    options: ExpandOptions
): SchedulerEvent<T>[] {
    const rule = series.recurrence
    if (!rule) return overlaps(series, range) ? [series] : []
    warnUnsupported(series.id, rule)
    return occurrencesOf(series, rule, range, options)
}

function occurrencesOf<T>(
    series: SchedulerEvent<T>,
    rule: RecurrenceRule,
    range: DateRange,
    options: ExpandOptions
): SchedulerEvent<T>[] {
    const zone = options.timeZone ?? series.start.timeZone
    const limit = options.limit ?? DEFAULT_LIMIT

    const duration = wallDuration(series.start, series.end)
    const excluded = new Set((rule.exDates ?? []).map(instant))
    const horizon = horizonOf(series.start, range, duration.days)
    const occurrences: SchedulerEvent<T>[] = []

    for (const start of startsFrom(series.start, rule, options.weekStartsOn, horizon)) {
        if (occurrences.length >= limit || !isBefore(start, range.end)) break
        if (excluded.has(instant(start))) continue
        const end = shift(start, duration)
        if (isAfter(end, range.start)) {
            occurrences.push(occurrence(series, inZone(start, zone), inZone(end, zone)))
        }
    }
    return occurrences
}

function horizonOf(origin: ZonedDateTime, range: DateRange, durationDays: number): CalendarDate {
    return toCalendarDate(inZone(range.start, origin.timeZone)).subtract({ days: durationDays + 1 })
}

function* startsFrom(
    origin: ZonedDateTime,
    rule: RecurrenceRule,
    weekStartsOn: WeekDay,
    horizon: CalendarDate
): Generator<ZonedDateTime> {
    const first = toCalendarDate(origin)
    let counted = 0
    for (const date of occurrenceDates(first, rule, { weekStartsOn, horizon })) {
        counted += 1
        if (rule.count !== undefined && counted > rule.count) return
        if (date.compare(horizon) < 0) continue
        const start = origin.add({ days: date.compare(first) })
        if (rule.until && isAfter(start, rule.until)) return
        yield start
    }
}

function inZone(date: ZonedDateTime, timeZone: TimeZoneId): ZonedDateTime {
    return date.timeZone === timeZone ? date : toTimeZone(date, timeZone)
}

function wallDuration(start: ZonedDateTime, end: ZonedDateTime) {
    return {
        days: toCalendarDate(end).compare(toCalendarDate(start)),
        minutes: end.hour * 60 + end.minute - (start.hour * 60 + start.minute)
    }
}

function shift(date: ZonedDateTime, duration: { days: number; minutes: number }): ZonedDateTime {
    return date.add({ days: duration.days }).add({ minutes: duration.minutes })
}

function instant(date: ZonedDateTime): number {
    return date.toDate().getTime()
}

function occurrence<T>(
    series: SchedulerEvent<T>,
    start: ZonedDateTime,
    end: ZonedDateTime
): SchedulerEvent<T> {
    const rest = { ...series }
    delete rest.recurrence
    return {
        ...rest,
        id: `${series.id}@${start.toDate().toISOString()}`,
        seriesId: series.id,
        start,
        end,
        editable: false
    }
}

function warnUnsupported(id: string, rule: RecurrenceRule): void {
    const fields = unsupportedFields(rule)
    if (fields.length === 0) return
    warnOnce(
        `recurrence:${id}`,
        `Event "${id}" uses recurrence fields the built-in engine does not evaluate: ${fields.join(', ')}.`
    )
}

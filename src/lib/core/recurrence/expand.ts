import { toCalendar, toCalendarDate, toTimeZone, type CalendarDate } from '@internationalized/date'
import type { SchedulerEvent } from '../../types/event.types.js'
import type { DateRange, TimeZoneId, WeekDay } from '../../types/range.types.js'
import type { RecurrenceRule } from '../../types/recurrence.types.js'
import { warnOnce } from '../utils/dev.js'
import { overlaps } from '../time/range.js'
import { zonedAt } from '../time/offsets.js'
import { occurrenceDates } from './dates.js'
import { instant, spanResolver, type InstantSpan } from './spans.js'

export interface ExpandOptions {
    readonly weekStartsOn: WeekDay
    readonly limit?: number
    readonly timeZone?: TimeZoneId
}

export interface Occurrence<T = unknown> extends InstantSpan {
    readonly event: SchedulerEvent<T>
}

export const DEFAULT_LIMIT = 1000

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
): Occurrence<T>[] {
    const rule = series.recurrence
    if (!rule) {
        if (!overlaps(series, range)) return []
        return [{ event: series, startMs: instant(series.start), endMs: instant(series.end) }]
    }
    warnUnsupported(series.id, rule)
    return occurrencesOf(series, rule, range, options)
}

function occurrencesOf<T>(
    series: SchedulerEvent<T>,
    rule: RecurrenceRule,
    range: DateRange,
    options: ExpandOptions
): Occurrence<T>[] {
    const zone = options.timeZone ?? series.start.timeZone
    const limit = options.limit ?? DEFAULT_LIMIT
    const bounds = { startMs: instant(range.start), endMs: instant(range.end) }
    const excluded = new Set((rule.exDates ?? []).map(instant))
    const occurrenceAt = occurrenceFactory(series, zone)
    const occurrences: Occurrence<T>[] = []

    for (const span of spansFrom(series, rule, options.weekStartsOn, range)) {
        if (occurrences.length >= limit || span.startMs >= bounds.endMs) break
        if (excluded.has(span.startMs)) continue
        if (span.endMs > bounds.startMs) occurrences.push({ ...span, event: occurrenceAt(span) })
    }
    return occurrences
}

function horizonOf(series: DateRange, range: DateRange): CalendarDate {
    const covered = toCalendarDate(series.end).compare(toCalendarDate(series.start))
    const first = toCalendarDate(toTimeZone(range.start, series.start.timeZone))
    return first.subtract({ days: covered + 1 })
}

function* spansFrom(
    series: DateRange,
    rule: RecurrenceRule,
    weekStartsOn: WeekDay,
    range: DateRange
): Generator<InstantSpan> {
    const first = toCalendarDate(series.start)
    const horizon = horizonOf(series, range)
    const skipped = horizon.compare(first)
    const spanAfter = spanResolver(series)
    const untilMs = rule.until ? instant(rule.until) : Infinity
    let counted = 0
    for (const date of occurrenceDates(first, rule, { weekStartsOn, horizon })) {
        counted += 1
        if (rule.count !== undefined && counted > rule.count) return
        const days = date.compare(first)
        if (days < skipped) continue
        const span = spanAfter(days)
        if (span.startMs > untilMs) return
        yield span
    }
}

function occurrenceFactory<T>(
    series: SchedulerEvent<T>,
    timeZone: TimeZoneId
): (span: InstantSpan) => SchedulerEvent<T> {
    const { calendar } = series.start
    const shared = { ...series, seriesId: series.id, editable: false }
    delete shared.recurrence
    return ({ startMs, endMs }) => ({
        ...shared,
        id: `${series.id}@${new Date(startMs).toISOString()}`,
        start: toCalendar(zonedAt(startMs, timeZone), calendar),
        end: toCalendar(zonedAt(endMs, timeZone), calendar)
    })
}

function warnUnsupported(id: string, rule: RecurrenceRule): void {
    const fields = unsupportedFields(rule)
    if (fields.length === 0) return
    warnOnce(
        `recurrence:${id}`,
        `Event "${id}" uses recurrence fields the built-in engine does not evaluate: ${fields.join(', ')}.`
    )
}

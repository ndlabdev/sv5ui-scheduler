import {
    toCalendar,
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
import { zonedAt } from '../time/offsets.js'
import { occurrenceDates } from './dates.js'
import { unsupportedFields } from './filters.js'
import { instant, spanAt, spanResolver, type InstantSpan } from './spans.js'

export interface ExpandOptions {
    readonly weekStartsOn: WeekDay
    readonly limit?: number
    readonly timeZone?: TimeZoneId
    readonly editable?: boolean
}

export interface Occurrence<T = unknown> extends InstantSpan {
    readonly event: SchedulerEvent<T>
}

export const DEFAULT_LIMIT = 1000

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
    const occurrenceAt = occurrenceFactory(series, zone, options.editable)
    const isShown = ({ startMs, endMs }: InstantSpan) =>
        startMs < bounds.endMs && endMs > bounds.startMs && !excluded.has(startMs)
    const spans: InstantSpan[] = []

    for (const span of spansFrom(series, rule, options.weekStartsOn, range)) {
        if (spans.length >= limit || span.startMs >= bounds.endMs) break
        if (isShown(span)) spans.push(span)
    }
    return withExtraDates(spans, series, rule)
        .filter(isShown)
        .slice(0, limit)
        .map((span) => ({ ...span, event: occurrenceAt(span) }))
}

function withExtraDates(
    spans: InstantSpan[],
    series: DateRange,
    { rDates = [] }: RecurrenceRule
): InstantSpan[] {
    if (rDates.length === 0) return spans
    const extra = rDates.map((date) => spanAt(series, date))
    const byStart = new Map([...extra, ...spans].map((span) => [span.startMs, span]))
    return [...byStart.values()].sort((a, b) => a.startMs - b.startMs)
}

export function occurrenceId(seriesId: string, startMs: number): string {
    return `${seriesId}@${new Date(startMs).toISOString()}`
}

export interface RulePosition {
    readonly before: number
    readonly matches: boolean
}

export function positionInRule(
    series: SchedulerEvent,
    start: ZonedDateTime,
    weekStartsOn: WeekDay
): RulePosition {
    const target = instant(start)
    const range = { start: series.start, end: start.add({ days: 1 }) }
    let before = 0
    if (!series.recurrence) return { before, matches: false }
    for (const { startMs } of spansFrom(series, series.recurrence, weekStartsOn, range)) {
        if (startMs >= target) return { before, matches: startMs === target }
        before += 1
    }
    return { before, matches: false }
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
    const last = toCalendarDate(toTimeZone(range.end, series.start.timeZone))
    const skipped = horizon.compare(first)
    const spanAfter = spanResolver(series)
    const untilMs = rule.until ? instant(rule.until) : Infinity
    let counted = 0
    for (const date of occurrenceDates(first, rule, { weekStartsOn, horizon, last })) {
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
    timeZone: TimeZoneId,
    editable = false
): (span: InstantSpan) => SchedulerEvent<T> {
    const { calendar } = series.start
    const shared = { ...series, seriesId: series.id }
    if (!editable) shared.editable = false
    delete shared.recurrence
    return ({ startMs, endMs }) => ({
        ...shared,
        id: occurrenceId(series.id, startMs),
        start: toCalendar(zonedAt(startMs, timeZone), calendar),
        end: toCalendar(zonedAt(endMs, timeZone), calendar)
    })
}

function warnUnsupported(id: string, rule: RecurrenceRule): void {
    const fields = unsupportedFields(rule)
    if (fields.length === 0) return
    warnOnce(
        `recurrence:${id}`,
        `Event "${id}" uses recurrence fields that a ${rule.freq} rule does not allow, so they are ignored: ${fields.join(', ')}.`
    )
}

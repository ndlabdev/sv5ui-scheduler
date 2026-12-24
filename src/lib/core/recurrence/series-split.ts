import { toTimeZone, type ZonedDateTime } from '@internationalized/date'
import type { SchedulerEvent } from '../../types/event.types.js'
import type { WeekDay } from '../../types/range.types.js'
import type { RecurrenceRule } from '../../types/recurrence.types.js'
import { isBefore } from '../time/zone.js'
import { positionInRule } from './expand.js'
import { shift, wallDuration } from './spans.js'

export interface SplitSeries<T = unknown> {
    readonly head: SchedulerEvent<T>
    readonly tail: SchedulerEvent<T> | null
}

export function splitSeries<T>(
    series: SchedulerEvent<T>,
    at: ZonedDateTime,
    weekStartsOn: WeekDay
): SplitSeries<T> | null {
    const rule = series.recurrence
    if (!rule) return null
    const { before, matches } = positionInRule(series, at, weekStartsOn)
    const isEarlier = (date: ZonedDateTime) => isBefore(date, at)
    if (before === 0 && !rule.rDates?.some(isEarlier)) return null

    const start = toTimeZone(at, series.start.timeZone)
    const startsOnTime = start.hour === series.start.hour && start.minute === series.start.minute
    const head = { ...series, recurrence: ruleBefore(rule, start, before) }
    if (!matches || !startsOnTime) return { head, tail: null }
    return {
        head,
        tail: {
            ...series,
            start,
            end: shift(start, wallDuration(series.start, series.end)),
            recurrence: ruleFrom(rule, before, (date) => !isEarlier(date))
        }
    }
}

function ruleBefore(rule: RecurrenceRule, at: ZonedDateTime, before: number): RecurrenceRule {
    const { count, until, ...rest } = withDates(rule, (date) => isBefore(date, at))
    if (count !== undefined && before > 0) return { ...rest, count: Math.min(count, before) }
    const last = at.subtract({ seconds: 1 })
    return { ...rest, until: until && isBefore(until, last) ? until : last }
}

function ruleFrom(
    rule: RecurrenceRule,
    before: number,
    keeps: (date: ZonedDateTime) => boolean
): RecurrenceRule {
    const kept = withDates(rule, keeps)
    return rule.count === undefined ? kept : { ...kept, count: rule.count - before }
}

function withDates(rule: RecurrenceRule, keeps: (date: ZonedDateTime) => boolean): RecurrenceRule {
    const { exDates, rDates, ...rest } = rule
    const kept: RecurrenceRule = { ...rest }
    const excluded = exDates?.filter(keeps)
    const added = rDates?.filter(keeps)
    if (excluded?.length) kept.exDates = excluded
    if (added?.length) kept.rDates = added
    return kept
}

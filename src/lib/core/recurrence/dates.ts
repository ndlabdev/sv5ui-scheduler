import type { CalendarDate } from '@internationalized/date'
import type { WeekDay } from '../../types/range.types.js'
import type { RecurrenceRule } from '../../types/recurrence.types.js'
import { weekDayOf } from '../time/week.js'

export interface DateOptions {
    readonly weekStartsOn: WeekDay
    readonly horizon: CalendarDate
}

interface Walk {
    readonly origin: CalendarDate
    readonly interval: number
    readonly weekDays: readonly WeekDay[] | null
    readonly weekStartsOn: WeekDay
    readonly unitsToSkip: (units: number) => number
    readonly horizon: CalendarDate
}

const DAYS_PER_WEEK = 7
const MONTHS_PER_YEAR = 12

const WALKS: Record<RecurrenceRule['freq'], (walk: Walk) => Generator<CalendarDate>> = {
    daily,
    weekly,
    monthly,
    yearly
}

export function occurrenceDates(
    origin: CalendarDate,
    rule: RecurrenceRule,
    options: DateOptions
): Generator<CalendarDate> {
    const interval = Math.max(Math.floor(rule.interval ?? 1), 1)
    const counts = rule.count !== undefined
    return WALKS[rule.freq]({
        origin,
        interval,
        weekDays: plainWeekDays(rule.byDay),
        weekStartsOn: rule.weekStart ?? options.weekStartsOn,
        unitsToSkip: (units) =>
            counts ? 0 : Math.max(Math.floor((units - 1) / interval), 0) * interval,
        horizon: options.horizon
    })
}

function* daily({ origin, interval, weekDays, unitsToSkip, horizon }: Walk) {
    if (weekDays && !landsOn(weekDays, origin, interval)) return
    const { calendar } = origin
    const first = calendar.toJulianDay(origin)
    for (let days = unitsToSkip(horizon.compare(origin)); ; days += interval) {
        const date = calendar.fromJulianDay(first + days)
        if (!weekDays || weekDays.includes(weekDayOf(date))) yield date
    }
}

function* weekly({ origin, interval, weekDays, weekStartsOn, unitsToSkip, horizon }: Walk) {
    const offsets = (weekDays ?? [weekDayOf(origin)])
        .map((day) => daysAfter(weekStartsOn, day))
        .sort((a, b) => a - b)
    const firstWeek = origin.subtract({ days: daysAfter(weekStartsOn, weekDayOf(origin)) })
    const elapsed = Math.floor(horizon.compare(firstWeek) / DAYS_PER_WEEK)
    for (let weeks = unitsToSkip(elapsed); ; weeks += interval) {
        for (const offset of offsets) {
            const date = firstWeek.add({ days: weeks * DAYS_PER_WEEK + offset })
            if (date.compare(origin) >= 0) yield date
        }
    }
}

function* monthly({ origin, interval, weekDays, unitsToSkip, horizon }: Walk) {
    const elapsed = (horizon.year - origin.year) * MONTHS_PER_YEAR + horizon.month - origin.month
    for (let months = unitsToSkip(elapsed); ; months += interval) {
        if (weekDays) {
            const first = origin.set({ day: 1 }).add({ months })
            yield* weekDaysWithin(first, first.calendar.getDaysInMonth(first), weekDays, origin)
            continue
        }
        const date = origin.add({ months })
        if (date.day === origin.day) yield date
    }
}

function* yearly({ origin, interval, weekDays, unitsToSkip, horizon }: Walk) {
    for (let years = unitsToSkip(horizon.year - origin.year); ; years += interval) {
        if (weekDays) {
            const first = origin.set({ month: 1, day: 1 }).add({ years })
            const length = first.add({ years: 1 }).compare(first)
            yield* weekDaysWithin(first, length, weekDays, origin)
            continue
        }
        const date = origin.add({ years })
        if (date.day === origin.day) yield date
    }
}

function* weekDaysWithin(
    first: CalendarDate,
    length: number,
    weekDays: readonly WeekDay[],
    origin: CalendarDate
): Generator<CalendarDate> {
    const lead = weekDayOf(first)
    for (let days = 0; days < length; days++) {
        if (!weekDays.some((day) => day === (lead + days) % DAYS_PER_WEEK)) continue
        const date = first.add({ days })
        if (date.compare(origin) >= 0) yield date
    }
}

function landsOn(weekDays: readonly WeekDay[], origin: CalendarDate, interval: number): boolean {
    const lead = weekDayOf(origin)
    return Array.from(
        { length: DAYS_PER_WEEK },
        (_, step) => (lead + step * interval) % DAYS_PER_WEEK
    ).some((day) => weekDays.some((weekDay) => weekDay === day))
}

function daysAfter(weekStartsOn: WeekDay, day: WeekDay): number {
    return (day - weekStartsOn + DAYS_PER_WEEK) % DAYS_PER_WEEK
}

function plainWeekDays(byDay: RecurrenceRule['byDay']): WeekDay[] | null {
    const days = (byDay ?? []).filter((day): day is WeekDay => typeof day === 'number')
    return days.length > 0 ? [...new Set(days)] : null
}

import type { CalendarDate } from '@internationalized/date'
import type { WeekDay } from '../../types/range.types.js'
import type { RecurrenceRule } from '../../types/recurrence.types.js'
import { weekDayOf } from '../time/week.js'
import { datesIn, daysInYear, filtersOf, type DateFilters, type Period } from './filters.js'

export interface DateOptions {
    readonly weekStartsOn: WeekDay
    readonly horizon: CalendarDate
    readonly last: CalendarDate
}

interface Walk {
    readonly elapsed: (date: CalendarDate) => number
    readonly periodAt: (units: number) => Period
    readonly filters: DateFilters
}

interface WalkInput {
    readonly origin: CalendarDate
    readonly filters: DateFilters
    readonly weekStartsOn: WeekDay
    readonly firstWeekDay: WeekDay
}

const DAYS_PER_WEEK = 7
const MONTHS_PER_YEAR = 12
const MONDAY = 1
const DAY_IN_FIRST_WEEK = 4

const WALKS: Record<RecurrenceRule['freq'], (input: WalkInput) => Walk> = {
    daily,
    weekly,
    monthly,
    yearly
}

export function* occurrenceDates(
    origin: CalendarDate,
    rule: RecurrenceRule,
    { weekStartsOn, horizon, last }: DateOptions
): Generator<CalendarDate> {
    const interval = Math.max(Math.floor(rule.interval ?? 1), 1)
    const { elapsed, periodAt, filters } = WALKS[rule.freq]({
        origin,
        filters: filtersOf(rule),
        weekStartsOn: rule.weekStart ?? weekStartsOn,
        firstWeekDay: rule.weekStart ?? MONDAY
    })
    const skipped = Math.max(Math.floor((elapsed(horizon) - 1) / interval), 0) * interval
    const end = elapsed(last) + 1
    for (let units = rule.count === undefined ? skipped : 0; units <= end; units += interval) {
        for (const date of datesIn(periodAt(units), filters)) {
            if (date.compare(origin) >= 0) yield date
        }
    }
}

function daily({ origin, filters }: WalkInput): Walk {
    const { calendar } = origin
    const first = calendar.toJulianDay(origin)
    return {
        filters,
        elapsed: (date) => date.compare(origin),
        periodAt: (days) => ({ first: calendar.fromJulianDay(first + days), length: 1 })
    }
}

function weekly({ origin, filters, weekStartsOn }: WalkInput): Walk {
    const firstWeek = weekStart(origin, weekStartsOn)
    return {
        filters: { ...filters, weekDays: filters.weekDays ?? [weekDayOf(origin)] },
        elapsed: (date) => Math.floor(date.compare(firstWeek) / DAYS_PER_WEEK),
        periodAt: (weeks) => ({
            first: firstWeek.add({ days: weeks * DAYS_PER_WEEK }),
            length: DAYS_PER_WEEK
        })
    }
}

function monthly({ origin, filters }: WalkInput): Walk {
    const elapsed = (date: CalendarDate) =>
        (date.year - origin.year) * MONTHS_PER_YEAR + date.month - origin.month
    if (!filters.weekDays && !filters.monthDays) {
        return { filters, elapsed, periodAt: (months) => sameDay(origin, origin.add({ months })) }
    }
    const firstMonth = origin.set({ day: 1 })
    return {
        filters,
        elapsed,
        periodAt: (months) => {
            const first = firstMonth.add({ months })
            return { first, length: first.calendar.getDaysInMonth(first) }
        }
    }
}

function yearly(input: WalkInput): Walk {
    const { origin, filters } = input
    if (filters.weeks) return byWeekYear(input)
    const elapsed = (date: CalendarDate) => date.year - origin.year
    const { months, yearDays, monthDays, weekDays } = filters
    const picksDays = Boolean(yearDays || monthDays || weekDays)
    if (!picksDays && !months) {
        return { filters, elapsed, periodAt: (years) => sameDay(origin, origin.add({ years })) }
    }
    const firstYear = origin.set({ month: 1, day: 1 })
    return {
        filters: picksDays ? filters : { ...filters, monthDays: [origin.day] },
        elapsed,
        periodAt: (years) => {
            const first = firstYear.add({ years })
            return { first, length: daysInYear(first) }
        }
    }
}

function byWeekYear({ origin, filters, firstWeekDay }: WalkInput): Walk {
    const { yearDays, monthDays, weekDays } = filters
    const picksDays = Boolean(yearDays || monthDays || weekDays)
    const startOfYear = origin.set({ month: 1, day: DAY_IN_FIRST_WEEK })
    const firstWeekOf = (years: number) => weekStart(startOfYear.add({ years }), firstWeekDay)
    const shift =
        origin.compare(firstWeekOf(0)) < 0 ? -1 : origin.compare(firstWeekOf(1)) < 0 ? 0 : 1
    return {
        filters: picksDays ? filters : { ...filters, weekDays: [weekDayOf(origin)] },
        elapsed: (date) => date.year - origin.year - shift,
        periodAt: (years) => {
            const first = firstWeekOf(years + shift)
            return { first, length: firstWeekOf(years + shift + 1).compare(first) }
        }
    }
}

function sameDay(origin: CalendarDate, date: CalendarDate): Period {
    return { first: date, length: date.day === origin.day ? 1 : 0 }
}

function weekStart(date: CalendarDate, weekStartsOn: WeekDay): CalendarDate {
    const lead = (weekDayOf(date) - weekStartsOn + DAYS_PER_WEEK) % DAYS_PER_WEEK
    return date.subtract({ days: lead })
}

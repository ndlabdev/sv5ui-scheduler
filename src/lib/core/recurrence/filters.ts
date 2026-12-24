import type { CalendarDate } from '@internationalized/date'
import type { WeekDay } from '../../types/range.types.js'
import type { OrdinalWeekDay, RecurrenceRule } from '../../types/recurrence.types.js'
import { weekDayOf } from '../time/week.js'

type NumberField = 'byMonth' | 'byWeekNo' | 'byYearDay' | 'byMonthDay'

export interface DateFilters {
    readonly weekDays: readonly WeekDay[] | null
    readonly ordinals: readonly OrdinalWeekDay[]
    readonly ordinalsPerYear: boolean
    readonly months: readonly number[] | null
    readonly weeks: readonly number[] | null
    readonly yearDays: readonly number[] | null
    readonly monthDays: readonly number[] | null
    readonly positions: readonly number[] | null
}

export interface Period {
    readonly first: CalendarDate
    readonly length: number
}

interface Place {
    readonly position: number
    readonly size: number
}

const DAYS_PER_WEEK = 7

const IGNORED: Record<RecurrenceRule['freq'], readonly NumberField[]> = {
    daily: ['byWeekNo', 'byYearDay'],
    weekly: ['byMonthDay', 'byWeekNo', 'byYearDay'],
    monthly: ['byWeekNo', 'byYearDay'],
    yearly: []
}

export function unsupportedFields(rule: RecurrenceRule): string[] {
    const fields: string[] = IGNORED[rule.freq].filter((field) => rule[field]?.length)
    const hasOrdinals = rule.byDay?.some((day) => typeof day !== 'number')
    if (hasOrdinals && !readsOrdinals(rule)) fields.push('byDay ordinals')
    return fields
}

export function filtersOf(rule: RecurrenceRule): DateFilters {
    const byDay = rule.byDay ?? []
    const weekDays = byDay.filter((day) => typeof day === 'number')
    const ordinals = readsOrdinals(rule) ? byDay.filter((day) => typeof day !== 'number') : []
    const months = valuesOf(rule, 'byMonth')
    return {
        weekDays: weekDays.length + ordinals.length > 0 ? weekDays : null,
        ordinals,
        ordinalsPerYear: rule.freq === 'yearly' && !months,
        months,
        weeks: valuesOf(rule, 'byWeekNo'),
        yearDays: valuesOf(rule, 'byYearDay'),
        monthDays: valuesOf(rule, 'byMonthDay'),
        positions: rule.bySetPos?.length ? rule.bySetPos : null
    }
}

export function datesIn({ first, length }: Period, filters: DateFilters): CalendarDate[] {
    const { calendar } = first
    const firstDay = calendar.toJulianDay(first)
    const lead = weekDayOf(first)
    const wanted = wantedWeekDays(filters)
    const dates: CalendarDate[] = []
    for (let day = 0; day < length; day++) {
        if (wanted && !wanted.has((lead + day) % DAYS_PER_WEEK)) continue
        if (!matches(filters.weeks, placeOf(day, length))) continue
        const date = calendar.fromJulianDay(firstDay + day)
        if (filters.months && !filters.months.includes(date.month)) {
            day += calendar.getDaysInMonth(date) - date.day
            continue
        }
        if (matchesDate(date, filters)) dates.push(date)
    }
    return atPositions(dates, filters.positions)
}

function readsOrdinals({ freq, byWeekNo }: RecurrenceRule): boolean {
    return freq === 'monthly' || (freq === 'yearly' && !byWeekNo?.length)
}

function valuesOf(rule: RecurrenceRule, field: NumberField): readonly number[] | null {
    return rule[field]?.length && !IGNORED[rule.freq].includes(field) ? rule[field] : null
}

function wantedWeekDays({ weekDays, ordinals }: DateFilters): ReadonlySet<number> | null {
    return weekDays && new Set([...weekDays, ...ordinals.map(({ day }) => day)])
}

function matchesDate(date: CalendarDate, filters: DateFilters): boolean {
    return (
        (!filters.monthDays || matches(filters.monthDays, inMonth(date))) &&
        (!filters.yearDays || matches(filters.yearDays, inYear(date))) &&
        matchesWeekDay(date, filters)
    )
}

function matchesWeekDay(
    date: CalendarDate,
    { weekDays, ordinals, ordinalsPerYear }: DateFilters
): boolean {
    if (!weekDays || ordinals.length === 0) return true
    const weekDay = weekDayOf(date)
    if (weekDays.includes(weekDay)) return true
    const { position, size } = ordinalsPerYear ? inYear(date) : inMonth(date)
    const nth = placeOf(position - 1, size)
    return ordinals.some(({ day, ordinal }) => day === weekDay && matches([ordinal], nth))
}

function atPositions(dates: CalendarDate[], positions: readonly number[] | null): CalendarDate[] {
    if (!positions) return dates
    const size = dates.length
    return dates.filter((_, index) => matches(positions, { position: index + 1, size }))
}

function inMonth(date: CalendarDate): Place {
    return { position: date.day, size: date.calendar.getDaysInMonth(date) }
}

function inYear(date: CalendarDate): Place {
    const position = date.compare(date.set({ month: 1, day: 1 })) + 1
    return { position, size: daysInYear(date) }
}

export function daysInYear(date: CalendarDate): number {
    const first = date.set({ month: 1, day: 1 })
    return first.add({ years: 1 }).compare(first)
}

function placeOf(day: number, days: number): Place {
    const position = Math.floor(day / DAYS_PER_WEEK) + 1
    return { position, size: position + Math.floor((days - 1 - day) / DAYS_PER_WEEK) }
}

function matches(values: readonly number[] | null, { position, size }: Place): boolean {
    return !values || values.includes(position) || values.includes(position - size - 1)
}

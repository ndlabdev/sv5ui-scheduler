import {
    toCalendarDate,
    toCalendarDateTime,
    toTimeZone,
    toZoned,
    type CalendarDateTime,
    type ZonedDateTime
} from '@internationalized/date'
import type { SchedulerEvent } from '../../types/event.types.js'
import type { WeekDay } from '../../types/range.types.js'
import type { RecurrenceRule } from '../../types/recurrence.types.js'
import { weekDayOf } from '../time/week.js'
import { instant, shift, wallDuration } from './spans.js'

export interface OccurrenceMove<T = unknown> {
    readonly from: SchedulerEvent<T>
    readonly to: SchedulerEvent<T>
}

export interface MovedSeries<T = unknown> {
    readonly series: SchedulerEvent<T>
    readonly move: (date: ZonedDateTime) => ZonedDateTime
}

interface WallShift {
    readonly days: number
    readonly milliseconds: number
}

interface DayPlan {
    readonly byDay: RecurrenceRule['byDay']
    readonly movesDay: (weekDay: WeekDay) => boolean
}

const DAYS_PER_WEEK = 7
const DAY_NAMING_FIELDS = ['byMonth', 'byMonthDay', 'byYearDay', 'byWeekNo', 'bySetPos'] as const
const KEPT_FIELDS: readonly string[] = [
    'id',
    'start',
    'end',
    'seriesId',
    'originalStart',
    'recurrence'
]

export function moveSeries<T>(
    series: SchedulerEvent<T>,
    change: OccurrenceMove<T>,
    weekStartsOn: WeekDay
): MovedSeries<T> | null {
    const { timeZone } = series.start
    const from = toTimeZone(change.from.start, timeZone)
    const to = toTimeZone(change.to.start, timeZone)
    const by = wallShift(from, to)
    const rule = series.recurrence ?? change.to.recurrence
    if (!rule) return null
    const plan = change.to.recurrence
        ? { byDay: undefined, movesDay: () => true }
        : dayPlan(rule, { weekDay: weekDayOf(from), days: by.days }, weekStartsOn)
    if (!plan) return null

    const isMoved = by.days !== 0 || by.milliseconds !== 0
    const move = (date: ZonedDateTime) => {
        if (!isMoved) return date
        const wall = nominalWall(date, series.start)
        const days = plan.movesDay(weekDayOf(toCalendarDate(wall))) ? by.days : 0
        return toZoned(wall.add({ days, milliseconds: by.milliseconds }), timeZone)
    }
    const start = move(series.start)
    const moved: SchedulerEvent<T> = {
        ...series,
        ...changedFields(change),
        start,
        end: shift(start, durationOf(series, change))
    }
    const movesSomeDays = plan.byDay !== undefined && plan.byDay.length > 1
    const reaches = (until: ZonedDateTime) => {
        if (!isMoved) return until
        const days = movesSomeDays ? Math.max(by.days, 0) : by.days
        const wall = toCalendarDateTime(toTimeZone(until, timeZone))
        return toZoned(wall.add({ days, milliseconds: by.milliseconds }), timeZone)
    }
    moved.recurrence = change.to.recurrence ?? movedRule(rule, plan, { move, reaches })
    return { series: moved, move }
}

function wallShift(from: ZonedDateTime, to: ZonedDateTime): WallShift {
    return {
        days: toCalendarDate(to).compare(toCalendarDate(from)),
        milliseconds: clockTime(to) - clockTime(from)
    }
}

function clockTime(date: ZonedDateTime): number {
    return ((date.hour * 60 + date.minute) * 60 + date.second) * 1000 + date.millisecond
}

function nominalWall(date: ZonedDateTime, start: ZonedDateTime): CalendarDateTime {
    const wall = toCalendarDateTime(toTimeZone(date, start.timeZone))
    const { hour, minute, second, millisecond } = start
    const nominal = wall.set({ hour, minute, second, millisecond })
    return instant(toZoned(nominal, start.timeZone)) === instant(date) ? nominal : wall
}

function durationOf<T>(series: SchedulerEvent<T>, { from, to }: OccurrenceMove<T>) {
    const { timeZone } = series.start
    const lengthOf = ({ start, end }: SchedulerEvent<T>) =>
        wallDuration(toTimeZone(start, timeZone), toTimeZone(end, timeZone))
    const before = lengthOf(from)
    const after = lengthOf(to)
    const isKept = before.days === after.days && before.minutes === after.minutes
    return isKept ? lengthOf(series) : after
}

function changedFields<T>({ from, to }: OccurrenceMove<T>): Partial<SchedulerEvent<T>> {
    const before = new Map(Object.entries(from))
    const after = new Map(Object.entries(to))
    const keys = new Set([...before.keys(), ...after.keys()])
    const changed = [...keys].filter(
        (key) => !KEPT_FIELDS.includes(key) && before.get(key) !== after.get(key)
    )
    return Object.fromEntries(changed.map((key) => [key, after.get(key)]))
}

function dayPlan(
    rule: RecurrenceRule,
    { weekDay, days }: { weekDay: WeekDay; days: number },
    weekStartsOn: WeekDay
): DayPlan | null {
    if (days === 0) return { byDay: rule.byDay, movesDay: () => true }
    if (DAY_NAMING_FIELDS.some((field) => rule[field]?.length)) return null
    if (!rule.byDay?.length) return { byDay: rule.byDay, movesDay: () => true }

    const named = rule.byDay.filter((day) => typeof day === 'number')
    const isPlainWeekly = rule.freq === 'weekly' && named.length === rule.byDay.length
    if (!isPlainWeekly || !named.includes(weekDay)) return null
    return weekDayPlan(named, { weekDay, days }, rule.weekStart ?? weekStartsOn)
}

function weekDayPlan(
    named: readonly WeekDay[],
    { weekDay, days }: { weekDay: WeekDay; days: number },
    weekStart: WeekDay
): DayPlan | null {
    const target = weekDayAfter(weekDay, days)
    if (named.length === 1) return { byDay: [target], movesDay: () => true }

    const place = (day: WeekDay) => (day - weekStart + DAYS_PER_WEEK) % DAYS_PER_WEEK
    const staysInWeek = place(weekDay) + days === place(target)
    if (!staysInWeek || named.includes(target)) return null
    return {
        byDay: named.map((day) => (day === weekDay ? target : day)),
        movesDay: (day) => day === weekDay
    }
}

const WEEK_DAYS: readonly WeekDay[] = [0, 1, 2, 3, 4, 5, 6]

function weekDayAfter(weekDay: WeekDay, days: number): WeekDay {
    return WEEK_DAYS[(((weekDay + days) % DAYS_PER_WEEK) + DAYS_PER_WEEK) % DAYS_PER_WEEK]
}

interface DateMoves {
    readonly move: (date: ZonedDateTime) => ZonedDateTime
    readonly reaches: (until: ZonedDateTime) => ZonedDateTime
}

function movedRule(
    rule: RecurrenceRule,
    { byDay }: DayPlan,
    { move, reaches }: DateMoves
): RecurrenceRule {
    const moved: RecurrenceRule = { ...rule }
    if (byDay) moved.byDay = byDay
    if (rule.until) moved.until = reaches(rule.until)
    if (rule.exDates) moved.exDates = rule.exDates.map(move)
    if (rule.rDates) moved.rDates = rule.rDates.map(move)
    return moved
}

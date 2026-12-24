import type { ZonedDateTime } from '@internationalized/date'
import type { SchedulerEvent } from '../../types/event.types.js'
import type { TimeScale } from '../../types/layout.types.js'
import { endOfDay } from '../time/zone.js'

const MINUTES_PER_HOUR = 60
const MINUTES_PER_DAY = 1440
const DAY_WIDTH = 48
const HOUR_SLOT_WIDTH = 48
const SHORT_SLOT_WIDTH = 24
const MIN_EVENT_WIDTH = 20

export type TimelineUnit = 'slot' | 'day'

export interface AxisSpan {
    readonly from: number
    readonly to: number
    readonly continuesBefore: boolean
    readonly continuesAfter: boolean
}

export interface TimelineAxis {
    readonly dayCount: number
    readonly minWidth: number
    readonly length: number
    readonly shortest: number
    place: (event: Pick<SchedulerEvent, 'start' | 'end' | 'allDay'>) => AxisSpan | null
}

interface AxisPoint {
    readonly offset: number
    readonly shown: boolean
}

interface DayBounds {
    readonly starts: readonly number[]
    readonly ends: readonly number[]
    readonly firstMinute: number
    readonly lastMinute: number
}

export function createTimelineAxis(
    days: readonly ZonedDateTime[],
    scale: TimeScale,
    unit: TimelineUnit
): TimelineAxis {
    const wholeDays = unit === 'day'
    const firstMinute = wholeDays ? 0 : scale.startHour * MINUTES_PER_HOUR
    const lastMinute = wholeDays ? MINUTES_PER_DAY : scale.endHour * MINUTES_PER_HOUR
    const minutesPerDay = lastMinute - firstMinute
    const dayWidth = wholeDays ? DAY_WIDTH : (minutesPerDay / scale.slotMinutes) * slotWidth(scale)
    const bounds: DayBounds = {
        starts: days.map(toMs),
        ends: days.map((day) => toMs(endOfDay(day))),
        firstMinute,
        lastMinute
    }
    const length = days.length * minutesPerDay
    return {
        dayCount: days.length,
        minWidth: days.length * dayWidth,
        length,
        shortest: Math.min((MIN_EVENT_WIDTH / dayWidth) * minutesPerDay, length),
        place: (event) => spanOf(event, bounds)
    }
}

function slotWidth({ slotMinutes }: TimeScale): number {
    return slotMinutes < MINUTES_PER_HOUR ? SHORT_SLOT_WIDTH : HOUR_SLOT_WIDTH
}

function spanOf(
    event: Pick<SchedulerEvent, 'start' | 'end' | 'allDay'>,
    bounds: DayBounds
): AxisSpan | null {
    const start = pointAt(event.start, 'start', event.allDay === true, bounds)
    const end = pointAt(event.end, 'end', event.allDay === true, bounds)
    const isDrawn = end.offset > start.offset || (start.shown && end.shown)
    if (!isDrawn) return null
    return {
        from: start.offset,
        to: Math.max(start.offset, end.offset),
        continuesBefore: !start.shown,
        continuesAfter: !end.shown
    }
}

function pointAt(
    date: ZonedDateTime,
    edge: 'start' | 'end',
    wholeDay: boolean,
    bounds: DayBounds
): AxisPoint {
    const { starts, ends } = bounds
    const minutesPerDay = bounds.lastMinute - bounds.firstMinute
    const covered = edge === 'end' ? toMs(date) - 1 : toMs(date)
    const day = lastAtOrBefore(starts, covered)
    if (day === -1) return { offset: 0, shown: false }
    if (covered >= ends[day]) return { offset: (day + 1) * minutesPerDay, shown: false }
    if (wholeDay) {
        return { offset: (edge === 'end' ? day + 1 : day) * minutesPerDay, shown: true }
    }
    const reachesMidnight = edge === 'end' && covered + 1 === ends[day]
    const minutes = reachesMidnight ? MINUTES_PER_DAY : clockMinutes(date)
    const { inDay, shown } = withinHours(minutes, edge, bounds)
    return { offset: day * minutesPerDay + inDay, shown }
}

function withinHours(
    minutes: number,
    edge: 'start' | 'end',
    { firstMinute, lastMinute }: DayBounds
) {
    const shown =
        edge === 'end'
            ? minutes > firstMinute && minutes <= lastMinute
            : minutes >= firstMinute && minutes < lastMinute
    return { inDay: Math.min(Math.max(minutes, firstMinute), lastMinute) - firstMinute, shown }
}

export function lastAtOrBefore(sorted: readonly number[], value: number): number {
    let low = -1
    let high = sorted.length - 1
    while (low < high) {
        const middle = (low + high + 1) >> 1
        if (sorted[middle] <= value) low = middle
        else high = middle - 1
    }
    return low
}

function clockMinutes({ hour, minute, second }: ZonedDateTime): number {
    return hour * MINUTES_PER_HOUR + minute + second / 60
}

function toMs(date: ZonedDateTime): number {
    return date.toDate().getTime()
}

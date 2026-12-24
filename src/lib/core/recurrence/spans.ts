import { toCalendarDate, toTimeZone, type ZonedDateTime } from '@internationalized/date'
import type { DateRange } from '../../types/range.types.js'
import { DAY_MS, steadyOffset } from '../time/offsets.js'

const MINUTE_MS = 60000

export interface InstantSpan {
    readonly startMs: number
    readonly endMs: number
}

export function spanResolver({ start, end }: DateRange): (days: number) => InstantSpan {
    const duration = wallDuration(start, end)
    const wallStart = instant(start) + start.offset
    const wallLength = duration.days * DAY_MS + duration.minutes * MINUTE_MS

    return (days) => {
        const from = wallStart + days * DAY_MS
        const to = from + wallLength
        const offset = steadyOffset(from - DAY_MS, to + DAY_MS, start.timeZone)
        if (offset !== null) return { startMs: from - offset, endMs: to - offset }
        const shifted = start.add({ days })
        return { startMs: instant(shifted), endMs: instant(shift(shifted, duration)) }
    }
}

export function spanAt(series: DateRange, date: ZonedDateTime): InstantSpan {
    const start = toTimeZone(date, series.start.timeZone)
    const end = shift(start, wallDuration(series.start, series.end))
    return { startMs: instant(start), endMs: instant(end) }
}

export function instant(date: ZonedDateTime): number {
    return date.toDate().getTime()
}

export interface WallDuration {
    readonly days: number
    readonly minutes: number
}

export function wallDuration(start: ZonedDateTime, end: ZonedDateTime): WallDuration {
    return {
        days: toCalendarDate(end).compare(toCalendarDate(start)),
        minutes: end.hour * 60 + end.minute - (start.hour * 60 + start.minute)
    }
}

export function shift(date: ZonedDateTime, duration: WallDuration): ZonedDateTime {
    return date.add({ days: duration.days }).add({ minutes: duration.minutes })
}

import {
    GregorianCalendar,
    parseDate,
    parseDateTime,
    toCalendarDate,
    type CalendarDate,
    type CalendarDateTime,
    type ZonedDateTime
} from '@internationalized/date'
import { DAY_MS } from '../core/time/offsets.js'

export interface DateValue {
    readonly kind: 'date'
    readonly date: CalendarDate
}

export interface TimeValue {
    readonly kind: 'time'
    readonly date: CalendarDate
    readonly wall: CalendarDateTime
    readonly utc: boolean
}

export interface Duration {
    readonly days: number
    readonly seconds: number
}

type Wall = Pick<CalendarDateTime, 'year' | 'month' | 'day' | 'hour' | 'minute' | 'second'>

const DATE = /^(\d{4})(\d{2})(\d{2})$/
const DATE_TIME = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/i
const DURATION =
    /^([+-])?P(?:(\d{1,5})W)?(?:(\d{1,6})D)?(?:T(?:(\d{1,7})H)?(?:(\d{1,8})M)?(?:(\d{1,9})S)?)?$/i
const OFFSET = /^([+-])(\d{2})(\d{2})(\d{2})?$/
const LAST_SECOND = 59
const DAYS_PER_WEEK = 7
const SECONDS_PER_MINUTE = 60
const SECONDS_PER_HOUR = 3600
const EPOCH_JULIAN_DAY = 2440588

export const gregorian = new GregorianCalendar()

export function readMoment(value: string): DateValue | TimeValue | null {
    const text = value.trim()
    try {
        const date = DATE.exec(text)
        if (date) return { kind: 'date', date: parseDate(date.slice(1).join('-')) }
        const time = DATE_TIME.exec(text)
        if (!time) return null
        const wall = wallOf(time)
        return { kind: 'time', date: toCalendarDate(wall), wall, utc: time[7] !== undefined }
    } catch {
        return null
    }
}

function wallOf([, year, month, day, hour, minute, second = '00']: string[]): CalendarDateTime {
    const wholeSecond = String(Math.min(Number(second), LAST_SECOND)).padStart(2, '0')
    return parseDateTime(`${year}-${month}-${day}T${hour}:${minute}:${wholeSecond}`)
}

export function readDuration(value: string): Duration | null {
    const match = DURATION.exec(value.trim())
    if (!match || match[1] === '-') return null
    const [weeks, days, hours, minutes, seconds] = match.slice(2).map((part) => Number(part ?? 0))
    return {
        days: weeks * DAYS_PER_WEEK + days,
        seconds: hours * SECONDS_PER_HOUR + minutes * SECONDS_PER_MINUTE + seconds
    }
}

export function addDuration(start: ZonedDateTime, { days, seconds }: Duration): ZonedDateTime {
    return start.add({ days }).add({ seconds })
}

export function readOffset(value: string): number | null {
    const match = OFFSET.exec(value.trim())
    if (!match) return null
    const [hours, minutes, seconds] = match.slice(2).map((part) => Number(part ?? 0))
    const total = hours * SECONDS_PER_HOUR + minutes * SECONDS_PER_MINUTE + seconds
    return (match[1] === '-' ? -total : total) * 1000
}

export function writeOffset(offsetMs: number): string {
    const total = Math.abs(offsetMs) / 1000
    const seconds = total % SECONDS_PER_MINUTE
    const parts = [
        Math.floor(total / SECONDS_PER_HOUR),
        Math.floor((total % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE)
    ]
    if (seconds > 0) parts.push(seconds)
    return `${offsetMs < 0 ? '-' : '+'}${parts.map((part) => pad(part)).join('')}`
}

export function wallMs(wall: CalendarDateTime): number {
    const seconds = wall.hour * SECONDS_PER_HOUR + wall.minute * SECONDS_PER_MINUTE + wall.second
    return dayNumber(toCalendarDate(wall)) * DAY_MS + seconds * 1000
}

export function dayNumber(date: CalendarDate): number {
    return gregorian.toJulianDay(date) - EPOCH_JULIAN_DAY
}

export function dateAt(wall: number): CalendarDate {
    return gregorian.fromJulianDay(Math.floor(wall / DAY_MS) + EPOCH_JULIAN_DAY)
}

export function writeDate({ year, month, day }: Pick<Wall, 'year' | 'month' | 'day'>): string {
    return `${pad(year, 4)}${pad(month)}${pad(day)}`
}

export function writeDateTime(wall: Wall): string {
    return `${writeDate(wall)}T${pad(wall.hour)}${pad(wall.minute)}${pad(wall.second)}`
}

function pad(value: number, length = 2): string {
    return String(value).padStart(length, '0')
}

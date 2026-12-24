import {
    toCalendar,
    toCalendarDate,
    toCalendarDateTime,
    toTimeZone,
    toZoned as zonedFromWall,
    type CalendarDate,
    type ZonedDateTime
} from '@internationalized/date'
import type { EventInput, SchedulerEvent } from '../types/event.types.js'
import type { DateInput, TimeZoneId } from '../types/range.types.js'
import type { RecurrenceRule } from '../types/recurrence.types.js'
import { positionInRule } from '../core/recurrence/expand.js'
import { readEvents } from '../core/store/normalize.js'
import { nowIn, startOfDay, toZoned } from '../core/time/zone.js'
import { foldLine, writeText, writeUri } from './content-lines.js'
import type { ICalendarDetails, ToICalendarOptions } from './ical.types.js'
import { gregorian, writeDate, writeDateTime } from './values.js'
import { writeRule } from './write-rule.js'
import { writeZone, type ZoneUse } from './write-zone.js'

const PRODUCT = '-//sv5ui//scheduler//EN'
const UNIVERSAL = ['UTC', 'Etc/UTC', 'GMT', 'Etc/GMT']
const MONDAY = 1

export function toICalendar<T = unknown>(
    events: readonly EventInput<T>[],
    options: ToICalendarOptions<T>
): string {
    const { timeZone, name, map } = options
    const writer = new EventWriter(options)
    const byId = new Map(
        events.flatMap((event) => readInOwnZone(event, timeZone)).map((event) => [event.id, event])
    )
    const written = [...byId.values()].flatMap((event) => [
        'BEGIN:VEVENT',
        ...writer.write(event, byId.get(event.originalStart ? (event.seriesId ?? '') : '')),
        ...writeDetails(map?.(event) ?? {}),
        'END:VEVENT'
    ])
    const lines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        `PRODID:${PRODUCT}`,
        'CALSCALE:GREGORIAN',
        ...(name ? [`NAME:${writeText(name)}`, `X-WR-CALNAME:${writeText(name)}`] : []),
        ...writer.zones(),
        ...written,
        'END:VCALENDAR'
    ]
    return lines.map((line) => `${foldLine(line)}\r\n`).join('')
}

function readInOwnZone<T>(input: EventInput<T>, timeZone: TimeZoneId): SchedulerEvent<T>[] {
    const { start, end } = input
    return readEvents([input], timeZone).events.map((event) => ({
        ...event,
        start: typeof start === 'string' ? event.start : start,
        end: typeof end === 'string' ? toTimeZone(event.end, zoneOf(start, timeZone)) : end
    }))
}

function zoneOf(date: DateInput, timeZone: TimeZoneId): TimeZoneId {
    return typeof date === 'string' ? timeZone : date.timeZone
}

function writeDetails({ description, location, url, categories }: ICalendarDetails): string[] {
    const lines: string[] = []
    if (description) lines.push(`DESCRIPTION:${writeText(description)}`)
    if (location) lines.push(`LOCATION:${writeText(location)}`)
    if (url) lines.push(`URL:${writeUri(url)}`)
    if (categories?.length) lines.push(`CATEGORIES:${categories.map(writeText).join(',')}`)
    return lines
}

class EventWriter {
    readonly #stamp: string
    readonly #weekStartsOn: NonNullable<ToICalendarOptions['weekStartsOn']>
    readonly #uses = new Map<TimeZoneId, ZoneUse>()

    constructor({ stamp, timeZone, weekStartsOn = MONDAY }: ToICalendarOptions<never>) {
        const made = stamp === undefined ? nowIn('UTC') : toZoned(stamp, timeZone)
        this.#stamp = writeUniversal(made)
        this.#weekStartsOn = weekStartsOn
    }

    write(event: SchedulerEvent, series: SchedulerEvent | undefined): string[] {
        const replaced = event.originalStart && event.seriesId
        return [
            `UID:${writeText(replaced || event.id)}`,
            `DTSTAMP:${this.#stamp}`,
            `SUMMARY:${writeText(event.title)}`,
            ...(event.originalStart && replaced
                ? [this.#replaced(event.originalStart, series ?? event)]
                : []),
            ...(event.allDay ? writeDays(event) : this.#times(event)),
            ...(event.recurrence ? this.#recurrence(event, event.recurrence) : [])
        ]
    }

    #replaced(originalStart: ZonedDateTime, { start, allDay }: SchedulerEvent): string {
        return this.#moment('RECURRENCE-ID', toTimeZone(originalStart, start.timeZone), allDay)
    }

    #times({ start, end, recurrence }: SchedulerEvent): string[] {
        const first = recurrence
            ? this.#local('DTSTART', start, true)
            : this.#moment('DTSTART', start)
        return [first, this.#moment('DTEND', end)]
    }

    #recurrence(event: SchedulerEvent, rule: RecurrenceRule): string[] {
        const { start, allDay } = event
        const { exDates = [], rDates = [] } = rule
        const inSeries = (date: ZonedDateTime) => toTimeZone(date, start.timeZone)
        const isListed = [...exDates, ...rDates].some((date) => date.compare(start) === 0)
        const { matches } = positionInRule(event, start, this.#weekStartsOn)
        const removed = matches || isListed ? exDates : [start, ...exDates]
        return [
            `RRULE:${writeRule(event, rule, this.#weekStartsOn)}`,
            ...removed.map((date) => this.#moment('EXDATE', inSeries(date), allDay)),
            ...rDates.map((date) => this.#moment('RDATE', inSeries(date), allDay))
        ]
    }

    zones(): string[] {
        return [...this.#uses].flatMap(([timeZone, use]) => writeZone(timeZone, use))
    }

    #moment(name: string, date: ZonedDateTime, allDay = false): string {
        if (allDay) return `${name};VALUE=DATE:${writeDate(dateOf(date))}`
        return isAmbiguous(date) ? `${name}:${writeUniversal(date)}` : this.#local(name, date)
    }

    #local(name: string, date: ZonedDateTime, repeats = false): string {
        const { timeZone } = date
        if (UNIVERSAL.includes(timeZone)) return `${name}:${writeUniversal(date)}`
        const instant = date.toDate().getTime()
        const use = this.#uses.get(timeZone) ?? { from: instant, to: instant, repeats: false }
        this.#uses.set(timeZone, {
            from: Math.min(use.from, instant),
            to: Math.max(use.to, instant),
            repeats: use.repeats || repeats
        })
        return `${name};TZID=${timeZone}:${writeDateTime(toCalendar(date, gregorian))}`
    }
}

function writeDays({ start, end }: SchedulerEvent): string[] {
    const first = dateOf(start)
    const isWhole = end.compare(startOfDay(end)) === 0
    const last = isWhole ? dateOf(end) : dateOf(end).add({ days: 1 })
    const after = last.compare(first) > 0 ? last : first.add({ days: 1 })
    return [`DTSTART;VALUE=DATE:${writeDate(first)}`, `DTEND;VALUE=DATE:${writeDate(after)}`]
}

function dateOf(date: ZonedDateTime): CalendarDate {
    return toCalendarDate(toCalendar(date, gregorian))
}

function isAmbiguous(date: ZonedDateTime): boolean {
    return zonedFromWall(toCalendarDateTime(date), date.timeZone).compare(date) !== 0
}

function writeUniversal(date: ZonedDateTime): string {
    return `${writeDateTime(toTimeZone(toCalendar(date, gregorian), 'UTC'))}Z`
}

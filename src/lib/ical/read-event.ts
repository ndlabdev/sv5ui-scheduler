import {
    toCalendarDateTime,
    toTime,
    toZoned,
    type CalendarDate,
    type ZonedDateTime
} from '@internationalized/date'
import type { DateRange } from '../types/range.types.js'
import type { RecurrenceRule } from '../types/recurrence.types.js'
import { positionInRule } from '../core/recurrence/expand.js'
import { isAfter, minutesBetween, toZoned as inZone } from '../core/time/zone.js'
import { allOf, firstOf, type EventComponent } from './components.js'
import { readText, type ContentLine } from './content-lines.js'
import type { ICalendarAdjustment } from './ical.types.js'
import { readRule } from './read-rule.js'
import { UnreadableError } from './unreadable.js'
import { addDuration, readDuration, readMoment, type DateValue, type TimeValue } from './values.js'
import type { ZoneReader } from './zone-reader.js'

export interface Adjustment {
    readonly reason: ICalendarAdjustment
    readonly detail?: string
}

export interface EventTimes extends DateRange {
    readonly allDay: boolean
    readonly recurrence?: RecurrenceRule
    readonly adjustments: readonly Adjustment[]
}

export interface Moment {
    readonly value: DateValue | TimeValue
    readonly zoned: ZonedDateTime
}

export interface EventReading {
    readonly component: EventComponent
    readonly uid: string
    readonly named: boolean
    readonly replaces: Moment | null
    readonly times: EventTimes | null
}

export interface EventReaderOptions {
    readonly zones: ZoneReader
    readonly defaultMinutes: number
}

type SeriesStart = Pick<EventTimes, 'start' | 'allDay'>

const MONDAY = 1

export function readUid({ properties }: EventComponent): string {
    return readText(firstOf(properties, 'UID')?.value ?? '').trim()
}

export function readTitle({ properties }: EventComponent): string {
    return readText(firstOf(properties, 'SUMMARY')?.value ?? '').trim()
}

export function readEvent(component: EventComponent, options: EventReaderOptions): EventReading {
    if (!component.complete) throw new UnreadableError('invalid')
    const { properties } = component
    const uid = readUid(component)
    const reader = new TimesReader(component, options)
    const replaced = firstOf(properties, 'RECURRENCE-ID')
    if (replaced?.params.has('RANGE')) {
        throw new UnreadableError('unsupported', `RANGE=${replaced.params.get('RANGE')}`)
    }
    const status = firstOf(properties, 'STATUS')?.value.trim().toUpperCase()
    return {
        component,
        uid: uid || `${firstOf(properties, 'DTSTART')?.value.trim()}-${readTitle(component)}`,
        named: uid !== '',
        replaces: replaced ? reader.moment(replaced) : null,
        times: status === 'CANCELLED' ? null : reader.times()
    }
}

export function occurrenceStart({ value, zoned }: Moment, series: SeriesStart): ZonedDateTime {
    const { timeZone } = series.start
    if (series.allDay) return toZoned(value.date, timeZone)
    if (value.kind === 'time') return inZone(zoned, timeZone)
    return toZoned(toCalendarDateTime(value.date, toTime(series.start)), timeZone)
}

class TimesReader {
    readonly #component: EventComponent
    readonly #options: EventReaderOptions
    readonly #adjustments: Adjustment[] = []
    readonly #passingZones = new Set<string>()

    constructor(component: EventComponent, options: EventReaderOptions) {
        this.#component = component
        this.#options = options
    }

    moment(line: ContentLine, text = line.value): Moment {
        const value = readMoment(text)
        if (!value) throw new UnreadableError('invalid', `${line.name}:${text}`)
        const { zones } = this.#options
        if (value.kind === 'date') {
            return { value, zoned: toZoned(value.date, zones.fallback.timeZone) }
        }
        const name = line.params.get('TZID') ?? ''
        const zone = value.utc ? zones.utc : zones.read(this.#component.calendar, name, value.wall)
        if (!zone.exact) this.#adjust('time-zone', name)
        else if (!zone.repeats) this.#passingZones.add(name)
        return { value, zoned: zone.toZoned(value.wall) }
    }

    times(): EventTimes {
        const { properties } = this.#component
        const line = firstOf(properties, 'DTSTART')
        if (!line) throw new UnreadableError('invalid')
        const first = this.moment(line)
        const allDay = first.value.kind === 'date' || this.#isMarkedAllDay(first)
        const start = allDay ? this.#midnight(first.value.date) : first.zoned
        const end = this.#end(start, allDay)
        const recurrence = this.#recurrence({ start, end }, allDay)
        const adjustments = this.#adjustments
        return { start, end, allDay, adjustments, ...(recurrence && { recurrence }) }
    }

    #adjust(reason: ICalendarAdjustment, detail?: string): void {
        if (this.#adjustments.some((made) => made.reason === reason)) return
        this.#adjustments.push(detail ? { reason, detail } : { reason })
    }

    #midnight(date: CalendarDate): ZonedDateTime {
        return toZoned(date, this.#options.zones.fallback.timeZone)
    }

    #isMarkedAllDay({ value }: Moment): boolean {
        const mark = firstOf(this.#component.properties, 'X-MICROSOFT-CDO-ALLDAYEVENT')
        if (mark?.value.trim().toUpperCase() !== 'TRUE' || value.kind !== 'time') return false
        return !value.utc && value.wall.hour === 0 && value.wall.minute === 0
    }

    #end(start: ZonedDateTime, allDay: boolean): ZonedDateTime {
        const end = this.#writtenEnd(start, allDay)
        if (end && isAfter(end, start)) return end
        if (end || !allDay) this.#adjust('end')
        return allDay
            ? start.add({ days: 1 })
            : start.add({ minutes: this.#options.defaultMinutes })
    }

    #writtenEnd(start: ZonedDateTime, allDay: boolean): ZonedDateTime | null {
        const { properties } = this.#component
        const line = firstOf(properties, 'DTEND')
        if (line) {
            const end = this.moment(line)
            if (allDay) return this.#midnight(end.value.date)
            return end.value.kind === 'date' ? toZoned(end.value.date, start.timeZone) : end.zoned
        }
        const written = firstOf(properties, 'DURATION')?.value
        if (written === undefined) return null
        const duration = readDuration(written)
        if (!duration) throw new UnreadableError('invalid', `DURATION:${written}`)
        return addDuration(start, allDay ? { ...duration, seconds: 0 } : duration)
    }

    #recurrence(range: DateRange, allDay: boolean): RecurrenceRule | undefined {
        const { properties } = this.#component
        const [line, second] = allOf(properties, 'RRULE')
        const [exclusion] = allOf(properties, 'EXRULE')
        const unsupported = second ?? exclusion
        if (unsupported) {
            throw new UnreadableError('unsupported', `${unsupported.name}:${unsupported.value}`)
        }
        const rDates = this.#dates('RDATE', range, allDay)
        if (!line && rDates.length === 0) return undefined
        const { start } = range
        const rule: RecurrenceRule = line
            ? readRule(line.value, { start, allDay })
            : { freq: 'daily', count: 1 }
        const exDates = this.#dates('EXDATE', range, allDay)
        if (exDates.length > 0) rule.exDates = exDates
        if (!isFirstOfRule(range, rule)) rDates.unshift(start)
        if (rDates.length > 0) rule.rDates = rDates
        for (const zone of this.#passingZones) this.#adjust('time-zone', zone)
        return rule
    }

    #dates(name: string, range: DateRange, allDay: boolean): ZonedDateTime[] {
        return allOf(this.#component.properties, name).flatMap((line) =>
            line.value
                .split(',')
                .filter((text) => text.trim() !== '')
                .map((text) => {
                    const [from, until] = text.split('/')
                    const moment = this.moment(line, from)
                    if (until) this.#compareLength(line, moment, until, range)
                    return occurrenceStart(moment, { start: range.start, allDay })
                })
        )
    }

    #compareLength(line: ContentLine, from: Moment, until: string, range: DateRange): void {
        const duration = readDuration(until)
        const end = duration ? addDuration(from.zoned, duration) : this.moment(line, until).zoned
        const length = minutesBetween(range.start, range.end)
        if (minutesBetween(from.zoned, end) !== length) {
            this.#adjust('occurrence-length', `${line.name}:${line.value}`)
        }
    }
}

function isFirstOfRule(range: DateRange, recurrence: RecurrenceRule): boolean {
    const { start } = range
    if (recurrence.exDates?.some((date) => date.compare(start) === 0)) return true
    const series = { id: '', title: '', ...range, recurrence }
    return positionInRule(series, start, recurrence.weekStart ?? MONDAY).matches
}

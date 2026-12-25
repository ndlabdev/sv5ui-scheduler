import type { SchedulerEvent } from '../types/event.types.js'
import { occurrenceId } from '../core/recurrence/expand.js'
import { instant } from '../core/recurrence/spans.js'
import { isAfter } from '../core/time/zone.js'
import { allOf, firstOf, readComponents, type EventComponent } from './components.js'
import { readText, readTextList } from './content-lines.js'
import type {
    ICalendarAdjustment,
    ICalendarIssue,
    ICalendarSkipReason,
    ICalendarSource,
    ParsedICalendar,
    ParseICalendarOptions
} from './ical.types.js'
import {
    occurrenceStart,
    readEvent,
    readTitle,
    readUid,
    type EventReading,
    type EventTimes
} from './read-event.js'
import { UnreadableError } from './unreadable.js'
import { ZoneReader } from './zone-reader.js'

const DEFAULT_LIMIT = 10000
const DEFAULT_MINUTES = 30
const DETAIL_LENGTH = 200

type Skipped = ICalendarIssue<ICalendarSkipReason>
type Adjusted = ICalendarIssue<ICalendarAdjustment>

interface Series {
    readonly times: EventTimes | null
    readonly sequence: number
    readonly excluded: ReadonlySet<number>
    readonly removed: ReturnType<typeof occurrenceStart>[]
}

export function parseICalendar<T = unknown>(
    text: string,
    options: ParseICalendarOptions<T>
): ParsedICalendar<T> {
    const { limit = DEFAULT_LIMIT, map } = options
    const { events: components, truncated } = readComponents(text, limit)
    const skipped: Skipped[] = []
    const latest = latestRevisions(readAll(components, options, skipped))
    const series = collectSeries(latest)
    const readings = latest.filter((reading) => !isOutdated(reading, series.get(reading.uid)))
    const events: SchedulerEvent<T>[] = []
    const adjusted: Adjusted[] = []

    for (const reading of readings) {
        const owner = reading.replaces ? series.get(reading.uid) : undefined
        const { times, component } = reading
        if (times && owner?.times !== null) {
            const event = schedulerEvent(reading, times, series.get(reading.uid))
            events.push(map ? { ...event, ...map(sourceOf(reading)) } : event)
            adjusted.push(...adjustmentsOf(reading, times))
        } else if (!isRepeating(owner)) skipped.push(issue(component, 'cancelled'))
    }
    return { events, skipped: inFileOrder(skipped), adjusted: inFileOrder(adjusted), truncated }
}

function inFileOrder<R extends { readonly line: number }>(issues: readonly R[]): R[] {
    return [...issues].sort((a, b) => a.line - b.line)
}

function isOutdated(reading: EventReading, series: Series | undefined): boolean {
    if (!reading.replaces || !series?.times || series.sequence <= sequenceOf(reading)) return false
    const start = occurrenceStart(reading.replaces, series.times)
    const until = series.times.recurrence?.until
    return series.excluded.has(instant(start)) || (until !== undefined && isAfter(start, until))
}

function isRepeating(series: Series | undefined): boolean {
    return series?.times?.recurrence !== undefined
}

function adjustmentsOf({ component, named }: EventReading, { adjustments }: EventTimes) {
    const made = adjustments.map(({ reason, detail }) => issue(component, reason, detail))
    return named ? made : [issue(component, 'id' as const), ...made]
}

function readAll<T>(
    components: readonly EventComponent[],
    options: ParseICalendarOptions<T>,
    skipped: Skipped[]
): EventReading[] {
    const zones = new ZoneReader(options.timeZone)
    const defaultMinutes = options.defaultDurationMinutes ?? DEFAULT_MINUTES
    return components.flatMap((component) => {
        try {
            return [readEvent(component, { zones, defaultMinutes })]
        } catch (error) {
            const known = error instanceof UnreadableError
            skipped.push(
                issue(component, known ? error.reason : 'invalid', known ? error.detail : undefined)
            )
            return []
        }
    })
}

function latestRevisions(readings: readonly EventReading[]): EventReading[] {
    const latest = new Map<string, EventReading>()
    for (const reading of readings) {
        const { uid, replaces } = reading
        const key = `${replaces ? replaces.zoned.toAbsoluteString() : 'series'} ${uid}`
        const other = latest.get(key)
        if (!other || isNewer(reading, other)) latest.set(key, reading)
    }
    return [...latest.values()]
}

function isNewer(reading: EventReading, other: EventReading): boolean {
    const [sequence, stamp] = revisionOf(reading)
    const [otherSequence, otherStamp] = revisionOf(other)
    return sequence === otherSequence ? stamp >= otherStamp : sequence > otherSequence
}

function revisionOf(reading: EventReading): [number, string] {
    const { properties } = reading.component
    return [sequenceOf(reading), firstOf(properties, 'DTSTAMP')?.value ?? '']
}

function sequenceOf({ component: { properties } }: EventReading): number {
    const sequence = Number(firstOf(properties, 'SEQUENCE')?.value)
    return Number.isFinite(sequence) ? sequence : 0
}

function collectSeries(readings: readonly EventReading[]): Map<string, Series> {
    const series = new Map<string, Series>()
    for (const reading of readings) {
        if (!reading.replaces) series.set(reading.uid, seriesOf(reading))
    }
    for (const { uid, times, replaces } of readings) {
        const owner = series.get(uid)
        if (!replaces || times || !owner?.times) continue
        owner.removed.push(occurrenceStart(replaces, owner.times))
    }
    return series
}

function seriesOf(reading: EventReading): Series {
    const { times } = reading
    const excluded = new Set(times?.recurrence?.exDates?.map(instant))
    return { times, sequence: sequenceOf(reading), excluded, removed: [] }
}

function schedulerEvent(
    { uid, component, replaces }: EventReading,
    { start, end, allDay, recurrence }: EventTimes,
    owner: Series | undefined
): SchedulerEvent<never> {
    const event: SchedulerEvent<never> = { id: uid, title: readTitle(component), start, end }
    if (allDay) event.allDay = true
    if (replaces) {
        event.seriesId = uid
        event.originalStart = occurrenceStart(replaces, owner?.times ?? { start, allDay })
        event.id = occurrenceId(uid, instant(event.originalStart))
    } else if (recurrence) {
        const exDates = [...(recurrence.exDates ?? []), ...(owner?.removed ?? [])]
        event.recurrence = exDates.length > 0 ? { ...recurrence, exDates } : recurrence
    }
    return event
}

function sourceOf({ component, uid }: EventReading): ICalendarSource {
    const { properties, calendar } = component
    const source: ICalendarSource = {
        uid,
        title: readTitle(component),
        categories: allOf(properties, 'CATEGORIES').flatMap(({ value }) => readTextList(value))
    }
    const description = firstOf(properties, 'DESCRIPTION')
    const location = firstOf(properties, 'LOCATION')
    const url = firstOf(properties, 'URL')
    if (description) source.description = readText(description.value)
    if (location) source.location = readText(location.value)
    if (url) source.url = url.value.trim()
    if (calendar.name) source.calendar = calendar.name
    return source
}

function issue<R extends string>(
    component: EventComponent,
    reason: R,
    detail?: string
): ICalendarIssue<R> {
    const uid = readUid(component)
    const title = readTitle(component)
    return {
        reason,
        line: component.line,
        ...(uid && { uid }),
        ...(title && { title }),
        ...(detail && { detail: detail.slice(0, DETAIL_LENGTH) })
    }
}

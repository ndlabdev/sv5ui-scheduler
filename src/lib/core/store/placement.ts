import type { SchedulerEvent } from '../../types/event.types.js'
import type { Mutation } from '../../types/mutation.types.js'
import type { Placement, PlacementRefusal } from '../../types/placement.types.js'
import type {
    BusinessHours,
    DateRange,
    Holiday,
    TimeZoneId,
    WeekDay
} from '../../types/range.types.js'
import { expandSeries } from '../recurrence/expand.js'
import { instant } from '../recurrence/spans.js'
import { holidaysByDate, openMinutes } from '../time/day-flags.js'
import { splitByDay } from '../time/range.js'
import { atClockMinutes, isAfter, isBefore, toZoned } from '../time/zone.js'
import { sameRule } from './normalize.js'

export interface PlacementRules<T = unknown> {
    readonly allowOverlap: boolean
    readonly withinBusinessHours: boolean
    readonly canPlace?: (placement: Placement<T>) => boolean
}

export interface PlacementContext<T = unknown> {
    readonly rules: PlacementRules<T>
    readonly timeZone: TimeZoneId
    readonly weekStartsOn: WeekDay
    readonly businessHours: BusinessHours | undefined
    readonly holidays: readonly Holiday[]
    readonly range: DateRange
    readonly query: (range: DateRange) => readonly SchedulerEvent<T>[]
    readonly replacements?: (seriesId: string) => readonly SchedulerEvent<T>[]
}

type ChangeOf<T> = Pick<Mutation<T>, 'kind' | 'eventId' | 'before' | 'after'>

export interface PlacementChange<T = unknown> extends ChangeOf<T> {
    readonly related?: readonly ChangeOf<T>[]
}

interface Placing<T> {
    readonly kind: Placement<T>['kind']
    readonly before: SchedulerEvent<T> | null
    readonly after: SchedulerEvent<T>
    readonly related: readonly ChangeOf<T>[]
}

export function checkPlacement<T>(
    change: PlacementChange<T>,
    context: PlacementContext<T>
): PlacementRefusal | null {
    const { kind, before, after } = change
    if (kind === 'delete' || !after || !hasRules(context.rules)) return null
    return refusalOf({ kind, before, after, related: change.related ?? [] }, context)
}

function refusalOf<T>(placing: Placing<T>, context: PlacementContext<T>): PlacementRefusal | null {
    const { before, after } = placing
    const stays = before !== null && takesSamePlace(before, after)
    if (stays && before.calendarId === after.calendarId) return null

    const spans = spansOf(placing, context)
    const overlapping = overlappingEvents(placing, spans, context)
    const placement = placementOf(placing, overlapping)
    const refusal = stays || after.background ? null : refusalByTime(placement, spans, context)
    if (refusal) return refusal
    return context.rules.canPlace?.(placement) === false ? 'rule' : null
}

function placementOf<T>(
    { kind, before, after }: Placing<T>,
    overlapping: SchedulerEvent<T>[]
): Placement<T> {
    return {
        kind,
        event: after,
        before,
        start: after.start,
        end: after.end,
        allDay: isAllDay(after),
        overlapping
    }
}

function refusalByTime<T>(
    { event, overlapping }: Placement<T>,
    spans: readonly DateRange[],
    context: PlacementContext<T>
): PlacementRefusal | null {
    const { allowOverlap, withinBusinessHours } = context.rules
    if (!allowOverlap && overlapping.length > 0) return 'overlap'
    return withinBusinessHours && !isOpen(event, spans, context) ? 'closed' : null
}

function hasRules<T>(rules: PlacementRules<T>): boolean {
    return !rules.allowOverlap || rules.withinBusinessHours || rules.canPlace !== undefined
}

export function takesSamePlace(a: SchedulerEvent, b: SchedulerEvent): boolean {
    return (
        a.start.compare(b.start) === 0 &&
        a.end.compare(b.end) === 0 &&
        isAllDay(a) === isAllDay(b) &&
        a.resourceId === b.resourceId &&
        (a.background === true) === (b.background === true) &&
        sameRule(a.recurrence, b.recurrence)
    )
}

function spansOf<T>(
    { after, related }: Placing<T>,
    { range, timeZone, weekStartsOn, replacements }: PlacementContext<T>
): DateRange[] {
    if (!after.recurrence) return [{ start: after.start, end: after.end }]
    const changed = related.flatMap((change) => change.after ?? [])
    const changedIds = new Set(related.map(({ eventId }) => eventId))
    const stored = (replacements?.(after.id) ?? []).filter(({ id }) => !changedIds.has(id))
    const replaced = new Set(
        [...changed, ...stored]
            .filter(({ seriesId }) => seriesId === after.id)
            .flatMap(({ originalStart }) => (originalStart ? [instant(originalStart)] : []))
    )
    return expandSeries(after, range, { timeZone, weekStartsOn })
        .filter(({ startMs }) => !replaced.has(startMs))
        .map(({ event: { start, end } }) => ({ start, end }))
}

function overlappingEvents<T>(
    { after, related }: Placing<T>,
    spans: readonly DateRange[],
    { query }: PlacementContext<T>
): SchedulerEvent<T>[] {
    if (after.background) return []
    const own = new Set([after.id, ...related.map(({ eventId }) => eventId)])
    const isOwn = ({ id, seriesId }: SchedulerEvent<T>) =>
        own.has(id) || (seriesId !== undefined && own.has(seriesId))
    const found = spans.flatMap((span) =>
        query(span).filter((other) => !isOwn(other) && collides(after, other))
    )
    return [...new Map(found.map((event) => [event.id, event])).values()]
}

function collides(placed: SchedulerEvent, other: SchedulerEvent): boolean {
    return (
        !other.background &&
        other.resourceId === placed.resourceId &&
        isAllDay(other) === isAllDay(placed)
    )
}

function isOpen<T>(
    event: SchedulerEvent<T>,
    spans: readonly DateRange[],
    { businessHours, holidays, timeZone }: PlacementContext<T>
): boolean {
    if (isAllDay(event) || !businessHours) return true
    const closedDays = holidaysByDate(holidays)
    const segments = spans.flatMap(({ start, end }) =>
        splitByDay({ start: toZoned(start, timeZone), end: toZoned(end, timeZone) })
    )
    return segments.every(({ dayStart, start, end }) => {
        const hours = openMinutes(dayStart, businessHours, closedDays)
        return (
            hours !== null &&
            !isBefore(start, atClockMinutes(dayStart, hours.open)) &&
            !isAfter(end, atClockMinutes(dayStart, hours.close))
        )
    })
}

function isAllDay(event: Pick<SchedulerEvent, 'allDay'>): boolean {
    return event.allDay === true
}

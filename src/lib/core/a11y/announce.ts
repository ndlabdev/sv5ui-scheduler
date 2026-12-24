import type { SchedulerEvent } from '../../types/event.types.js'
import type { SchedulerLabels } from '../../types/labels.types.js'
import type { Mutation } from '../../types/mutation.types.js'
import type { PlacementRefusal } from '../../types/placement.types.js'
import type { ZonedDateTime } from '@internationalized/date'
import { formatLongDate, formatTime, formatTimeRange } from '../time/format.js'
import { isSameDay } from '../time/zone.js'

export interface AnnounceContext {
    readonly labels: SchedulerLabels
    readonly locale: string
    readonly hour12?: boolean
    readonly resourceName?: (resourceId: string | null | undefined) => string
}

type Announcer = <T>(mutation: Mutation<T>, context: AnnounceContext) => string | null

const ANNOUNCERS: Record<Mutation['kind'], Announcer> = {
    create: (mutation, { labels }) =>
        mutation.after ? labels.announce.created(mutation.after) : null,
    delete: (mutation, { labels }) =>
        mutation.before ? labels.announce.deleted(mutation.before) : null,
    move: announceMoved,
    update: announceMoved,
    resize: ({ before, after }, context) => {
        if (!after) return null
        const { announce } = context.labels
        return before && onlyStartChanged(before, after)
            ? announce.resizedStart(after, changedTime(after, 'start', { before, context }))
            : announce.resized(after, changedTime(after, 'end', { before, context }))
    }
}

function onlyStartChanged(before: SchedulerEvent, after: SchedulerEvent): boolean {
    return before.end.compare(after.end) === 0 && before.start.compare(after.start) !== 0
}

function announceMoved<T>({ before, after }: Mutation<T>, context: AnnounceContext) {
    if (!after) return null
    const start = changedTime(after, 'start', { before, context })
    const changesResource = before?.resourceId !== after.resourceId
    const place = changesResource ? withResource(start, after.resourceId, context) : start
    return context.labels.announce.moved(after, place)
}

export function withResource(
    text: string,
    resourceId: string | null | undefined,
    { resourceName }: AnnounceContext
): string {
    return resourceName ? `${text}, ${resourceName(resourceId)}` : text
}

interface Change<T> {
    readonly before: SchedulerEvent<T> | null
    readonly context: AnnounceContext
}

function changedTime<T>(
    after: SchedulerEvent<T>,
    edge: 'start' | 'end',
    { before, context }: Change<T>
): string {
    if (after.allDay) return formatLongDate(edgeDay(after, edge), context.locale)
    const sameDay = !before || isSameDay(before[edge], after[edge])
    return sameDay ? time(after[edge], context) : dateTime(after[edge], context)
}

function edgeDay(event: SchedulerEvent, edge: 'start' | 'end'): ZonedDateTime {
    return edge === 'start' ? event.start : event.end.subtract({ milliseconds: 1 })
}

export function announceMutation<T>(
    mutation: Mutation<T>,
    context: AnnounceContext
): string | null {
    return ANNOUNCERS[mutation.kind](mutation, context)
}

export function announceReverted<T>(event: SchedulerEvent<T>, context: AnnounceContext): string {
    return context.labels.announce.reverted(event)
}

export function announceConflict<T>(event: SchedulerEvent<T>, context: AnnounceContext): string {
    return context.labels.announce.conflict(event)
}

export function announceRefused<T>(
    event: SchedulerEvent<T>,
    reason: PlacementRefusal,
    labels: SchedulerLabels
): string {
    return labels.announce.refused({ ...event, title: event.title || labels.newEvent }, reason)
}

export function describeEvent<T>(event: SchedulerEvent<T>, context: AnnounceContext): string {
    const text = context.labels.event(event, time(event.start, context), time(event.end, context))
    return withResource(text, event.resourceId, context)
}

export function describeTimes(
    { start, end, allDay }: Pick<SchedulerEvent, 'start' | 'end' | 'allDay'>,
    context: AnnounceContext
): string {
    const { locale, hour12 } = context
    if (allDay) {
        const last = end.subtract({ milliseconds: 1 })
        const first = formatLongDate(start, locale)
        return isSameDay(start, last) ? first : `${first} \u2013 ${formatLongDate(last, locale)}`
    }
    if (isSameDay(start, end)) {
        return `${formatLongDate(start, locale)}, ${formatTimeRange(start, end, locale, hour12)}`
    }
    return `${dateTime(start, context)} \u2013 ${dateTime(end, context)}`
}

function dateTime(date: ZonedDateTime, context: AnnounceContext): string {
    return `${formatLongDate(date, context.locale)}, ${time(date, context)}`
}

function time(date: ZonedDateTime, context: AnnounceContext): string {
    return formatTime(date, context.locale, context.hour12)
}

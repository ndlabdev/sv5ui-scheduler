import { toCalendarDate, type ZonedDateTime } from '@internationalized/date'
import type { SchedulerEvent } from '../../types/event.types.js'
import type { SlotSelection } from '../../types/interaction.types.js'
import { isWholeDay } from '../../core/layout/segments.js'
import { atClockMinutes, endOfDay, startOfDay } from '../../core/time/zone.js'
import { snapToSlot } from './snap.js'

const DEFAULT_DURATION_MINUTES = 60
const MINUTES_PER_DAY = 1440

export type GestureMode = 'create' | 'move' | 'resize'

export type ResizeEdge = 'start' | 'end'

export interface GesturePoint {
    readonly date: ZonedDateTime
    readonly allDay: boolean
    readonly keepsTime?: boolean
    readonly resourceId?: string | null
}

export interface DraftRange {
    readonly start: ZonedDateTime
    readonly end: ZonedDateTime
    readonly allDay: boolean
    readonly resourceId?: string | null
}

export interface WallOffset {
    readonly days: number
    readonly minutes: number
}

export function minutesOfDay(date: ZonedDateTime): number {
    return date.hour * 60 + date.minute
}

export function wallOffset(from: ZonedDateTime, to: ZonedDateTime): WallOffset {
    return {
        days: toCalendarDate(to).compare(toCalendarDate(from)),
        minutes: minutesOfDay(to) - minutesOfDay(from)
    }
}

export function shiftWall(date: ZonedDateTime, offset: WallOffset): ZonedDateTime {
    const byDays = offset.days === 0 ? date : date.add({ days: offset.days })
    return offset.minutes === 0 ? byDays : byDays.add({ minutes: offset.minutes })
}

function shiftClock(date: ZonedDateTime, offset: WallOffset): ZonedDateTime {
    if (offset.minutes === 0) return shiftWall(date, offset)
    const minutes = minutesOfDay(date) + offset.minutes
    const carried = Math.floor(minutes / MINUTES_PER_DAY)
    const day = startOfDay(date).add({ days: offset.days + carried })
    return atClockMinutes(day, minutes - carried * MINUTES_PER_DAY)
}

export function lastCoveredDay(end: ZonedDateTime): ZonedDateTime {
    return startOfDay(end.subtract({ milliseconds: 1 }))
}

export function slotSelection(point: GesturePoint, slotMinutes: number): SlotSelection {
    return selectionOf(createDraft(point, point, slotMinutes))
}

export function selectionOf({ start, end, allDay, resourceId }: DraftRange): SlotSelection {
    return { start, end, allDay, ...(resourceId && { resourceId }) }
}

export function createDraft(
    anchor: GesturePoint,
    current: GesturePoint,
    slotMinutes: number
): DraftRange {
    return { ...drawnRange(anchor, current, slotMinutes), ...inResource(anchor.resourceId) }
}

function inResource(resourceId: string | null | undefined): Pick<DraftRange, 'resourceId'> {
    return resourceId === undefined ? {} : { resourceId }
}

function drawnRange(anchor: GesturePoint, current: GesturePoint, slotMinutes: number): DraftRange {
    if (anchor.allDay) {
        const [first, last] = order(startOfDay(anchor.date), startOfDay(current.date))
        return { start: first, end: endOfDay(last), allDay: true }
    }
    const [first, last] = order(
        snapToSlot(anchor.date, slotMinutes),
        snapToSlot(current.date, slotMinutes)
    )
    const end = last.compare(first) === 0 ? first.add({ minutes: slotMinutes }) : last
    return { start: first, end, allDay: false }
}

export interface MoveOptions {
    readonly slotMinutes: number
    readonly defaultMinutes?: number
}

export function moveDraft(
    event: Pick<SchedulerEvent, 'start' | 'end' | 'allDay' | 'resourceId'>,
    anchor: GesturePoint,
    current: GesturePoint,
    options: MoveOptions
): DraftRange {
    return {
        ...movedRange(event, anchor, current, options),
        ...inResource(targetResource(event, anchor, current))
    }
}

function targetResource(
    event: Pick<SchedulerEvent, 'resourceId'>,
    anchor: GesturePoint,
    current: GesturePoint
): string | null | undefined {
    if (current.resourceId === undefined) return undefined
    return current.resourceId === anchor.resourceId
        ? (event.resourceId ?? null)
        : current.resourceId
}

function movedRange(
    event: Pick<SchedulerEvent, 'start' | 'end' | 'allDay'>,
    anchor: GesturePoint,
    current: GesturePoint,
    options: MoveOptions
): DraftRange {
    const wasAllDay = event.allDay === true
    if (wasAllDay && current.allDay) return moveWholeDays(event, anchor, current)
    if (wasAllDay) {
        return dropIntoTimeGrid(
            current,
            options.slotMinutes,
            options.defaultMinutes ?? DEFAULT_DURATION_MINUTES
        )
    }
    const alongAllDayRow = anchor.allDay && isWholeDay(event)
    if (current.allDay && (current.keepsTime || alongAllDayRow)) {
        return moveByDays(event, anchor, current)
    }
    if (current.allDay) return dropIntoAllDay(event, anchor, current)
    return moveTimed(event, anchor, current, options.slotMinutes)
}

function moveWholeDays(
    event: Pick<SchedulerEvent, 'start' | 'end'>,
    anchor: GesturePoint,
    current: GesturePoint
): DraftRange {
    const days = wallOffset(anchor.date, current.date).days
    return {
        start: startOfDay(shiftWall(event.start, { days, minutes: 0 })),
        end: shiftWall(event.end, { days, minutes: 0 }),
        allDay: true
    }
}

function dropIntoTimeGrid(
    current: GesturePoint,
    slotMinutes: number,
    defaultMinutes: number
): DraftRange {
    const start = snapToSlot(current.date, slotMinutes)
    return { start, end: start.add({ minutes: defaultMinutes }), allDay: false }
}

function moveByDays(
    event: Pick<SchedulerEvent, 'start' | 'end'>,
    anchor: GesturePoint,
    current: GesturePoint
): DraftRange {
    const days = wallOffset(anchor.date, current.date).days
    return {
        start: shiftWall(event.start, { days, minutes: 0 }),
        end: shiftWall(event.end, { days, minutes: 0 }),
        allDay: false
    }
}

function dropIntoAllDay(
    event: Pick<SchedulerEvent, 'start' | 'end'>,
    anchor: GesturePoint,
    current: GesturePoint
): DraftRange {
    const days = wallOffset(anchor.date, current.date).days
    const start = startOfDay(shiftWall(event.start, { days, minutes: 0 }))
    const coveredDays = wallOffset(event.start, endOfDay(lastCoveredDay(event.end))).days
    return { start, end: startOfDay(start.add({ days: coveredDays })), allDay: true }
}

function moveTimed(
    event: Pick<SchedulerEvent, 'start' | 'end'>,
    anchor: GesturePoint,
    current: GesturePoint,
    slotMinutes: number
): DraftRange {
    const offset = wallOffset(anchor.date, current.date)
    const start = snapToSlot(shiftClock(event.start, offset), slotMinutes)
    const duration = wallOffset(event.start, event.end)
    return { start, end: shiftWall(start, duration), allDay: false }
}

export function resizeDraft(
    event: Pick<SchedulerEvent, 'start' | 'end' | 'allDay'>,
    edge: ResizeEdge,
    current: GesturePoint,
    slotMinutes: number
): DraftRange {
    const allDay = event.allDay === true
    if (!allDay && current.allDay) return resizeByDays(event, edge, current, slotMinutes)
    if (edge === 'end') {
        const floor = allDay ? endOfDay(event.start) : event.start.add({ minutes: slotMinutes })
        const target = allDay ? endOfDay(current.date) : snapToSlot(current.date, slotMinutes)
        return { start: event.start, end: latest(target, floor), allDay }
    }
    const ceiling = allDay
        ? startOfDay(event.end.subtract({ days: 1 }))
        : event.end.subtract({ minutes: slotMinutes })
    const target = allDay ? startOfDay(current.date) : snapToSlot(current.date, slotMinutes)
    return { start: earliest(target, ceiling), end: event.end, allDay }
}

function resizeByDays(
    event: Pick<SchedulerEvent, 'start' | 'end'>,
    edge: ResizeEdge,
    current: GesturePoint,
    slotMinutes: number
): DraftRange {
    if (edge === 'end') {
        const days = wallOffset(lastCoveredDay(event.end), current.date).days
        const target = shiftWall(event.end, { days, minutes: 0 })
        const floor = event.start.add({ minutes: slotMinutes })
        return { start: event.start, end: latest(target, floor), allDay: false }
    }
    const days = wallOffset(startOfDay(event.start), startOfDay(current.date)).days
    const target = shiftWall(event.start, { days, minutes: 0 })
    const ceiling = event.end.subtract({ minutes: slotMinutes })
    return { start: earliest(target, ceiling), end: event.end, allDay: false }
}

export function applyDraft<T>(event: SchedulerEvent<T>, draft: DraftRange): SchedulerEvent<T> {
    const { start, end, allDay, resourceId } = draft
    const moved = { ...event, start, end, allDay }
    return resourceId === undefined ? moved : { ...moved, resourceId: resourceId ?? undefined }
}

export function isUnchanged(
    event: Pick<SchedulerEvent, 'start' | 'end' | 'allDay' | 'resourceId'>,
    draft: DraftRange
): boolean {
    const staysInResource =
        draft.resourceId === undefined || draft.resourceId === (event.resourceId ?? null)
    return (
        staysInResource &&
        event.start.compare(draft.start) === 0 &&
        event.end.compare(draft.end) === 0 &&
        (event.allDay === true) === draft.allDay
    )
}

function order(a: ZonedDateTime, b: ZonedDateTime): [ZonedDateTime, ZonedDateTime] {
    return a.compare(b) <= 0 ? [a, b] : [b, a]
}

function latest(a: ZonedDateTime, b: ZonedDateTime): ZonedDateTime {
    return a.compare(b) >= 0 ? a : b
}

function earliest(a: ZonedDateTime, b: ZonedDateTime): ZonedDateTime {
    return a.compare(b) <= 0 ? a : b
}

import type { SchedulerEvent } from '../../types/event.types.js'
import type { GridRow, LayoutContext, TimelinePosition } from '../../types/layout.types.js'
import { assignLanes } from './lanes.js'
import { rowResourceId } from './resources.js'
import {
    createTimelineAxis,
    type AxisSpan,
    type TimelineAxis,
    type TimelineUnit
} from './timeline-axis.js'

interface PlacedEvent<T> extends AxisSpan {
    readonly event: SchedulerEvent<T>
    readonly rowIndex: number
}

export interface BusyBar {
    readonly left: number
    readonly width: number
    readonly count: number
}

type RowLookup = (resourceId: string | undefined) => number

export function layoutTimeline<T>(
    events: readonly SchedulerEvent<T>[],
    context: LayoutContext,
    unit: TimelineUnit
): TimelinePosition<T>[] {
    const rows = context.rows ?? []
    const axis = createTimelineAxis(context.days, context.scale, unit)
    const rowOf = rowLookup(rows)
    const inRows: PlacedEvent<T>[][] = rows.map(() => [])
    for (const event of events) {
        const rowIndex = rowOf(event.resourceId)
        const span = rowIndex === -1 ? null : axis.place(event)
        if (span) inRows[rowIndex].push({ ...widened(span, axis), event, rowIndex })
    }
    return inRows.flatMap((placed, rowIndex) => {
        const lanes = foregroundLanes(placed)
        const resourceId = rowResourceId(rows[rowIndex])
        return placed.map((span) => toPosition(span, { lanes, resourceId, axis }))
    })
}

function rowLookup(rows: readonly GridRow[]): RowLookup {
    const indexes = new Map<string | null, number>()
    rows.forEach((row, index) => {
        indexes.set(rowResourceId(row), index)
        for (const id of row.hiddenIds) indexes.set(id, -1)
    })
    return (resourceId) => indexes.get(resourceId ?? null) ?? indexes.get(null) ?? -1
}

function widened(span: AxisSpan, { shortest, length }: TimelineAxis): AxisSpan {
    if (span.to - span.from >= shortest) return span
    const from = Math.min(span.from, length - shortest)
    return { ...span, from, to: from + shortest }
}

function foregroundLanes<T>(placed: readonly PlacedEvent<T>[]): Map<PlacedEvent<T>, number> {
    const foreground = placed.filter(({ event }) => !event.background)
    const lanes = assignLanes(
        foreground.map(({ from, to }) => ({ startColumn: from, endColumn: to }))
    )
    return new Map(foreground.map((span, index) => [span, lanes[index]]))
}

interface RowPlacement<T> {
    readonly lanes: ReadonlyMap<PlacedEvent<T>, number>
    readonly resourceId: string | null
    readonly axis: TimelineAxis
}

function toPosition<T>(
    span: PlacedEvent<T>,
    { lanes, resourceId, axis }: RowPlacement<T>
): TimelinePosition<T> {
    const { event, rowIndex, from, to, continuesBefore, continuesAfter } = span
    return {
        kind: 'timeline',
        event,
        rowIndex,
        resourceId,
        lane: lanes.get(span) ?? 0,
        left: from / axis.length,
        width: (to - from) / axis.length,
        continuesBefore,
        continuesAfter
    }
}

export function busyBars(
    events: readonly SchedulerEvent[],
    rows: readonly GridRow[],
    axis: TimelineAxis
): Map<number, BusyBar[]> {
    const holder = new Map<string, number>()
    rows.forEach(({ hiddenIds }, index) => hiddenIds.forEach((id) => holder.set(id, index)))
    const spans = new Map<number, AxisSpan[]>()
    if (holder.size === 0) return new Map()
    for (const event of events) {
        const row = holder.get(event.resourceId ?? '')
        const span = row === undefined || event.background ? null : axis.place(event)
        if (row === undefined || !span) continue
        const inRow = spans.get(row) ?? []
        inRow.push(widened(span, axis))
        spans.set(row, inRow)
    }
    return new Map([...spans].map(([row, inRow]) => [row, mergeSpans(inRow, axis.length)]))
}

function mergeSpans(spans: readonly AxisSpan[], length: number): BusyBar[] {
    const merged: { from: number; to: number; count: number }[] = []
    for (const { from, to } of [...spans].sort((a, b) => a.from - b.from)) {
        const last = merged.at(-1)
        if (last && from <= last.to) {
            last.to = Math.max(last.to, to)
            last.count += 1
        } else merged.push({ from, to, count: 1 })
    }
    return merged.map(({ from, to, count }) => ({
        left: from / length,
        width: (to - from) / length,
        count
    }))
}

export function ghostLane<T>(
    ghost: TimelinePosition<T>,
    inRow: readonly TimelinePosition<T>[]
): number {
    const taken = new Set<number>()
    let own: number | null = null
    for (const position of inRow) {
        if (position.event.background) continue
        if (position.event.id === ghost.event.id) own = position.lane
        else if (sharesTime(position, ghost)) taken.add(position.lane)
    }
    if (own !== null && !taken.has(own)) return own
    let lane = 0
    while (taken.has(lane)) lane += 1
    return lane
}

const EPSILON = 1e-9

function sharesTime<T>(a: TimelinePosition<T>, b: TimelinePosition<T>): boolean {
    return a.left + a.width > b.left + EPSILON && b.left + b.width > a.left + EPSILON
}

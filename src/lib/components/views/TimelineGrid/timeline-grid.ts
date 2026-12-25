import { parseZonedDateTime, type ZonedDateTime } from '@internationalized/date'
import { rowResourceId } from '../../../core/layout/resources.js'
import { rowsBetween } from '../../../core/layout/row-window.js'
import type { TimelineAxis, TimelineUnit } from '../../../core/layout/timeline-axis.js'
import { ghostLane } from '../../../core/layout/timeline.js'
import { isBusinessDay, openMinutes, parseClock } from '../../../core/time/day-flags.js'
import { formatHour } from '../../../core/time/format.js'
import type {
    GridRow,
    PositionedEvent,
    TimelinePosition,
    TimeScale
} from '../../../types/layout.types.js'
import type { BusinessHours, Holiday } from '../../../types/range.types.js'

export const LANE_HEIGHT = 28
export const LABEL_WIDTH = 208
export const COMPACT_LABEL_WIDTH = 112
export const FALLBACK_HEIGHT = 640

const PRINTED_AXIS_WIDTH = 480
const TICK_WIDTH = 34
const TICK_STEPS: readonly number[] = [1, 2, 3, 4, 6, 12]
const LANE_PITCH = LANE_HEIGHT + 4
const ROW_PADDING = 8
const WINDOW_MARGIN = 240
const MINUTES_PER_HOUR = 60
const DEFAULT_SCROLL_HOUR = 7

export interface RowContent<T> {
    foreground: TimelinePosition<T>[]
    background: TimelinePosition<T>[]
    lanes: number
}

export interface AxisBlock {
    left: number
    width: number
}

export interface AxisTick {
    key: number
    left: number
    label: string
}

export function timelinePositions<T>(
    positioned: readonly PositionedEvent<T>[]
): TimelinePosition<T>[] {
    return positioned.filter((p): p is TimelinePosition<T> => p.kind === 'timeline')
}

export function rowContents<T>(
    positions: readonly TimelinePosition<T>[],
    rowCount: number
): RowContent<T>[] {
    const contents: RowContent<T>[] = Array.from({ length: rowCount }, () => ({
        foreground: [],
        background: [],
        lanes: 0
    }))
    for (const position of positions) {
        const content = contents.at(position.rowIndex)
        if (!content) continue
        if (position.event.background) {
            content.background.push(position)
            continue
        }
        content.foreground.push(position)
        content.lanes = Math.max(content.lanes, position.lane + 1)
    }
    return contents
}

export function placeGhost<T>(
    positioned: readonly PositionedEvent<T>[],
    contents: readonly RowContent<T>[]
): TimelinePosition<T> | null {
    const [ghost] = timelinePositions(positioned)
    if (!ghost) return null
    return { ...ghost, lane: ghostLane(ghost, contents[ghost.rowIndex]?.foreground ?? []) }
}

export interface HoldInput<T> {
    rows: readonly GridRow[]
    contents: readonly RowContent<T>[]
    ghost: TimelinePosition<T> | null
}

export function createLaneHold<T>(): (input: HoldInput<T>) => number[] {
    const grown = new Map<string, number>()
    return ({ rows, contents, ghost }) => {
        if (!ghost) grown.clear()
        const under = ghost && rows.at(ghost.rowIndex)
        if (under) {
            const key = rowKey(under)
            grown.set(key, Math.max(grown.get(key) ?? 0, ghost.lane + 1))
        }
        return contents.map(({ lanes }, index) =>
            Math.max(lanes, grown.get(rowKey(rows[index])) ?? 0)
        )
    }
}

export function rowHeight(lanes: number): number {
    return Math.max(lanes, 1) * LANE_PITCH + 2 * ROW_PADDING - (LANE_PITCH - LANE_HEIGHT)
}

export function laneTop(lane: number): number {
    return ROW_PADDING + lane * LANE_PITCH
}

export interface MountedInput {
    offsets: readonly number[]
    scrollTop: number
    height: number
    pinned: readonly number[]
    printing?: boolean
}

export function mountedRows({
    offsets,
    scrollTop,
    height,
    pinned,
    printing
}: MountedInput): number[] {
    const rowCount = offsets.length - 1
    if (rowCount === 0) return []
    if (printing) return Array.from({ length: rowCount }, (_, row) => row)
    const { first, last } = rowsBetween(
        offsets,
        scrollTop - WINDOW_MARGIN,
        scrollTop + height + WINDOW_MARGIN
    )
    const inWindow = Array.from({ length: last - first + 1 }, (_, i) => first + i)
    const outside = pinned.filter((row) => row < rowCount && (row < first || row > last))
    return [...new Set([...inWindow, ...outside])].sort((a, b) => a - b)
}

export function rowKey(row: GridRow): string {
    const id = rowResourceId(row)
    return id === null ? '-' : `/${id}`
}

export function dayPart(minutes: number, scale: TimeScale): number {
    const first = scale.startHour * MINUTES_PER_HOUR
    const length = scale.endHour * MINUTES_PER_HOUR - first
    return Math.min(Math.max((minutes - first) / length, 0), 1)
}

export function slotsPerDay(scale: TimeScale): number {
    return ((scale.endHour - scale.startHour) * MINUTES_PER_HOUR) / scale.slotMinutes
}

export function slotLines(scale: TimeScale, unit: TimelineUnit, rtl: boolean): string | undefined {
    if (unit === 'day') return undefined
    const slot = `${100 / slotsPerDay(scale)}%`
    const line = 'color-mix(in oklab, var(--color-outline-variant) 35%, transparent)'
    return `repeating-linear-gradient(to ${rtl ? 'left' : 'right'} in srgb, transparent 0 calc(${slot} - 1px), ${line} calc(${slot} - 1px) ${slot})`
}

export function printedTickStep({ startHour, endHour }: TimeScale, dayCount: number): number {
    const hours = endHour - startHour
    const perDay = PRINTED_AXIS_WIDTH / dayCount / TICK_WIDTH
    return TICK_STEPS.find((step) => hours / step <= perDay) ?? hours
}

export function hourTicks(
    scale: TimeScale,
    locale: string,
    hour12: boolean | undefined,
    minStep = 1
): AxisTick[] {
    const step = Math.max(Math.round(scale.slotMinutes / MINUTES_PER_HOUR), minStep)
    const steps = (scale.endHour - scale.startHour) / step
    const count = step === minStep ? Math.max(Math.floor(steps), 1) : Math.ceil(steps)
    return Array.from({ length: count }, (_, i) => {
        const hour = scale.startHour + i * step
        const clock = parseZonedDateTime(`2000-01-03T${String(hour).padStart(2, '0')}:00[UTC]`)
        return {
            key: hour,
            left: dayPart(hour * MINUTES_PER_HOUR, scale),
            label: formatHour(clock, locale, hour12)
        }
    })
}

export interface ClosedInput {
    day: ZonedDateTime
    scale: TimeScale
    unit: TimelineUnit
    hours: BusinessHours | undefined
    holidays: ReadonlyMap<string, Holiday>
}

export function closedBlocks({ day, scale, unit, hours, holidays }: ClosedInput): AxisBlock[] {
    if (!hours) return []
    if (!isBusinessDay(day, hours)) return [{ left: 0, width: 1 }]
    const minutes = unit === 'day' ? null : openMinutes(day, hours, holidays)
    if (!minutes) return []
    const open = dayPart(minutes.open, scale)
    const close = dayPart(minutes.close, scale)
    return [
        { left: 0, width: open },
        { left: close, width: 1 - close }
    ].filter(({ width }) => width > 0)
}

export function nowPart(now: ZonedDateTime, axis: TimelineAxis): number | null {
    const span = axis.place({ start: now, end: now.add({ minutes: 1 }) })
    return span && !span.continuesBefore ? span.from / axis.length : null
}

export interface OpeningInput<T> {
    now: number | null
    positions: readonly TimelinePosition<T>[]
    scale: TimeScale
    unit: TimelineUnit
    dayCount: number
    hours: BusinessHours | undefined
}

export function openingPart<T>(input: OpeningInput<T>): number {
    const { now, positions, scale, unit, dayCount, hours } = input
    if (now !== null) return now
    const starts = positions.filter((p) => !p.continuesBefore).map((p) => p.left)
    if (starts.length > 0) return Math.min(...starts)
    if (unit === 'day') return 0
    const opening = hours ? parseClock(hours.start) : { hour: DEFAULT_SCROLL_HOUR, minute: 0 }
    return dayPart(opening.hour * MINUTES_PER_HOUR + opening.minute, scale) / dayCount
}

export interface FocusInput {
    dayIndex: number
    minutes: number | null
    scale: TimeScale
    dayCount: number
}

export function focusBlock({ dayIndex, minutes, scale, dayCount }: FocusInput): AxisBlock {
    if (minutes === null) return { left: dayIndex / dayCount, width: 1 / dayCount }
    const from = dayPart(minutes, scale)
    const to = dayPart(minutes + scale.slotMinutes, scale)
    return { left: (dayIndex + from) / dayCount, width: (to - from) / dayCount }
}

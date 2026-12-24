import { parseZonedDateTime, type ZonedDateTime } from '@internationalized/date'
import { insertSpans, overflowByCell } from '../../../core/layout/spans.js'
import { isBusinessDay, isoDate, parseClock } from '../../../core/time/day-flags.js'
import { formatHourParts } from '../../../core/time/format.js'
import type {
    PositionedEvent,
    SpanPosition,
    TimePosition,
    TimeScale
} from '../../../types/layout.types.js'
import type { SchedulerContext } from '../../../types/context.types.js'
import type { BusinessHours, Holiday } from '../../../types/range.types.js'
import type { ViewPreview } from '../../../types/view.types.js'
import { timeGridVariants } from './time-grid.variants.js'

export const COMPACT_ALL_DAY_ROWS = 2
export const COMPACT_HEIGHT = 38
export const TINY_HEIGHT = 20
export const TINY_CHIP = 'justify-center py-0 text-[10px] leading-3'
export const BODY_COLUMNS = '4rem minmax(0, 1fr)'

const DEFAULT_SCROLL_HOUR = 7
const NOW_LABEL_CLEARANCE = 12
const MINUTES_PER_HOUR = 60

const tints = timeGridVariants()

export interface PixelBlock {
    top: number
    height: number
}

export interface DayLayers<T> {
    background: TimePosition<T>[]
    foreground: TimePosition<T>[]
}

export interface AllDayLayout<T> {
    all: SpanPosition<T>[]
    spans: SpanPosition<T>[]
    ghosts: SpanPosition<T>[]
    laneCount: number
    overflow: ReadonlyMap<number, number>
}

export interface HourLabel {
    hour: number
    top: number
    parts: ReturnType<typeof formatHourParts>
}

export interface ScrollInput<T> {
    timed: readonly TimePosition<T>[]
    firstDay: ZonedDateTime
    scale: TimeScale
    nowTop: number | null
    businessHours: BusinessHours | undefined
    single: boolean
}

export function dayColumns(count: number): string {
    return `repeat(${count}, minmax(0, 1fr))`
}

export function headerColumns(count: number): string {
    return `4rem ${dayColumns(count)}`
}

function hourHeight(scale: TimeScale): number {
    return scale.slotHeight * (MINUTES_PER_HOUR / scale.slotMinutes)
}

export function gridLines(scale: TimeScale): string {
    const hour = hourHeight(scale)
    return `repeating-linear-gradient(to bottom, transparent 0 ${hour - 1}px, color-mix(in oklab, var(--color-outline-variant) 45%, transparent) ${hour - 1}px ${hour}px)`
}

export function slotTop(minutes: number, scale: TimeScale): number {
    return ((minutes - scale.startHour * MINUTES_PER_HOUR) / scale.slotMinutes) * scale.slotHeight
}

export function splitPositions<T>(positioned: readonly PositionedEvent<T>[]) {
    return {
        spans: positioned.filter((p): p is SpanPosition<T> => p.kind === 'span'),
        timed: positioned.filter((p): p is TimePosition<T> => p.kind === 'time')
    }
}

export function layersByDay<T>(
    timed: readonly TimePosition<T>[],
    dayCount: number
): DayLayers<T>[] {
    return Array.from({ length: dayCount }, (_, dayIndex) => {
        const inDay = timed.filter((p) => p.dayIndex === dayIndex)
        return {
            background: inDay.filter((p) => p.event.background),
            foreground: inDay.filter((p) => !p.event.background)
        }
    })
}

export function draggedEventId<T>(preview: ViewPreview<T> | null): string | null {
    return preview?.kind === 'create' ? null : (preview?.event.id ?? null)
}

export interface AllDayInput<T> {
    spans: SpanPosition<T>[]
    preview: ViewPreview<T> | null
    maxRows: number | null
    dayCount: number
}

export function allDayLayout<T>({
    spans,
    preview,
    maxRows,
    dayCount
}: AllDayInput<T>): AllDayLayout<T> {
    const maxLanes = maxRows === null ? Infinity : Math.max(Math.floor(maxRows), 1)
    const draggingId = draggedEventId(preview)
    const previewSpans = splitPositions(preview?.positioned ?? []).spans
    const inserted = preview
        ? insertSpans(spans, previewSpans, draggingId, maxLanes)
        : { spans, ghosts: [] }
    const lifted = spans.filter((span) => span.event.id === draggingId)
    const lanes = [...inserted.spans, ...inserted.ghosts].map((span) => span.lane + 1)
    return {
        all: inserted.spans,
        spans: [...inserted.spans, ...lifted].filter((span) => span.lane < maxLanes),
        ghosts: inserted.ghosts,
        laneCount: Math.min(Math.max(...lanes, 0), maxLanes),
        overflow: overflowByCell(inserted.spans, maxLanes, dayCount)
    }
}

export function showsAllDayRow<T>(
    mode: SchedulerContext['allDayRow'],
    layout: AllDayLayout<T>,
    preview: ViewPreview<T> | null
): boolean {
    if (mode !== 'auto') return mode === 'always'
    const holdsEvents = layout.spans.length > 0 || layout.ghosts.length > 0
    return holdsEvents || preview?.kind === 'move' || preview?.external === true
}

export function columnTint(isHoliday: boolean, isToday: boolean): string[] {
    return [isHoliday ? tints.holidayColumn() : '', isToday ? tints.todayColumn() : '']
}

export function offHoursBlocks(
    day: ZonedDateTime,
    scale: TimeScale,
    hours: BusinessHours | undefined,
    holidays: ReadonlyMap<string, Holiday>
): PixelBlock[] {
    if (!hours || holidays.has(isoDate(day)) || !isBusinessDay(day, hours)) return []
    const open = clampPixel(scale.toPixel(day.set(parseClock(hours.start))), scale)
    const close = clampPixel(scale.toPixel(day.set(parseClock(hours.end))), scale)
    return [
        { top: 0, height: open },
        { top: close, height: scale.dayHeight - close }
    ].filter((block) => block.height > 0)
}

export function hourLabels(
    scale: TimeScale,
    locale: string,
    hour12: boolean | undefined,
    nowTop: number | null
): HourLabel[] {
    return Array.from({ length: scale.endHour - scale.startHour - 1 }, (_, i) => {
        const hour = scale.startHour + i + 1
        const clock = parseZonedDateTime(`2000-01-03T${String(hour).padStart(2, '0')}:00[UTC]`)
        return {
            hour,
            top: (hour - scale.startHour) * hourHeight(scale),
            parts: formatHourParts(clock, locale, hour12)
        }
    }).filter((label) => nowTop === null || Math.abs(label.top - nowTop) >= NOW_LABEL_CLEARANCE)
}

export function scrollTop<T>(input: ScrollInput<T>): number {
    const starts = input.timed.filter((p) => p.segmentStart.compare(p.event.start) === 0)
    const first = starts.length > 0 ? Math.min(...starts.map((p) => p.top)) : null
    const opening = input.businessHours
        ? parseClock(input.businessHours.start)
        : { hour: DEFAULT_SCROLL_HOUR, minute: 0 }
    const fallback = input.scale.toPixel(input.firstDay.set(opening))
    const target = input.single
        ? (first ?? input.nowTop ?? fallback)
        : (input.nowTop ?? first ?? fallback)
    return Math.max(target - hourHeight(input.scale) / 2, 0)
}

export function ghostColumn<T>(position: TimePosition<T>, dayCount: number) {
    return {
        start: `${((position.dayIndex + position.left) * 100) / dayCount}%`,
        width: `${(position.width * 100) / dayCount}%`
    }
}

export function nowOffset(now: ZonedDateTime, scale: TimeScale): number | null {
    const pixel = scale.toPixel(now)
    return pixel < 0 || pixel > scale.dayHeight ? null : pixel
}

function clampPixel(pixel: number, scale: TimeScale): number {
    return Math.min(Math.max(pixel, 0), scale.dayHeight)
}

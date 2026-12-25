import { parseZonedDateTime, type ZonedDateTime } from '@internationalized/date'
import { columnOf, columnResourceId } from '../../../core/layout/columns.js'
import { insertSpans, overflowByCell } from '../../../core/layout/spans.js'
import { isoDate, openMinutes, parseClock } from '../../../core/time/day-flags.js'
import { formatHourParts } from '../../../core/time/format.js'
import type { SchedulerResource } from '../../../types/event.types.js'
import type {
    GridColumn,
    PositionedEvent,
    SpanPosition,
    TimePosition,
    TimeScale
} from '../../../types/layout.types.js'
import type { SchedulerContext } from '../../../types/context.types.js'
import type { BusinessHours, Holiday } from '../../../types/range.types.js'
import type { ViewPreview } from '../../../types/view.types.js'
import { timeGridVariants } from './time-grid.variants.js'

const COMPACT_ALL_DAY_ROWS = 2
export const COMPACT_HEIGHT = 38
export const TINY_HEIGHT = 20
export const TINY_CHIP =
    'justify-center py-0 text-[10px] leading-3 print:text-[8px] print:leading-none'
export const BODY_COLUMNS = '4rem minmax(0, 1fr)'

const SPLIT_COLUMN = '8rem'
const PRINTED_EVENT_HEIGHT = 10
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

export interface ViewColumn extends Omit<GridColumn, 'resource' | 'parents'> {
    key: string
    resource?: SchedulerResource | null
}

export interface ResourceHeading {
    key: string
    resource: SchedulerResource | null
    isParent: boolean
    level: number
    start: number
    span: number
}

export interface ResourceHeadings {
    levels: number
    cells: ResourceHeading[]
}

export function viewColumns(
    days: readonly ZonedDateTime[],
    columns: readonly GridColumn[] | undefined
): ViewColumn[] {
    if (!columns) return days.map((day, dayIndex) => ({ key: isoDate(day), day, dayIndex }))
    return columns.map(({ day, dayIndex, resource }) => ({
        key: `${isoDate(day)}${columnKey({ resource })}`,
        day,
        dayIndex,
        resource
    }))
}

function columnKey(column: Pick<GridColumn, 'resource'>): string {
    const id = columnResourceId(column)
    return id === null ? '/' : `/${id}/`
}

export function resourceHeadings(
    columns: readonly GridColumn[],
    dayCount: number
): ResourceHeadings {
    const groups = columns.filter(({ dayIndex }) => dayIndex === 0)
    const depth = Math.max(...groups.map(({ parents }) => parents.length), 0)
    const cells: ResourceHeading[] = []
    groups.forEach(({ resource, parents }, index) => {
        const start = index * dayCount
        parents.forEach((parent, level) => {
            const last = cells.findLast((cell) => cell.isParent && cell.level === level)
            const continues = last?.resource?.id === parent.id && last.start + last.span === start
            if (continues) last.span += dayCount
            else {
                const key = `parent:${level}:${start}`
                cells.push({ key, resource: parent, isParent: true, level, start, span: dayCount })
            }
        })
        cells.push({
            key: `leaf:${start}`,
            resource,
            isParent: false,
            level: parents.length,
            start,
            span: dayCount
        })
    })
    return { levels: depth + 1, cells }
}

export function splitColumns(count: number, printing: boolean): string {
    return printing ? dayColumns(count) : `repeat(${count}, minmax(${SPLIT_COLUMN}, 1fr))`
}

export function splitHeaderColumns(count: number, printing: boolean): string {
    return `4rem ${splitColumns(count, printing)}`
}

export function splitWidth(count: number): string {
    return `calc(4rem + ${count} * ${SPLIT_COLUMN})`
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
    return `repeating-linear-gradient(to bottom in srgb, transparent 0 ${hour - 1}px, color-mix(in oklab, var(--color-outline-variant) 45%, transparent) ${hour - 1}px ${hour}px)`
}

export function eventHeight(height: number, scale: TimeScale, printing: boolean): number {
    return Math.max(height, scale.slotHeight / 2, printing ? PRINTED_EVENT_HEIGHT : 0)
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
    columnCount: number
): DayLayers<T>[] {
    const layers: DayLayers<T>[] = Array.from({ length: columnCount }, () => ({
        background: [],
        foreground: []
    }))
    for (const position of timed) {
        const inColumn = layers.at(columnOf(position))
        const layer = position.event.background ? inColumn?.background : inColumn?.foreground
        layer?.push(position)
    }
    return layers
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

export function shownAllDayRows({
    allDayMaxRows,
    compact,
    printing
}: Pick<SchedulerContext, 'allDayMaxRows' | 'compact' | 'printing'>): number | null {
    if (printing || allDayMaxRows === null) return null
    return compact ? Math.min(allDayMaxRows, COMPACT_ALL_DAY_ROWS) : allDayMaxRows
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
    const minutes = hours && openMinutes(day, hours, holidays)
    if (!minutes) return []
    const open = clampPixel(slotTop(minutes.open, scale), scale)
    const close = clampPixel(slotTop(minutes.close, scale), scale)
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

export function ghostColumn<T>(position: TimePosition<T>, columnCount: number) {
    return {
        start: `${((columnOf(position) + position.left) * 100) / columnCount}%`,
        width: `${(position.width * 100) / columnCount}%`
    }
}

export function nowOffset(now: ZonedDateTime, scale: TimeScale): number | null {
    const pixel = scale.toPixel(now)
    return pixel < 0 || pixel > scale.dayHeight ? null : pixel
}

function clampPixel(pixel: number, scale: TimeScale): number {
    return Math.min(Math.max(pixel, 0), scale.dayHeight)
}

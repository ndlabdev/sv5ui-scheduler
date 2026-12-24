import type { ZonedDateTime } from '@internationalized/date'
import type { SchedulerContext } from './context.types.js'
import type { SchedulerEvent, SchedulerResource } from './event.types.js'
import type { DateRange } from './range.types.js'

/**
 * Maps wall-clock time to pixels along a day column and back. One instance
 * per rendered range; views, layouts and interactions share it so a pixel
 * means the same clock time in every column.
 *
 * The axis is wall clock, not elapsed time: 09:00 sits at the same pixel on
 * every day, including the days a time zone skips or repeats an hour. On such
 * a day an event crossing the change is drawn by its clock times, which is
 * what calendars users already know do.
 */
export interface TimeScale {
    /**
     * Minutes per grid slot. Snapping rounds to multiples of this.
     */
    readonly slotMinutes: number

    /**
     * Height of one slot in pixels.
     */
    readonly slotHeight: number

    /**
     * First hour drawn in a day column, from `0`.
     */
    readonly startHour: number

    /**
     * Hour a day column ends at, up to `24`.
     */
    readonly endHour: number

    /**
     * Height of every day column: the visible hours, in slots.
     */
    readonly dayHeight: number

    /**
     * Pixel offset of `date` inside its day column, from its clock time.
     * Negative before `startHour` and past `dayHeight` after `endHour`.
     */
    toPixel(date: ZonedDateTime): number

    /**
     * Clock time at `pixel` on the day of `dayStart`, rounded to the nearest
     * slot. A skipped time resolves forward; a repeated time resolves to its
     * first occurrence.
     */
    toDate(pixel: number, dayStart: ZonedDateTime): ZonedDateTime
}

/**
 * One column of a time grid that is split by resource: one resource on one
 * day. The days of a resource stand next to each other.
 */
export interface GridColumn {
    /**
     * Start of the day.
     */
    day: ZonedDateTime

    /**
     * Index of `day` in the rendered days.
     */
    dayIndex: number

    /**
     * `null` for the column of events that belong to none of the resources
     * shown.
     */
    resource: SchedulerResource | null

    /**
     * Resources above this one, the outermost first. The view draws them as
     * headers spanning their columns.
     */
    parents: SchedulerResource[]
}

/**
 * One row of a timeline: a resource, or the events that belong to none.
 */
export interface GridRow {
    /**
     * `null` for the row of events that belong to none of the resources.
     */
    resource: SchedulerResource | null

    /**
     * Resources above this one, the outermost first. Their number is the
     * depth of the row.
     */
    parents: SchedulerResource[]

    /**
     * Other resources name this one as their `parentId`.
     */
    hasChildren: boolean

    /**
     * Ids of every resource below this one while it is collapsed. Empty while
     * its children have rows of their own.
     */
    hiddenIds: string[]
}

/**
 * Placement of one event segment in the time grid, in one day column.
 * `top` and `height` are pixels from `TimeScale`; `left` and `width` are
 * fractions of the column width so columns can resize without relayout.
 */
export interface TimePosition<T = unknown> {
    kind: 'time'

    event: SchedulerEvent<T>

    /**
     * Index of the day column inside the rendered range.
     */
    dayIndex: number

    /**
     * Index of the column in `columns`. Set only while the grid is split by
     * resource; otherwise `dayIndex` is the column.
     */
    columnIndex?: number

    /**
     * Start of this segment, clipped to the day. Equals `event.start` unless
     * the event began on an earlier day.
     */
    segmentStart: ZonedDateTime

    /**
     * Exclusive end of this segment, clipped to the day.
     */
    segmentEnd: ZonedDateTime

    top: number

    height: number

    left: number

    width: number

    /**
     * Column assigned by the overlap solver, `0` first.
     */
    column: number

    /**
     * Number of columns in this segment's overlap cluster.
     */
    columns: number
}

/**
 * Placement of one event segment across whole-day cells: a row of the month
 * grid or the all-day row of the time grid. Columns are day indexes inside
 * the row, or indexes of `columns` while the grid is split by resource; `lane`
 * is the vertical slot within the row.
 */
export interface SpanPosition<T = unknown> {
    kind: 'span'

    event: SchedulerEvent<T>

    row: number

    lane: number

    startColumn: number

    /**
     * Exclusive.
     */
    endColumn: number

    /**
     * The event started before this row.
     */
    continuesBefore: boolean

    /**
     * The event ends after this row.
     */
    continuesAfter: boolean
}

/**
 * Placement of one event in a timeline, where time runs sideways and every
 * resource has a row. `left` and `width` are fractions of the whole axis,
 * measured from its start, so the axis can stretch without relayout.
 */
export interface TimelinePosition<T = unknown> {
    kind: 'timeline'

    event: SchedulerEvent<T>

    /**
     * Index of the row in `rows`.
     */
    rowIndex: number

    /**
     * Resource of that row, `null` for the row of events without one.
     */
    resourceId: string | null

    /**
     * Vertical slot within the row, `0` first. Events that share time stand in
     * different lanes. Background events take none and carry `0`.
     */
    lane: number

    left: number

    /**
     * At least the width a chip needs to be read and grabbed, so a very short
     * event is drawn longer than it is. Its lane accounts for that.
     */
    width: number

    /**
     * The start of the event is not drawn: it lies before the range, on a
     * hidden day or outside the visible hours.
     */
    continuesBefore: boolean

    /**
     * The end of the event is not drawn, for the same reasons.
     */
    continuesAfter: boolean
}

/**
 * Output of a `LayoutStrategy`: every visible segment with its placement.
 */
export type PositionedEvent<T = unknown> = TimePosition<T> | SpanPosition<T> | TimelinePosition<T>

/**
 * What a `LayoutStrategy` receives besides the events.
 */
export interface LayoutContext {
    scale: TimeScale

    /**
     * Start of each rendered day column, in order.
     */
    days: ZonedDateTime[]

    /**
     * Columns of a grid split by resource, in order. Omitted while every day
     * is one column.
     */
    columns?: GridColumn[]

    /**
     * Rows of a timeline, in order. Omitted in every other view.
     */
    rows?: GridRow[]

    /**
     * How many of `days` form one row. The month grid uses `7`; the time grid
     * puts all of its days in one row.
     */
    columnsPerRow: number

    scheduler: SchedulerContext
}

/**
 * Turns events for a range into placements. Implementations must be pure:
 * same inputs, same output, no DOM access.
 */
export interface LayoutStrategy {
    name: string

    layout<T>(
        events: SchedulerEvent<T>[],
        range: DateRange,
        context: LayoutContext
    ): PositionedEvent<T>[]
}

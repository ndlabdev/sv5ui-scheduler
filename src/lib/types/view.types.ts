import type { ZonedDateTime } from '@internationalized/date'
import type { Component, Snippet } from 'svelte'
import type { Attachment } from 'svelte/attachments'
import type { SchedulerContext } from './context.types.js'
import type { SchedulerEvent } from './event.types.js'
import type { GridFocus, InteractionPreview } from './interaction.types.js'
import type { GridColumn, GridRow, PositionedEvent, TimeScale } from './layout.types.js'
import type { DateRange } from './range.types.js'
import type {
    CellSnippetProps,
    EmptySnippetProps,
    EventDetailSnippetProps,
    EventSnippetProps,
    HeaderSnippetProps,
    ResourceHeaderSnippetProps,
    ResourceLabelSnippetProps
} from './snippet.types.js'

/**
 * Snippets an application may pass to override default rendering. Views
 * receive the same object and render whichever they support.
 */
export interface ViewSnippets<T = unknown> {
    event?: Snippet<[EventSnippetProps<T>]>

    cell?: Snippet<[CellSnippetProps]>

    header?: Snippet<[HeaderSnippetProps]>

    /**
     * Replaces the header of a resource in a view with one column for each.
     */
    resourceHeader?: Snippet<[ResourceHeaderSnippetProps]>

    /**
     * Replaces the label of a resource in a view with one row for each.
     */
    resourceLabel?: Snippet<[ResourceLabelSnippetProps]>

    /**
     * Replaces the message a view shows when the range holds no events. The
     * built-in week, day and agenda views centre it in the visible area; the
     * month and year grids show none, since their empty cells already read as
     * empty.
     */
    empty?: Snippet<[EmptySnippetProps]>

    /**
     * Extra content under the default details in an event's popover.
     */
    detail?: Snippet<[EventDetailSnippetProps<T>]>
}

/**
 * Everything a view component receives. A view is a plain component driven by
 * these props; it does not read scheduler context on its own, so it can be
 * rendered and tested on its own.
 */
export interface ViewProps<T = unknown> {
    /**
     * Name of the view being rendered, as registered.
     */
    view: string

    /**
     * Date the range was computed from, usually the day the user navigated to.
     */
    anchor: ZonedDateTime

    range: DateRange

    /**
     * Start of each day column the view draws, in order. Days in the
     * scheduler's `hiddenDays` are left out.
     */
    days: ZonedDateTime[]

    /**
     * Columns to draw when the view is split by resource, in order. Omitted
     * while every day is one column.
     */
    columns?: GridColumn[]

    /**
     * Rows to draw when the view has one per resource, in order. Omitted in
     * every other view.
     */
    rows?: GridRow[]

    /**
     * Hide the children of a resource, or show them again. Set with `rows`.
     */
    onToggleResource?: (resourceId: string) => void

    /**
     * How many of `days` form one row.
     */
    columnsPerRow: number

    /**
     * Events overlapping `range`, already normalised and expanded.
     */
    events: SchedulerEvent<T>[]

    scheduler: SchedulerContext

    scale: TimeScale

    /**
     * Placements produced by the view's layout strategy.
     */
    positioned: PositionedEvent<T>[]

    snippets: ViewSnippets<T>

    /**
     * Keyboard focus to draw, or `null` when the grid is not focused.
     */
    focus: GridFocus | null

    /**
     * Attachments to spread on the view's interactive surfaces. `grid` goes on
     * the element that receives pointer and keyboard input; `event` returns
     * one for each rendered event segment.
     */
    interactions: {
        grid: Attachment<HTMLElement>
        event: (position: PositionedEvent<T>) => Attachment<HTMLElement>
    }

    /**
     * Gesture in progress, to render as a ghost. `null` when idle.
     */
    preview: ViewPreview<T> | null

    selectedEventId: string | null

    /**
     * `true` while `source` is fetching the visible range. Views keep showing
     * what they have and hold back their empty state until it settles.
     */
    loading: boolean

    onSelectEvent: (eventId: string | null) => void

    /**
     * Show an event's details in a popover when it is clicked.
     */
    detailPopover: boolean

    /**
     * Delete an event through the mutation pipeline.
     */
    onDeleteEvent: (eventId: string) => void

    /**
     * Open an event's panel, when the scheduler has one to show. The popover
     * offers a button for it only while this is set.
     */
    onOpenEvent?: (eventId: string) => void

    /**
     * Move the scheduler to `date`, switching to `view` when given.
     */
    navigate: (date: ZonedDateTime, view?: string) => void
}

/**
 * Registers a named view. The built-in views are defined the same way.
 */
export interface ViewDefinition<T = unknown> {
    /**
     * Value of the scheduler's `view` prop that activates this view, and the
     * key looked up in `labels`.
     */
    name: string

    /**
     * Text for the view switcher and the grid's accessible name. The built-in
     * views take theirs from `labels`.
     * @default the view's `name`
     */
    label?: string

    /**
     * Range to display for an anchor date.
     */
    range: (anchor: ZonedDateTime, context: SchedulerContext) => DateRange

    /**
     * Anchor to move to when the user navigates one step.
     */
    step: (anchor: ZonedDateTime, direction: 1 | -1, context: SchedulerContext) => ZonedDateTime

    /**
     * Name of the `LayoutStrategy` to run before rendering.
     */
    layout: string

    /**
     * Days per row handed to the layout. The month view uses `7`.
     * @default every day of the range in one row
     */
    columnsPerRow?: number

    /**
     * Split the view by the scheduler's `resources`: `'columns'` gives every
     * day one column for each, for views that use the `time-grid` layout, and
     * `'rows'` gives each a row, for views that use `timeline` or
     * `timeline-days`. The view switcher offers the view only while
     * `resources` is set.
     * @default undefined
     */
    byResource?: 'columns' | 'rows'

    /**
     * Title the toolbar shows for the current range. `range` spans the days
     * left after `hiddenDays`, so a week without weekends reads Monday to
     * Friday. Falls back to the formatted range when omitted.
     */
    title?: (anchor: ZonedDateTime, range: DateRange, context: SchedulerContext) => string

    /**
     * Shorter title for the compact toolbar, shown while the scheduler is
     * narrower than `compactBreakpoint`. Falls back to `title`.
     */
    shortTitle?: (anchor: ZonedDateTime, range: DateRange, context: SchedulerContext) => string

    component: Component<ViewProps<T>>
}

/**
 * `InteractionPreview` with its placement already computed by the active
 * layout, so a view draws the ghost the same way it draws events.
 */
export interface ViewPreview<T = unknown> extends InteractionPreview<T> {
    positioned: PositionedEvent<T>[]
}

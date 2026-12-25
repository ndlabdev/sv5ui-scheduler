import type { ZonedDateTime } from '@internationalized/date'
import type { Snippet } from 'svelte'
import type { HTMLAttributes } from 'svelte/elements'
import type { ClassNameValue } from 'tailwind-merge'
import type { PartialLabels } from '../../core/i18n/labels.js'
import type {
    EventInput,
    SchedulerCalendar,
    SchedulerEvent,
    SchedulerResource
} from '../../types/event.types.js'
import type {
    DragSourceData,
    InteractionPlugin,
    SlotSelection
} from '../../types/interaction.types.js'
import type { LayoutStrategy } from '../../types/layout.types.js'
import type { OccurrenceEdit } from '../../types/occurrence.types.js'
import type { Placement } from '../../types/placement.types.js'
import type { StoreMiddleware } from '../../types/mutation.types.js'
import type { ViewDefinition } from '../../types/view.types.js'
import type { MutationHandlers } from '../../types/mutation.types.js'
import type { BusinessHours, Holiday, TimeZoneId, WeekDay } from '../../types/range.types.js'
import type { EventSourceFn } from '../../types/source.types.js'
import type {
    CellSnippetProps,
    EmptySnippetProps,
    EventDetailSnippetProps,
    CreatePanelSnippetProps,
    EventPanelSnippetProps,
    EventSnippetProps,
    HeaderSnippetProps,
    ResourceHeaderSnippetProps,
    ResourceLabelSnippetProps,
    SidebarSnippetProps,
    ToolbarSnippetProps
} from '../../types/snippet.types.js'
import type { SchedulerSlots } from './scheduler.variants.js'

/**
 * Props of `Scheduler`, the root component. `T` is the shape of `event.data`.
 */
export type SchedulerProps<T = unknown> = Omit<HTMLAttributes<HTMLDivElement>, 'class'> &
    MutationHandlers<T> & {
        /**
         * Bindable reference to the root element.
         */
        ref?: HTMLElement | null

        /**
         * Height of the scheduler, in pixels or any CSS length such as
         * `'70dvh'`. Leave unset to fill the container: give the container a
         * height, or place the scheduler in a flex column with
         * `class="min-h-0 flex-1"` so it takes the remaining space. Without
         * either, it grows with its content.
         */
        height?: number | string

        /**
         * The events, as a plain bindable array. Changes made through the UI
         * are written back into it, so it stays the single source of truth.
         * Ignored when `source` is set.
         */
        events?: EventInput<T>[]

        /**
         * Loads events for the visible range on demand. When set, the
         * scheduler owns the loaded events and `events` is ignored.
         */
        source?: EventSourceFn<T>

        /**
         * Called when `source` fails to load a range.
         */
        onLoadError?: (error: unknown) => void

        /**
         * Name of the active view. Bindable. A name no registered view carries
         * draws the week view, with a warning in development, and is left
         * as given, so a view passed to `views` later takes over once it is
         * registered.
         * @default 'week'
         */
        view?: string

        /**
         * Date the visible range is computed from. Bindable.
         * @default now
         */
        date?: ZonedDateTime

        /**
         * IANA time zone every date is shown in.
         * When rendering on the server, set it: the default is the zone of the
         * machine that renders, so a server in another zone shows its own times
         * until the page hydrates.
         * @default the local zone of the machine that renders
         */
        timeZone?: TimeZoneId

        /**
         * BCP 47 locale for formatting.
         * @default 'en-US'
         */
        locale?: string

        /**
         * First day of the week, `0` is Sunday.
         * @default 1
         */
        weekStartsOn?: WeekDay

        /**
         * Number of days the week view shows, starting on the anchor day, for
         * example `4` or `14`. Leave unset for a calendar week that starts on
         * `weekStartsOn`.
         */
        days?: number

        /**
         * Force 12 or 24 hour clocks in every time label. Follows the locale
         * when left unset.
         */
        hour12?: boolean

        /**
         * Opening hours. Slots outside them are drawn muted in the time views
         * and holidays fall outside them. Every hour is open when unset.
         */
        businessHours?: BusinessHours

        /**
         * Days to mark as holidays.
         * @default []
         */
        holidays?: Holiday[]

        /**
         * Show ISO 8601 week numbers in the week, day, month and year views.
         * @default false
         */
        weekNumbers?: boolean

        /**
         * Week days the week and month views leave out, `0` is Sunday. Pass
         * `[0, 6]` for a working week. The day view always shows its day.
         * @default []
         */
        hiddenDays?: WeekDay[]

        /**
         * Groups events can belong to through `calendarId`.
         * @default []
         */
        calendars?: SchedulerCalendar[]

        /**
         * Rooms, people or machines events belong to through `resourceId`.
         * Setting it adds the views that need it to the view switcher:
         * `resource-day` with one column per resource, and `timeline-day`,
         * `timeline-week` and `timeline-month` with one row, all sorted by
         * `order`. A resource that others name as `parentId` is a header above
         * their columns, and in the timelines a row that can hide theirs.
         */
        resources?: SchedulerResource[]

        /**
         * Add a column to the `resource-day` view, and a row to the
         * timelines, for events that belong to none of the resources, while
         * there are any. `false` leaves those events out of these views.
         * @default true
         */
        unassigned?: boolean

        /**
         * Ids of resources whose children have no rows in the timelines. Their
         * row shows when the children are busy instead. Bindable.
         * @default []
         */
        collapsedResources?: string[]

        /**
         * Ids of calendars whose events are hidden. Bindable.
         * @default []
         */
        hiddenCalendars?: string[]

        /**
         * Show only events whose title contains this text, ignoring case and
         * accents. Bindable.
         * @default ''
         */
        search?: string

        /**
         * Extra predicate applied after `hiddenCalendars` and `search`; return
         * `false` to hide an event.
         */
        filter?: (event: SchedulerEvent<T>) => boolean

        /**
         * Display strings. Missing keys fall back to English.
         */
        labels?: PartialLabels

        /**
         * Minutes per grid slot in the time views.
         * @default 30
         */
        slotMinutes?: number

        /**
         * Height of one slot in pixels.
         * @default 24
         */
        slotHeight?: number

        /**
         * Minutes per grid slot in the `timeline-day` and `timeline-week`
         * views. The `timeline-month` view works in whole days.
         * @default 60
         */
        timelineSlotMinutes?: number

        /**
         * First hour the week and day views draw, from `0`. Events that start
         * earlier are cut at the top of the grid; events that end before it are
         * not drawn.
         * @default 0
         */
        dayStartHour?: number

        /**
         * Hour the week and day views end at, up to `24`. Events that end later
         * are cut at the bottom of the grid; events that start after it are not
         * drawn.
         * @default 24
         */
        dayEndHour?: number

        /**
         * The row above the time slots of the week and day views that holds
         * all-day events and events of 24 hours or longer. `'always'` keeps it
         * in place, so an event can be dropped or created there at any time.
         * `'auto'` shows it while it holds an event or one is dragged. `false`
         * hides it together with its events.
         * @default 'always'
         */
        allDayRow?: 'always' | 'auto' | false

        /**
         * Rows of events the all-day row shows before the rest collapse behind
         * a +N link that lists the whole day. The compact layout shows at most
         * `2`. `null` removes the limit in both.
         * @default 3
         */
        allDayMaxRows?: number | null

        /**
         * Extra or replacement views, matched to `view` by name.
         */
        views?: ViewDefinition<T>[]

        /**
         * Extra or replacement layout strategies, matched by name.
         */
        layouts?: LayoutStrategy[]

        /**
         * Wrap every store patch, in order.
         */
        middleware?: StoreMiddleware<T>[]

        /**
         * Extra pointer or keyboard behaviours.
         */
        interactions?: InteractionPlugin<T>[]

        /**
         * The navigation toolbar. `true` renders the built-in one, `false`
         * hides it, and a snippet replaces it with your own controls fed by
         * `ToolbarSnippetProps`.
         * @default true
         */
        toolbar?: boolean | Snippet<[ToolbarSnippetProps]>

        /**
         * Let users create events by dragging over empty slots or pressing
         * Enter on a focused slot. Selecting a day and dropping `dragSources`
         * keep working when this is `false`.
         * @default true
         */
        creatable?: boolean

        /**
         * Let users move, resize and delete events through the UI. `false`
         * locks every event regardless of its own `editable`; creation follows
         * `creatable`.
         * @default true
         */
        editable?: boolean

        /**
         * What a change to one occurrence of a recurring event applies to.
         * `'ask'` lets the user choose between this event, this and following
         * events, and all events. `'occurrence'`, `'following'` and `'series'`
         * apply that choice without asking, and refuse a change it cannot
         * express. A function decides per change. `false` keeps occurrences
         * read only.
         *
         * One occurrence is saved as a `create` with `seriesId` and
         * `originalStart`; the other choices change the series and list what
         * else has to be saved in `mutation.related`.
         * @default 'ask'
         */
        occurrenceEdit?: OccurrenceEdit<T>

        /**
         * How many of the user's changes can be undone, with `undo()` on the
         * component, from the `toolbar` snippet, or with Ctrl or Cmd + Z in the
         * grid, and Shift added to redo. `0` turns it off.
         *
         * An undo is a new change and reaches `onMutate` with `origin` set to
         * `'undo'`. It puts back only the fields the change touched, and is
         * left out when they were changed elsewhere since or `allowOverlap` or
         * `canPlace` refuse the earlier place. Changes the application makes to
         * `events` are not recorded, and another `source` clears the history.
         * @default 0
         */
        historyLimit?: number

        /**
         * Let events share time. `false` refuses to create, move or resize an
         * event onto another one: the ghost turns to the error colour, dropping
         * it there changes nothing and the reason is announced. Events that
         * only touch do not overlap, background events never block, all-day
         * events block only all-day events, and events block each other only
         * within the same `resourceId`. Events hidden by a filter still count.
         * Only loaded events are known, so with `source` the server has to
         * check as well. A recurring event is checked in the visible range.
         * @default true
         */
        allowOverlap?: boolean

        /**
         * Refuse to place timed events outside `businessHours`, holidays
         * included. All-day events are not restricted. Has no effect without
         * `businessHours`.
         * @default false
         */
        withinBusinessHours?: boolean

        /**
         * Your own rule for where events may go, asked after `allowOverlap`
         * and `withinBusinessHours` each time a dragged event reaches another
         * slot and again before it is saved. Return `false` to refuse. It has
         * to answer at once; check with a server in `onMutate`. It is not asked
         * about events the application sets, or about an update that keeps the
         * times, `recurrence`, `resourceId`, `calendarId` and `background`.
         */
        canPlace?: (placement: Placement<T>) => boolean

        /**
         * Called when an event is clicked or activated with the keyboard,
         * whichever `detail` mode is set. Occurrences of a series
         * arrive with their `seriesId`.
         */
        onEventClick?: (event: SchedulerEvent<T>) => void

        /**
         * Called when an empty slot or day is clicked, or Enter is pressed on
         * a focused slot while `creatable` is `false`. The selection covers one
         * grid slot, or one day in the month view and all-day row.
         */
        onSelectSlot?: (selection: SlotSelection) => void

        /**
         * How an event's details open when it is clicked. `'popover'` anchors a
         * small card to the event, `'slideover'` opens a panel inside the
         * scheduler whose body `eventPanel` can replace, and `false` shows
         * nothing so `onEventClick` can open your own view. Below
         * `compactBreakpoint` a popover opens as a slide-over instead.
         * @default 'popover'
         */
        detail?: 'popover' | 'slideover' | false

        /**
         * Panel beside the view. `true` renders the built-in sidebar: a date
         * navigator, event search, the calendar list when `calendars` is set
         * and the drag list when `dragSources` is set. A snippet replaces it
         * entirely. The toolbar gains a menu button that shows and hides the
         * panel, and below `sidebarBreakpoint` it opens as a slide-over.
         * @default false
         */
        sidebar?: boolean | Snippet<[SidebarSnippetProps<T>]>

        /**
         * Content above the built-in sidebar, such as a create button.
         */
        sidebarHeader?: Snippet<[SidebarSnippetProps<T>]>

        /**
         * Content below the built-in sidebar.
         */
        sidebarFooter?: Snippet<[SidebarSnippetProps<T>]>

        /**
         * Items the built-in sidebar lists; dropping one on the grid creates
         * an event there.
         * @default []
         */
        dragSources?: DragSourceData<T>[]

        /**
         * Whether the docked sidebar is shown. Bindable.
         * @default true
         */
        sidebarOpen?: boolean

        /**
         * Which side of the view the sidebar docks to.
         * @default 'start'
         */
        sidebarSide?: 'start' | 'end'

        /**
         * Scheduler width in pixels below which the sidebar leaves the layout
         * and opens as a slide-over from the menu button.
         * @default 1024
         */
        sidebarBreakpoint?: number

        /**
         * Scheduler width in pixels below which it switches to its compact
         * layout for phones: a one row toolbar with a view menu and shorter
         * titles, `compactDays` in the week view, and event details in a
         * slide-over instead of a popover. `0` turns it off.
         * @default 640
         */
        compactBreakpoint?: number

        /**
         * Days the week view shows in the compact layout, starting on the
         * current date. `null` keeps the whole week. Ignored when `days` is set.
         * @default 3
         */
        compactDays?: number | null

        /**
         * Called when the toolbar's menu button is pressed, after the sidebar
         * has been toggled. Without a `sidebar` the button is shown only when
         * this is set.
         */
        onMenu?: () => void

        /**
         * Per-slot class overrides.
         */
        ui?: Partial<Record<SchedulerSlots, ClassNameValue>>

        class?: ClassNameValue

        /**
         * Extra controls at the end of the toolbar, such as share, filter or
         * undo buttons. Receives the same argument as the `toolbar` snippet.
         */
        toolbarActions?: Snippet<[ToolbarSnippetProps]>

        /**
         * Replaces the message the week, day and agenda views show, centred in
         * the visible area, when the range holds no events. The month and year
         * grids show none, since their empty cells already read as empty.
         */
        empty?: Snippet<[EmptySnippetProps]>

        /**
         * Extra content under the default details in an event's popover or
         * slide-over.
         */
        eventDetail?: Snippet<[EventDetailSnippetProps<T>]>

        /**
         * Replaces the body of the event slide-over so its content can follow
         * the kind of event. With `detail` set to `'slideover'` the panel opens
         * on click; with `'popover'` the popover gains a button that closes it
         * and opens the panel. The panel keeps its title and close button.
         */
        eventPanel?: Snippet<[EventPanelSnippetProps<T>]>

        /**
         * Fills a panel that opens inside the scheduler when the user marks
         * out a new event: a drag over empty slots or Enter on a focused
         * slot. A plain click only reports through `onSelectSlot`. The snippet
         * receives the picked range and a `create` function; the scheduler
         * never creates an event on its own while this is set. Open it from
         * your own button by setting `draft`.
         */
        createPanel?: Snippet<[CreatePanelSnippetProps<T>]>

        /**
         * The range the create panel is showing, or `null` when it is closed.
         * Bindable: set it to open the panel from your own control, for
         * example a toolbar button with the next free hour.
         * @default null
         */
        draft?: SlotSelection | null

        /**
         * Renders one event.
         */
        event?: Snippet<[EventSnippetProps<T>]>

        /**
         * Renders the background of a day cell or column.
         */
        cell?: Snippet<[CellSnippetProps]>

        /**
         * Renders a day column header.
         */
        header?: Snippet<[HeaderSnippetProps]>

        /**
         * Renders the header above a resource's column in the `resource-day`
         * view.
         */
        resourceHeader?: Snippet<[ResourceHeaderSnippetProps]>

        /**
         * Renders the label at the start of a resource's row in the timelines.
         */
        resourceLabel?: Snippet<[ResourceLabelSnippetProps]>
    }

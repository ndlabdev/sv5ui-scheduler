import type { ZonedDateTime } from '@internationalized/date'
import type { DateInput } from './range.types.js'
import type { RecurrenceRule, RecurrenceRuleInput } from './recurrence.types.js'

/**
 * Colour role an event is drawn with. Each maps to a Material 3 token pair
 * from the sv5ui theme, so dark mode and custom themes follow automatically.
 */
export type EventColor =
    'primary' | 'secondary' | 'tertiary' | 'success' | 'warning' | 'error' | 'info' | 'surface'

/**
 * An event as held by the scheduler. Times are always `ZonedDateTime`; use
 * `EventInput` when supplying data from outside.
 *
 * `T` is the shape of `data`, an opaque payload the scheduler stores and hands
 * back but never reads.
 */
export interface SchedulerEvent<T = unknown> {
    /**
     * Stable identity. Mutations are keyed by it, so it must not change while
     * the event exists, and it must be unique within `events` and within one
     * `source` result. When several events share an id only the last one is
     * kept, with a warning in development.
     */
    id: string

    title: string

    start: ZonedDateTime

    /**
     * Exclusive end. Must be after `start`; an all-day event ending on the
     * same day it starts has `end` at the start of the following day.
     */
    end: ZonedDateTime

    /**
     * Rendered in the all-day row and month cells rather than on the time grid.
     * @default false
     */
    allDay?: boolean

    /**
     * Identifier of the `SchedulerResource` the event belongs to. The
     * `resource-day` view shows the event in that column and the timelines in
     * that row, and dragging it to another one changes this field.
     */
    resourceId?: string

    /**
     * Identifier of the `SchedulerCalendar` the event belongs to. Events of a
     * hidden calendar are not shown, and the calendar colour applies when
     * `color` is unset.
     */
    calendarId?: string

    /**
     * Repetition rule. See `RecurrenceRule` for what the built-in engine
     * evaluates. An event with a rule is a series; what the views show are
     * its occurrences, each carrying `seriesId`.
     */
    recurrence?: RecurrenceRule

    /**
     * Set on an occurrence of a recurring series: the id of the event that
     * holds the rule. Occurrences are derived, never stored, unless they also
     * carry `originalStart`.
     */
    seriesId?: string

    /**
     * Together with `seriesId`, marks a stored event that replaces one
     * occurrence of a series, as `RECURRENCE-ID` does in RFC 5545: the start
     * the replaced occurrence would have. The series leaves that occurrence
     * out, wherever this event is. Without its series it is an ordinary event.
     */
    originalStart?: ZonedDateTime

    /**
     * Whether the event may be moved, resized or deleted through the UI.
     * @default true
     */
    editable?: boolean

    /**
     * Rendered as a translucent block behind other events, without a title
     * chip. Background events are never editable through the UI.
     * @default false
     */
    background?: boolean

    /**
     * Colour role used by the default chip. Ignored when the `event` snippet
     * renders its own markup.
     * @default 'primary'
     */
    color?: EventColor

    /**
     * Arbitrary application payload. The scheduler never reads it.
     */
    data?: T
}

/**
 * `SchedulerEvent` as accepted at the public boundary. Times may be ISO
 * strings; they are normalised to the scheduler's time zone on the way in.
 */
export type EventInput<T = unknown> = Omit<
    SchedulerEvent<T>,
    'start' | 'end' | 'recurrence' | 'originalStart'
> & {
    start: DateInput
    end: DateInput
    recurrence?: RecurrenceRuleInput
    originalStart?: DateInput
}

/**
 * An event to create, as the `createPanel` snippet hands it to `create`.
 * Identical to `EventInput` except that `id` may be left for the scheduler
 * to generate.
 */
export type NewEventInput<T = unknown> = Omit<EventInput<T>, 'id'> & { id?: string }

/**
 * Fields of an existing event to replace. Everything is optional; `id` is
 * fixed by the event being changed.
 */
export type EventChanges<T = unknown> = Partial<Omit<EventInput<T>, 'id'>>

/**
 * A named group of events, such as Work or Personal. Events join one through
 * `calendarId`.
 */
export interface SchedulerCalendar {
    id: string

    title: string

    /**
     * Colour of the chips of events that set no `color` of their own.
     * @default 'primary'
     */
    color?: EventColor
}

/**
 * Something events can be assigned to through `resourceId`: a room, a person,
 * a machine. The `resource-day` view draws one column for each, the timelines
 * one row.
 */
export interface SchedulerResource {
    id: string

    title: string

    /**
     * Identifier of the parent resource when resources form a tree. In the
     * `resource-day` view a parent is a header above its children, and only
     * resources without children are columns. In the timelines a parent has a
     * row of its own, which can hide those of its children.
     */
    parentId?: string

    /**
     * Hours available per day, for capacity overlays.
     */
    capacity?: number

    /**
     * Sort position among siblings. Lower first; resources without one follow
     * in the order they were passed.
     */
    order?: number
}

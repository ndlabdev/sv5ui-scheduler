import type { SchedulerEvent } from '../types/event.types.js'
import type { DateInput, TimeZoneId, WeekDay } from '../types/range.types.js'

/**
 * Why an event of the file is not among the events returned.
 *
 * - `invalid`: a part of it is missing or cannot be read.
 * - `unsupported`: the scheduler cannot represent it, for example an hourly
 *   rule or a change to "this and following" occurrences.
 * - `cancelled`: the file says it does not take place.
 */
export type ICalendarSkipReason = 'invalid' | 'unsupported' | 'cancelled'

/**
 * What was assumed for an event that is returned.
 *
 * - `end`: it has no end, or one that is not after its start, so it was given
 *   the default length.
 * - `id`: it has no `UID`, so its id was made from its start and title.
 * - `time-zone`: its time zone is unknown, so its times were read, or repeat,
 *   in the `timeZone` option.
 * - `occurrence-length`: an extra occurrence has a length of its own, which
 *   was replaced by the length of the event.
 */
export type ICalendarAdjustment = 'end' | 'id' | 'time-zone' | 'occurrence-length'

/**
 * An event of the file that was left out or changed on the way in.
 */
export interface ICalendarIssue<R extends string> {
    reason: R

    /**
     * Line of the file the event starts at, counted from `1`.
     */
    line: number

    uid?: string

    title?: string

    /**
     * The part of the file that caused it, as written there.
     */
    detail?: string
}

/**
 * What the file says about an event besides its times, handed to `map`. It is
 * plain text from outside: escape it before rendering it as markup, and check
 * the scheme of `url` before linking to it.
 */
export interface ICalendarSource {
    /**
     * `UID` of the event. The events that replace occurrences of a series
     * share the one of the series.
     */
    uid: string

    title: string

    description?: string

    location?: string

    url?: string

    /**
     * Empty when the event names none.
     */
    categories: string[]

    /**
     * Name of the calendar the event is in, for files that hold several.
     */
    calendar?: string
}

/**
 * Fields of a scheduler event that `map` can fill.
 */
export type ICalendarFields<T = unknown> = Partial<
    Pick<
        SchedulerEvent<T>,
        'title' | 'resourceId' | 'calendarId' | 'color' | 'editable' | 'background' | 'data'
    >
>

/**
 * Options of `parseICalendar`.
 */
export interface ParseICalendarOptions<T = unknown> {
    /**
     * Zone of all-day events, and of times that name none in a file that does
     * not name its own either. Use the one the scheduler shows.
     */
    timeZone: TimeZoneId

    /**
     * Most events read from the file, including those left out. What follows
     * is not read, and `truncated` is set.
     * @default 10000
     */
    limit?: number

    /**
     * Minutes given to a timed event that has no end.
     * @default 30
     */
    defaultDurationMinutes?: number

    /**
     * Fills the fields the format has no place for, such as `calendarId` from
     * the categories or `data` from the description. Called once per event.
     */
    map?: (source: ICalendarSource) => ICalendarFields<T>
}

/**
 * Result of `parseICalendar`.
 */
export interface ParsedICalendar<T = unknown> {
    /**
     * Ready for the `events` prop. Times keep the zone the file gives them.
     */
    events: SchedulerEvent<T>[]

    /**
     * Events left out, in the order of the file.
     */
    skipped: ICalendarIssue<ICalendarSkipReason>[]

    /**
     * Assumptions made for events that are returned, in the order of the file.
     */
    adjusted: ICalendarIssue<ICalendarAdjustment>[]

    /**
     * Whether the file holds more events than `limit`.
     */
    truncated: boolean
}

/**
 * Text written with an event, for which the scheduler has no fields.
 */
export interface ICalendarDetails {
    description?: string

    location?: string

    url?: string

    categories?: string[]
}

/**
 * Options of `toICalendar`.
 */
export interface ToICalendarOptions<T = unknown> {
    /**
     * Zone of times given as strings without one. Use the one the scheduler
     * shows. A `ZonedDateTime` keeps its own.
     */
    timeZone: TimeZoneId

    /**
     * Name of the calendar.
     */
    name?: string

    /**
     * First day of the week, for weekly rules that do not name one. Use the
     * one the scheduler uses.
     * @default 1
     */
    weekStartsOn?: WeekDay

    /**
     * When the file was made, which the format requires for every event.
     * @default the current time
     */
    stamp?: DateInput

    /**
     * Supplies the description, location, link and categories of an event.
     */
    map?: (event: SchedulerEvent<T>) => ICalendarDetails
}

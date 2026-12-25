import type { ZonedDateTime } from '@internationalized/date'
import type { SchedulerCalendar } from './event.types.js'
import type { SchedulerLabels } from './labels.types.js'
import type { BusinessHours, Holiday, TimeZoneId, WeekDay } from './range.types.js'

/**
 * Settings shared by every view, layout and interaction of one scheduler
 * instance. Read-only from the receiver's side.
 */
export interface SchedulerContext {
    timeZone: TimeZoneId

    locale: string

    weekStartsOn: WeekDay

    /**
     * Force 12 or 24 hour clocks. `undefined` follows the locale.
     */
    hour12?: boolean

    businessHours?: BusinessHours

    holidays: Holiday[]

    /**
     * Calendars events may belong to, as passed to the scheduler.
     */
    calendars: SchedulerCalendar[]

    /**
     * Days the week view shows when the application asked for a custom
     * duration. `undefined` means a calendar week.
     */
    dayCount?: number

    /**
     * Show ISO 8601 week numbers beside each week.
     */
    weekNumbers: boolean

    /**
     * Week days the week and month views leave out, `0` is Sunday.
     */
    hiddenDays: WeekDay[]

    /**
     * When the week and day views draw the row for all-day events. `'auto'`
     * draws it while it holds an event or one is dragged.
     */
    allDayRow: 'always' | 'auto' | false

    /**
     * Rows of all-day events shown before the rest collapse behind a +N link.
     * `null` shows every row.
     */
    allDayMaxRows: number | null

    /**
     * Whether events may be moved, resized or deleted through the UI at all.
     * `false` overrides `editable` on every event.
     */
    editable: boolean

    /**
     * Text direction, from the scheduler's `dir` attribute or inherited from
     * the page when it mounts.
     */
    direction: 'ltr' | 'rtl'

    /**
     * Whether the scheduler is narrower than `compactBreakpoint` and shows
     * its layout for phones. Views drop secondary detail while it is `true`.
     */
    compact: boolean

    /**
     * `true` while the page is being printed. Show everything a click or a
     * scroll would reveal, because paper has neither. The width and `compact`
     * stay as they were on the screen.
     */
    printing: boolean

    labels: SchedulerLabels

    /**
     * Current instant, refreshed once a minute. Read this instead of
     * constructing your own so tests can freeze it.
     */
    now: ZonedDateTime
}

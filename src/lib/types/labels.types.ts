import type { SchedulerEvent } from './event.types.js'
import type { PlacementRefusal } from './placement.types.js'

/**
 * Every string the scheduler displays or announces. Supply a full set per
 * locale; `mergeLabels` fills gaps from the default English set.
 */
export interface SchedulerLabels {
    today: string
    previous: string
    next: string
    month: string
    week: string
    day: string
    agenda: string
    year: string

    /**
     * Name of the `resource-day` view.
     */
    resourceDay: string

    /**
     * Name of the `timeline-day` view.
     */
    timelineDay: string

    /**
     * Name of the `timeline-week` view.
     */
    timelineWeek: string

    /**
     * Name of the `timeline-month` view.
     */
    timelineMonth: string
    allDay: string

    /**
     * Accessible name of the view switcher.
     */
    views: string

    /**
     * Accessible name of the button that toggles the application's sidebar.
     */
    menu: string

    /**
     * Title of the sidebar when it opens as a slide-over.
     */
    sidebar: string

    /**
     * Accessible name of the overflow menu.
     */
    actions: string
    noEvents: string

    /**
     * Heading of the calendar list.
     */
    calendars: string

    /**
     * Placeholder and accessible name of the event search field.
     */
    searchEvents: string

    /**
     * Heading of the list of items waiting to be dragged onto the calendar.
     */
    unscheduled: string

    /**
     * Heading of the column or row for events that belong to none of the
     * resources.
     */
    unassigned: string
    newEvent: string

    /**
     * Title of the panel that opens to create an event.
     */
    createEvent: string

    /**
     * Accessible name of the popover button that opens the event's panel.
     */
    openEvent: string

    /**
     * Label of the "+N more" link in a full month cell.
     */
    more: (count: number) => string

    /**
     * Accessible name of one day cell in the month grid.
     */
    dayCell: (date: string, count: number) => string

    /**
     * A formatted date followed by the title of the holiday on it.
     */
    holidayDate: (date: string, holiday: string) => string

    /**
     * Short ISO week number shown beside a week when `weekNumbers` is on.
     */
    weekNumber: (week: number) => string

    /**
     * Spoken form of `weekNumber`.
     */
    weekNumberLabel: (week: number) => string

    /**
     * Count shown beside a day heading in the agenda.
     */
    eventCount: (count: number) => string

    /**
     * Total booked time shown beside a day heading in the agenda.
     */
    duration: (hours: number, minutes: number) => string

    /**
     * Accessible name of the grid, read when focus enters it.
     */
    grid: (view: string) => string

    /**
     * Accessible name of one event chip.
     */
    event: (event: SchedulerEvent, start: string, end: string) => string

    /**
     * Accessible name of the button that closes an open panel or popover.
     */
    close: string

    /**
     * Accessible name of the delete action on an event.
     */
    deleteEvent: string

    /**
     * The question asked when a change to an occurrence of a series is made,
     * with one text per choice.
     */
    recurring: {
        editTitle: string
        deleteTitle: string
        occurrence: string
        following: string
        series: string
        save: string
        delete: string
        cancel: string
    }

    /**
     * Live region announcements after a keyboard or pointer action.
     */
    announce: {
        created: (event: SchedulerEvent) => string

        /**
         * `start` is a time, preceded by the date when the day changed. An
         * all-day event gives the date alone.
         */
        moved: (event: SchedulerEvent, start: string) => string

        /**
         * The end changed. `end` is written like `start` in `moved`.
         */
        resized: (event: SchedulerEvent, end: string) => string

        /**
         * The start changed and the end stayed.
         */
        resizedStart: (event: SchedulerEvent, start: string) => string

        /**
         * A move from the keyboard began. Names the keys that change, save
         * and cancel it.
         */
        moveStarted: (event: SchedulerEvent) => string

        /**
         * A resize from the keyboard began at this edge of the event. Names
         * the keys that change, save and cancel it.
         */
        resizeStarted: (event: SchedulerEvent, edge: 'start' | 'end') => string
        deleted: (event: SchedulerEvent) => string
        updated: (event: SchedulerEvent) => string
        selected: (event: SchedulerEvent) => string
        notEditable: (event: SchedulerEvent) => string

        /**
         * The event cannot go where it was dropped or moved to, and `reason`
         * says which rule refused it.
         */
        refused: (event: SchedulerEvent, reason: PlacementRefusal) => string
        cancelled: string
        reverted: (event: SchedulerEvent) => string
        conflict: (event: SchedulerEvent) => string

        /**
         * A change to the event was taken back, or made again.
         */
        undone: (event: SchedulerEvent) => string
        redone: (event: SchedulerEvent) => string

        /**
         * An undo or redo was left out because the event was changed elsewhere
         * since.
         */
        outdated: (event: SchedulerEvent) => string
    }
}

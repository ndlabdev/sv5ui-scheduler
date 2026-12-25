import type { SchedulerLabels } from '../types/labels.types.js'
import type { PlacementRefusal } from '../types/placement.types.js'

const REFUSED: Record<PlacementRefusal, string> = {
    overlap: 'another event is at this time',
    closed: 'this is outside business hours',
    rule: 'this place is not allowed'
}

export const en: SchedulerLabels = {
    today: 'Today',
    previous: 'Previous',
    next: 'Next',
    month: 'Month',
    week: 'Week',
    day: 'Day',
    agenda: 'Agenda',
    year: 'Year',
    resourceDay: 'Resources',
    timelineDay: 'Timeline day',
    timelineWeek: 'Timeline week',
    timelineMonth: 'Timeline month',
    allDay: 'All day',
    views: 'View',
    menu: 'Toggle sidebar',
    sidebar: 'Calendar',
    actions: 'More actions',
    noEvents: 'No events',
    calendars: 'My calendars',
    searchEvents: 'Search events',
    unscheduled: 'Unscheduled',
    unassigned: 'Unassigned',
    newEvent: 'New event',
    createEvent: 'Create event',
    openEvent: 'Open details',
    more: (count) => `+${count} more`,
    dayCell: (date, count) =>
        count === 0 ? `${date}, no events` : `${date}, ${count} event${count === 1 ? '' : 's'}`,
    holidayDate: (date, holiday) => `${date}, ${holiday}`,
    weekNumber: (week) => `W${week}`,
    weekNumberLabel: (week) => `Week ${week}`,
    eventCount: (count) => `${count} event${count === 1 ? '' : 's'}`,
    duration: (hours, minutes) =>
        [hours > 0 ? `${hours}h` : '', minutes > 0 ? `${minutes}m` : ''].filter(Boolean).join(' '),
    grid: (view) => `Calendar, ${view} view`,
    event: (event, start, end) => `${event.title}, ${start} to ${end}`,
    close: 'Close',
    deleteEvent: 'Delete event',
    recurring: {
        editTitle: 'Edit recurring event',
        deleteTitle: 'Delete recurring event',
        occurrence: 'This event',
        following: 'This and following events',
        series: 'All events',
        save: 'Save',
        delete: 'Delete',
        cancel: 'Cancel'
    },
    announce: {
        created: (event) => `Created ${event.title}`,
        moved: (event, start) => `Moved ${event.title} to ${start}`,
        resized: (event, end) => `${event.title} now ends at ${end}`,
        resizedStart: (event, start) => `${event.title} now starts at ${start}`,
        moveStarted: (event) =>
            `Moving ${event.title}. Arrow keys to change, Enter to save, Escape to cancel`,
        resizeStarted: (event, edge) =>
            edge === 'start'
                ? `Changing the start of ${event.title}. Arrow keys to change, Enter to save, Escape to cancel`
                : `Changing the end of ${event.title}. Arrow keys to change, Enter to save, Escape to cancel`,
        deleted: (event) => `Deleted ${event.title}`,
        updated: (event) => `Updated ${event.title}`,
        selected: (event) => `Selected ${event.title}`,
        notEditable: (event) => `${event.title} cannot be edited`,
        refused: (event, reason) => `${event.title} cannot be placed here: ${REFUSED[reason]}`,
        cancelled: 'Cancelled',
        reverted: (event) => `Could not save ${event.title}, change reverted`,
        conflict: (event) => `${event.title} was updated elsewhere`,
        undone: (event) => `Undid the change to ${event.title}`,
        redone: (event) => `Redid the change to ${event.title}`,
        outdated: (event) => `${event.title} has changed since, so nothing was restored`
    }
}

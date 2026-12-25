import type { SchedulerLabels } from '../types/labels.types.js'
import type { PlacementRefusal } from '../types/placement.types.js'

const termine = (count: number) => `${count} ${count === 1 ? 'Termin' : 'Termine'}`

const REFUSED: Record<PlacementRefusal, string> = {
    overlap: 'zu dieser Zeit gibt es bereits einen Termin',
    closed: 'außerhalb der Geschäftszeiten',
    rule: 'dieser Platz ist nicht erlaubt'
}

export const de: SchedulerLabels = {
    today: 'Heute',
    previous: 'Zurück',
    next: 'Weiter',
    month: 'Monat',
    week: 'Woche',
    day: 'Tag',
    agenda: 'Agenda',
    year: 'Jahr',
    resourceDay: 'Ressourcen',
    timelineDay: 'Zeitachse Tag',
    timelineWeek: 'Zeitachse Woche',
    timelineMonth: 'Zeitachse Monat',
    allDay: 'Ganztägig',
    views: 'Ansicht',
    menu: 'Seitenleiste ein- oder ausblenden',
    sidebar: 'Kalender',
    actions: 'Weitere Aktionen',
    noEvents: 'Keine Termine',
    calendars: 'Meine Kalender',
    searchEvents: 'Termine suchen',
    unscheduled: 'Nicht eingeplant',
    unassigned: 'Nicht zugewiesen',
    newEvent: 'Neuer Termin',
    createEvent: 'Termin erstellen',
    openEvent: 'Details öffnen',
    more: (count) => `+${count} weitere`,
    dayCell: (date, count) =>
        count === 0 ? `${date}, keine Termine` : `${date}, ${termine(count)}`,
    holidayDate: (date, holiday) => `${date}, ${holiday}`,
    weekNumber: (week) => `KW ${week}`,
    weekNumberLabel: (week) => `Kalenderwoche ${week}`,
    eventCount: termine,
    duration: (hours, minutes) =>
        [hours > 0 ? `${hours} Std.` : '', minutes > 0 ? `${minutes} Min.` : '']
            .filter(Boolean)
            .join(' '),
    grid: (view) => `Kalender, Ansicht ${view}`,
    event: (event, start, end) => `${event.title}, ${start} bis ${end}`,
    close: 'Schließen',
    deleteEvent: 'Termin löschen',
    recurring: {
        editTitle: 'Serientermin bearbeiten',
        deleteTitle: 'Serientermin löschen',
        occurrence: 'Nur dieser Termin',
        following: 'Dieser und alle folgenden Termine',
        series: 'Alle Termine',
        save: 'Speichern',
        delete: 'Löschen',
        cancel: 'Abbrechen'
    },
    announce: {
        created: (event) => `${event.title} erstellt`,
        moved: (event, start) => `${event.title} auf ${start} verschoben`,
        resized: (event, end) => `Neues Ende von ${event.title}: ${end}`,
        resizedStart: (event, start) => `Neuer Beginn von ${event.title}: ${start}`,
        moveStarted: (event) =>
            `${event.title} wird verschoben. Pfeiltasten zum Ändern, Enter zum Speichern, Escape zum Abbrechen`,
        resizeStarted: (event, edge) =>
            edge === 'start'
                ? `Beginn von ${event.title} wird geändert. Pfeiltasten zum Ändern, Enter zum Speichern, Escape zum Abbrechen`
                : `Ende von ${event.title} wird geändert. Pfeiltasten zum Ändern, Enter zum Speichern, Escape zum Abbrechen`,
        deleted: (event) => `${event.title} gelöscht`,
        updated: (event) => `${event.title} aktualisiert`,
        selected: (event) => `${event.title} ausgewählt`,
        notEditable: (event) => `${event.title} kann nicht bearbeitet werden`,
        refused: (event, reason) =>
            `${event.title} kann hier nicht platziert werden: ${REFUSED[reason]}`,
        cancelled: 'Abgebrochen',
        reverted: (event) =>
            `${event.title} konnte nicht gespeichert werden, Änderung rückgängig gemacht`,
        conflict: (event) => `${event.title} wurde an anderer Stelle geändert`,
        undone: (event) => `Änderung an ${event.title} rückgängig gemacht`,
        redone: (event) => `Änderung an ${event.title} wiederhergestellt`,
        outdated: (event) =>
            `${event.title} wurde inzwischen geändert, nichts wurde wiederhergestellt`
    }
}

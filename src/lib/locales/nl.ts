import type { SchedulerLabels } from '../types/labels.types.js'
import type { PlacementRefusal } from '../types/placement.types.js'

const afspraken = (count: number) => `${count} ${count === 1 ? 'afspraak' : 'afspraken'}`

const REFUSED: Record<PlacementRefusal, string> = {
    overlap: 'er is al een ander evenement op dit tijdstip',
    closed: 'buiten de openingstijden',
    rule: 'deze plek is niet toegestaan'
}

export const nl: SchedulerLabels = {
    today: 'Vandaag',
    previous: 'Vorige',
    next: 'Volgende',
    month: 'Maand',
    week: 'Week',
    day: 'Dag',
    agenda: 'Agenda',
    year: 'Jaar',
    resourceDay: 'Resources',
    timelineDay: 'Tijdlijn dag',
    timelineWeek: 'Tijdlijn week',
    timelineMonth: 'Tijdlijn maand',
    allDay: 'Hele dag',
    views: 'Weergave',
    menu: 'Zijbalk tonen of verbergen',
    sidebar: 'Kalender',
    actions: 'Meer acties',
    noEvents: 'Geen afspraken',
    calendars: "Mijn agenda's",
    searchEvents: 'Afspraken zoeken',
    unscheduled: 'Niet ingepland',
    unassigned: 'Niet toegewezen',
    newEvent: 'Nieuwe afspraak',
    createEvent: 'Afspraak maken',
    openEvent: 'Details openen',
    more: (count) => `+${count} meer`,
    dayCell: (date, count) =>
        count === 0 ? `${date}, geen afspraken` : `${date}, ${afspraken(count)}`,
    holidayDate: (date, holiday) => `${date}, ${holiday}`,
    weekNumber: (week) => `W${week}`,
    weekNumberLabel: (week) => `Week ${week}`,
    eventCount: afspraken,
    duration: (hours, minutes) =>
        [hours > 0 ? `${hours} u` : '', minutes > 0 ? `${minutes} min` : '']
            .filter(Boolean)
            .join(' '),
    grid: (view) => `Agenda, weergave ${view}`,
    event: (event, start, end) => `${event.title}, ${start} tot ${end}`,
    close: 'Sluiten',
    deleteEvent: 'Afspraak verwijderen',
    recurring: {
        editTitle: 'Terugkerende afspraak bewerken',
        deleteTitle: 'Terugkerende afspraak verwijderen',
        occurrence: 'Deze afspraak',
        following: 'Deze en volgende afspraken',
        series: 'Alle afspraken',
        save: 'Opslaan',
        delete: 'Verwijderen',
        cancel: 'Annuleren'
    },
    announce: {
        created: (event) => `${event.title} aangemaakt`,
        moved: (event, start) => `${event.title} verplaatst naar ${start}`,
        resized: (event, end) => `Nieuw einde van ${event.title}: ${end}`,
        resizedStart: (event, start) => `Nieuw begin van ${event.title}: ${start}`,
        moveStarted: (event) =>
            `${event.title} verplaatsen. Pijltoetsen om te wijzigen, Enter om op te slaan, Escape om te annuleren`,
        resizeStarted: (event, edge) =>
            edge === 'start'
                ? `Begin van ${event.title} wijzigen. Pijltoetsen om te wijzigen, Enter om op te slaan, Escape om te annuleren`
                : `Einde van ${event.title} wijzigen. Pijltoetsen om te wijzigen, Enter om op te slaan, Escape om te annuleren`,
        deleted: (event) => `${event.title} verwijderd`,
        updated: (event) => `${event.title} bijgewerkt`,
        selected: (event) => `${event.title} geselecteerd`,
        notEditable: (event) => `${event.title} kan niet worden bewerkt`,
        refused: (event, reason) =>
            `${event.title} kan hier niet worden geplaatst: ${REFUSED[reason]}`,
        cancelled: 'Geannuleerd',
        reverted: (event) => `${event.title} kon niet worden opgeslagen, wijziging teruggedraaid`,
        conflict: (event) => `${event.title} is elders bijgewerkt`,
        undone: (event) => `Wijziging van ${event.title} ongedaan gemaakt`,
        redone: (event) => `Wijziging van ${event.title} opnieuw uitgevoerd`,
        outdated: (event) => `${event.title} is intussen gewijzigd, er is niets hersteld`
    }
}

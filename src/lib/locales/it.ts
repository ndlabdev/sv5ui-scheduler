import type { SchedulerLabels } from '../types/labels.types.js'
import type { PlacementRefusal } from '../types/placement.types.js'

const eventi = (count: number) => `${count} ${count === 1 ? 'evento' : 'eventi'}`

const REFUSED: Record<PlacementRefusal, string> = {
    overlap: "c'è già un altro evento a quest'ora",
    closed: "fuori dall'orario di lavoro",
    rule: 'questa posizione non è consentita'
}

export const it: SchedulerLabels = {
    today: 'Oggi',
    previous: 'Precedente',
    next: 'Successivo',
    month: 'Mese',
    week: 'Settimana',
    day: 'Giorno',
    agenda: 'Agenda',
    year: 'Anno',
    resourceDay: 'Risorse',
    timelineDay: 'Cronologia giorno',
    timelineWeek: 'Cronologia settimana',
    timelineMonth: 'Cronologia mese',
    allDay: 'Tutto il giorno',
    views: 'Vista',
    menu: 'Mostra o nascondi la barra laterale',
    sidebar: 'Calendario',
    actions: 'Altre azioni',
    noEvents: 'Nessun evento',
    calendars: 'I miei calendari',
    searchEvents: 'Cerca eventi',
    unscheduled: 'Da pianificare',
    unassigned: 'Non assegnati',
    newEvent: 'Nuovo evento',
    createEvent: 'Crea evento',
    openEvent: 'Apri i dettagli',
    more: (count) => `+${count} altri`,
    dayCell: (date, count) =>
        count === 0 ? `${date}, nessun evento` : `${date}, ${eventi(count)}`,
    holidayDate: (date, holiday) => `${date}, ${holiday}`,
    weekNumber: (week) => `S${week}`,
    weekNumberLabel: (week) => `Settimana ${week}`,
    eventCount: eventi,
    duration: (hours, minutes) =>
        [hours > 0 ? `${hours} h` : '', minutes > 0 ? `${minutes} min` : '']
            .filter(Boolean)
            .join(' '),
    grid: (view) => `Calendario, vista ${view}`,
    event: (event, start, end) => `${event.title}, dalle ${start} alle ${end}`,
    close: 'Chiudi',
    deleteEvent: 'Elimina evento',
    recurring: {
        editTitle: 'Modifica evento ricorrente',
        deleteTitle: 'Elimina evento ricorrente',
        occurrence: 'Questo evento',
        following: 'Questo evento e i successivi',
        series: 'Tutti gli eventi',
        save: 'Salva',
        delete: 'Elimina',
        cancel: 'Annulla'
    },
    announce: {
        created: (event) => `${event.title} creato`,
        moved: (event, start) => `${event.title} spostato: ${start}`,
        resized: (event, end) => `Nuova fine di ${event.title}: ${end}`,
        resizedStart: (event, start) => `Nuovo inizio di ${event.title}: ${start}`,
        moveStarted: (event) =>
            `Spostamento di ${event.title}. Frecce per modificare, Invio per salvare, Esc per annullare`,
        resizeStarted: (event, edge) =>
            edge === 'start'
                ? `Modifica dell'inizio di ${event.title}. Frecce per modificare, Invio per salvare, Esc per annullare`
                : `Modifica della fine di ${event.title}. Frecce per modificare, Invio per salvare, Esc per annullare`,
        deleted: (event) => `${event.title} eliminato`,
        updated: (event) => `${event.title} aggiornato`,
        selected: (event) => `${event.title} selezionato`,
        notEditable: (event) => `${event.title} non può essere modificato`,
        refused: (event, reason) =>
            `${event.title} non può essere inserito qui: ${REFUSED[reason]}`,
        cancelled: 'Annullato',
        reverted: (event) => `Impossibile salvare ${event.title}, modifica annullata`,
        conflict: (event) => `${event.title} è stato modificato altrove`,
        undone: (event) => `Modifica a ${event.title} annullata`,
        redone: (event) => `Modifica a ${event.title} ripristinata`,
        outdated: (event) =>
            `${event.title} è cambiato nel frattempo, non è stato ripristinato nulla`
    }
}

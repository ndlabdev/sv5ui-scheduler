import type { SchedulerLabels } from '../types/labels.types.js'

const eventi = (count: number) => `${count} ${count === 1 ? 'evento' : 'eventi'}`

export const it: SchedulerLabels = {
    today: 'Oggi',
    previous: 'Precedente',
    next: 'Successivo',
    month: 'Mese',
    week: 'Settimana',
    day: 'Giorno',
    agenda: 'Agenda',
    year: 'Anno',
    allDay: 'Tutto il giorno',
    views: 'Vista',
    menu: 'Mostra o nascondi la barra laterale',
    sidebar: 'Calendario',
    actions: 'Altre azioni',
    noEvents: 'Nessun evento',
    calendars: 'I miei calendari',
    searchEvents: 'Cerca eventi',
    unscheduled: 'Da pianificare',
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
        cancelled: 'Annullato',
        reverted: (event) => `Impossibile salvare ${event.title}, modifica annullata`,
        conflict: (event) => `${event.title} è stato modificato altrove`
    }
}

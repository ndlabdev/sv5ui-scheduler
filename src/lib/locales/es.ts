import type { SchedulerLabels } from '../types/labels.types.js'
import type { PlacementRefusal } from '../types/placement.types.js'

const eventos = (count: number) => `${count} ${count === 1 ? 'evento' : 'eventos'}`

const REFUSED: Record<PlacementRefusal, string> = {
    overlap: 'ya hay otro evento a esa hora',
    closed: 'está fuera del horario laboral',
    rule: 'este lugar no está permitido'
}

export const es: SchedulerLabels = {
    today: 'Hoy',
    previous: 'Anterior',
    next: 'Siguiente',
    month: 'Mes',
    week: 'Semana',
    day: 'Día',
    agenda: 'Agenda',
    year: 'Año',
    resourceDay: 'Recursos',
    timelineDay: 'Cronograma del día',
    timelineWeek: 'Cronograma de la semana',
    timelineMonth: 'Cronograma del mes',
    allDay: 'Todo el día',
    views: 'Vista',
    menu: 'Mostrar u ocultar la barra lateral',
    sidebar: 'Calendario',
    actions: 'Más acciones',
    noEvents: 'No hay eventos',
    calendars: 'Mis calendarios',
    searchEvents: 'Buscar eventos',
    unscheduled: 'Sin programar',
    unassigned: 'Sin asignar',
    newEvent: 'Nuevo evento',
    createEvent: 'Crear evento',
    openEvent: 'Abrir detalles',
    more: (count) => `+${count} más`,
    dayCell: (date, count) => (count === 0 ? `${date}, sin eventos` : `${date}, ${eventos(count)}`),
    holidayDate: (date, holiday) => `${date}, ${holiday}`,
    weekNumber: (week) => `S${week}`,
    weekNumberLabel: (week) => `Semana ${week}`,
    eventCount: eventos,
    duration: (hours, minutes) =>
        [hours > 0 ? `${hours} h` : '', minutes > 0 ? `${minutes} min` : '']
            .filter(Boolean)
            .join(' '),
    grid: (view) => `Calendario, vista ${view}`,
    event: (event, start, end) => `${event.title}, de ${start} a ${end}`,
    close: 'Cerrar',
    deleteEvent: 'Eliminar evento',
    recurring: {
        editTitle: 'Editar evento periódico',
        deleteTitle: 'Eliminar evento periódico',
        occurrence: 'Este evento',
        following: 'Este evento y los siguientes',
        series: 'Todos los eventos',
        save: 'Guardar',
        delete: 'Eliminar',
        cancel: 'Cancelar'
    },
    announce: {
        created: (event) => `${event.title} creado`,
        moved: (event, start) => `${event.title} movido a ${start}`,
        resized: (event, end) => `Nuevo fin de ${event.title}: ${end}`,
        resizedStart: (event, start) => `Nuevo inicio de ${event.title}: ${start}`,
        moveStarted: (event) =>
            `Moviendo ${event.title}. Flechas para cambiar, Enter para guardar, Escape para cancelar`,
        resizeStarted: (event, edge) =>
            edge === 'start'
                ? `Cambiando el inicio de ${event.title}. Flechas para cambiar, Enter para guardar, Escape para cancelar`
                : `Cambiando el fin de ${event.title}. Flechas para cambiar, Enter para guardar, Escape para cancelar`,
        deleted: (event) => `${event.title} eliminado`,
        updated: (event) => `${event.title} actualizado`,
        selected: (event) => `${event.title} seleccionado`,
        notEditable: (event) => `${event.title} no se puede editar`,
        refused: (event, reason) => `${event.title} no se puede colocar aquí: ${REFUSED[reason]}`,
        cancelled: 'Cancelado',
        reverted: (event) => `No se pudo guardar ${event.title}, cambio revertido`,
        conflict: (event) => `${event.title} se actualizó en otro lugar`,
        undone: (event) => `Cambio en ${event.title} deshecho`,
        redone: (event) => `Cambio en ${event.title} rehecho`,
        outdated: (event) => `${event.title} ha cambiado desde entonces, no se ha restaurado nada`
    }
}

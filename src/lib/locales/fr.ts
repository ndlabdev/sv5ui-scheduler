import type { SchedulerLabels } from '../types/labels.types.js'
import type { PlacementRefusal } from '../types/placement.types.js'

const evenements = (count: number) => `${count} ${count > 1 ? 'événements' : 'événement'}`

const REFUSED: Record<PlacementRefusal, string> = {
    overlap: 'un autre événement occupe ce créneau',
    closed: "en dehors des heures d'ouverture",
    rule: "cet emplacement n'est pas autorisé"
}

export const fr: SchedulerLabels = {
    today: "Aujourd'hui",
    previous: 'Précédent',
    next: 'Suivant',
    month: 'Mois',
    week: 'Semaine',
    day: 'Jour',
    agenda: 'Agenda',
    year: 'Année',
    resourceDay: 'Ressources',
    timelineDay: 'Chronologie du jour',
    timelineWeek: 'Chronologie de la semaine',
    timelineMonth: 'Chronologie du mois',
    allDay: 'Toute la journée',
    views: 'Vue',
    menu: 'Afficher ou masquer la barre latérale',
    sidebar: 'Calendrier',
    actions: "Plus d'actions",
    noEvents: 'Aucun événement',
    calendars: 'Mes agendas',
    searchEvents: 'Rechercher des événements',
    unscheduled: 'Non planifié',
    unassigned: 'Non attribué',
    newEvent: 'Nouvel événement',
    createEvent: 'Créer un événement',
    openEvent: 'Ouvrir les détails',
    more: (count) => `+${count} de plus`,
    dayCell: (date, count) =>
        count === 0 ? `${date}, aucun événement` : `${date}, ${evenements(count)}`,
    holidayDate: (date, holiday) => `${date}, ${holiday}`,
    weekNumber: (week) => `S${week}`,
    weekNumberLabel: (week) => `Semaine ${week}`,
    eventCount: evenements,
    duration: (hours, minutes) =>
        [hours > 0 ? `${hours} h` : '', minutes > 0 ? `${minutes} min` : '']
            .filter(Boolean)
            .join(' '),
    grid: (view) => `Agenda, vue ${view}`,
    event: (event, start, end) => `${event.title}, de ${start} à ${end}`,
    close: 'Fermer',
    deleteEvent: "Supprimer l'événement",
    recurring: {
        editTitle: "Modifier l'événement périodique",
        deleteTitle: "Supprimer l'événement périodique",
        occurrence: 'Cet événement',
        following: 'Cet événement et les suivants',
        series: 'Tous les événements',
        save: 'Enregistrer',
        delete: 'Supprimer',
        cancel: 'Annuler'
    },
    announce: {
        created: (event) => `${event.title} créé`,
        moved: (event, start) => `${event.title} déplacé : ${start}`,
        resized: (event, end) => `Nouvelle fin de ${event.title} : ${end}`,
        resizedStart: (event, start) => `Nouveau début de ${event.title} : ${start}`,
        moveStarted: (event) =>
            `Déplacement de ${event.title}. Flèches pour modifier, Entrée pour enregistrer, Échap pour annuler`,
        resizeStarted: (event, edge) =>
            edge === 'start'
                ? `Modification du début de ${event.title}. Flèches pour modifier, Entrée pour enregistrer, Échap pour annuler`
                : `Modification de la fin de ${event.title}. Flèches pour modifier, Entrée pour enregistrer, Échap pour annuler`,
        deleted: (event) => `${event.title} supprimé`,
        updated: (event) => `${event.title} mis à jour`,
        selected: (event) => `${event.title} sélectionné`,
        notEditable: (event) => `${event.title} ne peut pas être modifié`,
        refused: (event, reason) =>
            `${event.title} ne peut pas être placé ici : ${REFUSED[reason]}`,
        cancelled: 'Annulé',
        reverted: (event) => `Impossible d'enregistrer ${event.title}, modification annulée`,
        conflict: (event) => `${event.title} a été modifié ailleurs`,
        undone: (event) => `Modification de ${event.title} annulée`,
        redone: (event) => `Modification de ${event.title} rétablie`,
        outdated: (event) => `${event.title} a changé entre-temps, rien n'a été restauré`
    }
}

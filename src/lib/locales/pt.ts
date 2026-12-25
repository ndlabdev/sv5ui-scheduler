import type { SchedulerLabels } from '../types/labels.types.js'
import type { PlacementRefusal } from '../types/placement.types.js'

const eventos = (count: number) => `${count} ${count === 1 ? 'evento' : 'eventos'}`

const REFUSED: Record<PlacementRefusal, string> = {
    overlap: 'já existe outro evento neste horário',
    closed: 'fora do horário de funcionamento',
    rule: 'este lugar não é permitido'
}

export const pt: SchedulerLabels = {
    today: 'Hoje',
    previous: 'Anterior',
    next: 'Próximo',
    month: 'Mês',
    week: 'Semana',
    day: 'Dia',
    agenda: 'Agenda',
    year: 'Ano',
    resourceDay: 'Recursos',
    timelineDay: 'Linha do tempo do dia',
    timelineWeek: 'Linha do tempo da semana',
    timelineMonth: 'Linha do tempo do mês',
    allDay: 'Dia inteiro',
    views: 'Visualização',
    menu: 'Mostrar ou ocultar a barra lateral',
    sidebar: 'Calendário',
    actions: 'Mais ações',
    noEvents: 'Nenhum evento',
    calendars: 'Minhas agendas',
    searchEvents: 'Pesquisar eventos',
    unscheduled: 'Não agendado',
    unassigned: 'Não atribuído',
    newEvent: 'Novo evento',
    createEvent: 'Criar evento',
    openEvent: 'Abrir detalhes',
    more: (count) => `+${count} mais`,
    dayCell: (date, count) =>
        count === 0 ? `${date}, nenhum evento` : `${date}, ${eventos(count)}`,
    holidayDate: (date, holiday) => `${date}, ${holiday}`,
    weekNumber: (week) => `S${week}`,
    weekNumberLabel: (week) => `Semana ${week}`,
    eventCount: eventos,
    duration: (hours, minutes) =>
        [hours > 0 ? `${hours} h` : '', minutes > 0 ? `${minutes} min` : '']
            .filter(Boolean)
            .join(' '),
    grid: (view) => `Agenda, visualização ${view}`,
    event: (event, start, end) => `${event.title}, das ${start} às ${end}`,
    close: 'Fechar',
    deleteEvent: 'Excluir evento',
    recurring: {
        editTitle: 'Editar evento recorrente',
        deleteTitle: 'Excluir evento recorrente',
        occurrence: 'Este evento',
        following: 'Este e os eventos seguintes',
        series: 'Todos os eventos',
        save: 'Salvar',
        delete: 'Excluir',
        cancel: 'Cancelar'
    },
    announce: {
        created: (event) => `${event.title} criado`,
        moved: (event, start) => `${event.title} movido para ${start}`,
        resized: (event, end) => `Novo fim de ${event.title}: ${end}`,
        resizedStart: (event, start) => `Novo início de ${event.title}: ${start}`,
        moveStarted: (event) =>
            `Movendo ${event.title}. Setas para alterar, Enter para salvar, Escape para cancelar`,
        resizeStarted: (event, edge) =>
            edge === 'start'
                ? `Alterando o início de ${event.title}. Setas para alterar, Enter para salvar, Escape para cancelar`
                : `Alterando o fim de ${event.title}. Setas para alterar, Enter para salvar, Escape para cancelar`,
        deleted: (event) => `${event.title} excluído`,
        updated: (event) => `${event.title} atualizado`,
        selected: (event) => `${event.title} selecionado`,
        notEditable: (event) => `${event.title} não pode ser editado`,
        refused: (event, reason) => `${event.title} não pode ser colocado aqui: ${REFUSED[reason]}`,
        cancelled: 'Cancelado',
        reverted: (event) => `Não foi possível salvar ${event.title}, alteração desfeita`,
        conflict: (event) => `${event.title} foi atualizado em outro lugar`,
        undone: (event) => `Alteração em ${event.title} desfeita`,
        redone: (event) => `Alteração em ${event.title} refeita`,
        outdated: (event) => `${event.title} mudou desde então, nada foi restaurado`
    }
}

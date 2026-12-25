import type { SchedulerLabels } from '../types/labels.types.js'
import type { PlacementRefusal } from '../types/placement.types.js'

const rules = new Intl.PluralRules('ru')
const FORMS: Record<string, string> = { one: 'событие', few: 'события', many: 'событий' }
const sobytiya = (count: number) => `${count} ${FORMS[rules.select(count)] ?? 'события'}`

const REFUSED: Record<PlacementRefusal, string> = {
    overlap: 'в это время уже есть другое событие',
    closed: 'это нерабочее время',
    rule: 'это место недоступно'
}

export const ru: SchedulerLabels = {
    today: 'Сегодня',
    previous: 'Назад',
    next: 'Вперёд',
    month: 'Месяц',
    week: 'Неделя',
    day: 'День',
    agenda: 'Расписание',
    year: 'Год',
    resourceDay: 'Ресурсы',
    timelineDay: 'Шкала дня',
    timelineWeek: 'Шкала недели',
    timelineMonth: 'Шкала месяца',
    allDay: 'Весь день',
    views: 'Вид',
    menu: 'Показать или скрыть боковую панель',
    sidebar: 'Календарь',
    actions: 'Другие действия',
    noEvents: 'Нет событий',
    calendars: 'Мои календари',
    searchEvents: 'Поиск событий',
    unscheduled: 'Не запланировано',
    unassigned: 'Не назначено',
    newEvent: 'Новое событие',
    createEvent: 'Создать событие',
    openEvent: 'Открыть подробности',
    more: (count) => `+${count} ещё`,
    dayCell: (date, count) =>
        count === 0 ? `${date}, нет событий` : `${date}, ${sobytiya(count)}`,
    holidayDate: (date, holiday) => `${date}, ${holiday}`,
    weekNumber: (week) => `Н${week}`,
    weekNumberLabel: (week) => `Неделя ${week}`,
    eventCount: sobytiya,
    duration: (hours, minutes) =>
        [hours > 0 ? `${hours} ч` : '', minutes > 0 ? `${minutes} мин` : '']
            .filter(Boolean)
            .join(' '),
    grid: (view) => `Календарь, вид: ${view}`,
    event: (event, start, end) => `${event.title}, с ${start} до ${end}`,
    close: 'Закрыть',
    deleteEvent: 'Удалить событие',
    recurring: {
        editTitle: 'Изменить повторяющееся событие',
        deleteTitle: 'Удалить повторяющееся событие',
        occurrence: 'Только это событие',
        following: 'Это и последующие события',
        series: 'Все события',
        save: 'Сохранить',
        delete: 'Удалить',
        cancel: 'Отмена'
    },
    announce: {
        created: (event) => `Создано: ${event.title}`,
        moved: (event, start) => `${event.title} перенесено на ${start}`,
        resized: (event, end) => `Новое окончание ${event.title}: ${end}`,
        resizedStart: (event, start) => `Новое начало ${event.title}: ${start}`,
        moveStarted: (event) =>
            `Перемещение: ${event.title}. Стрелки для изменения, Enter для сохранения, Escape для отмены`,
        resizeStarted: (event, edge) =>
            edge === 'start'
                ? `Изменение начала: ${event.title}. Стрелки для изменения, Enter для сохранения, Escape для отмены`
                : `Изменение окончания: ${event.title}. Стрелки для изменения, Enter для сохранения, Escape для отмены`,
        deleted: (event) => `Удалено: ${event.title}`,
        updated: (event) => `Обновлено: ${event.title}`,
        selected: (event) => `Выбрано: ${event.title}`,
        notEditable: (event) => `Нельзя изменить: ${event.title}`,
        refused: (event, reason) => `Нельзя разместить ${event.title} здесь: ${REFUSED[reason]}`,
        cancelled: 'Отменено',
        reverted: (event) => `Не удалось сохранить ${event.title}, изменение отменено`,
        conflict: (event) => `${event.title} изменено в другом месте`,
        undone: (event) => `Отменено изменение: ${event.title}`,
        redone: (event) => `Повторено изменение: ${event.title}`,
        outdated: (event) => `${event.title}: событие с тех пор изменилось, ничего не восстановлено`
    }
}

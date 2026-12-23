import { useEventListener } from 'sv5ui'
import type {
    GridFocus,
    InteractionContext,
    InteractionPlugin
} from '../../types/interaction.types.js'
import { describeEvent } from '../../core/a11y/announce.js'
import {
    clampFocus,
    isNavigationKey,
    navigate,
    type GridShape
} from '../../core/a11y/grid-navigation.js'
import { isInteractiveTarget, isTextField } from '../../dom/targets.js'
import { formatLongDate, formatTime } from '../../core/time/format.js'
import { atClockMinutes, isAfter, isBefore, isSameDay } from '../../core/time/zone.js'
import { isWholeDay } from '../../core/layout/segments.js'
import type { SchedulerEvent } from '../../types/event.types.js'
import { isEditable } from '../../core/store/normalize.js'
import type { GestureController } from '../engine/controller.svelte.js'
import type { GesturePoint } from '../engine/gesture.js'

const MINUTES_PER_HOUR = 60
const DEFAULT_MINUTES = 540
const TIMED_CELL = '[data-sch-day-index]:not([data-sch-all-day])'

export function keyboardInteraction<T>(controller: GestureController<T>): InteractionPlugin<T> {
    return {
        name: 'keyboard',
        attach: (context) => (node) => {
            if (!node.hasAttribute('tabindex')) node.tabIndex = 0
            node.setAttribute('role', 'application')
            node.setAttribute('aria-label', context.scheduler.labels.grid(context.viewLabel))

            useEventListener(node, 'keydown', (event) => {
                if (belongsToChild(event, node)) return
                if (handleKey(event, context, controller, node)) event.preventDefault()
            })
            useEventListener(node, 'focus', () => {
                context.setFocus(currentFocus(context, node))
            })
            useEventListener(node, 'blur', () => {
                if (!controller.active) context.setFocus(null)
            })
        }
    }
}

function belongsToChild(event: KeyboardEvent, node: HTMLElement): boolean {
    if (!isInteractiveTarget(event.target, node) || event.key === 'Escape') return false
    const removal = event.key === 'Delete' || event.key === 'Backspace'
    return !removal || isTextField(event.target)
}

function handleKey<T>(
    event: KeyboardEvent,
    context: InteractionContext<T>,
    controller: GestureController<T>,
    node: HTMLElement
): boolean {
    if (event.key === 'Escape') return escape(context, controller)
    if (event.key === 'Enter') return enter(context, controller)
    if (event.key === 'Delete' || event.key === 'Backspace') return remove(context)
    if (event.key === ' ') return selectAtFocus(context, node)
    if (isNavigationKey(event.key)) {
        const shape = shapeOf(context, node)
        const result = navigate(currentFocus(context, node), event.key, shape)
        context.setFocus(result.focus)
        if (result.step !== 0) context.step(result.step)
        context.announce(describeFocus(result.focus, context))
        return true
    }
    return false
}

function escape<T>(context: InteractionContext<T>, controller: GestureController<T>): boolean {
    if (controller.active) {
        controller.cancel()
        return true
    }
    if (context.selectedEventId !== null) {
        context.select(null)
        return true
    }
    return false
}

function enter<T>(context: InteractionContext<T>, controller: GestureController<T>): boolean {
    if (!context.focus) return false
    const point = pointFor(context.focus, context)
    if (!controller.createAt(point)) context.selectSlot(point)
    return true
}

function remove<T>(context: InteractionContext<T>): boolean {
    const id = context.selectedEventId
    if (id === null) return false
    const before = context.getEvent(id) ?? context.events.find((event) => event.id === id)
    if (!before) return false
    if (!isEditable(before, context.scheduler.editable)) {
        context.announce(context.scheduler.labels.announce.notEditable(before))
        return true
    }
    context.commit({ kind: 'delete', eventId: before.id, before, after: null })
    context.select(null)
    context.announce(context.scheduler.labels.announce.deleted(before))
    return true
}

function selectAtFocus<T>(context: InteractionContext<T>, node: HTMLElement): boolean {
    const candidates = eventsAt(currentFocus(context, node), context)
    if (candidates.length === 0) return false
    const current = candidates.findIndex((event) => event.id === context.selectedEventId)
    const next = candidates[(current + 1) % candidates.length]
    context.select(next.id)
    context.announce(context.scheduler.labels.announce.selected(next))
    return true
}

function eventsAt<T>(focus: GridFocus, context: InteractionContext<T>): SchedulerEvent<T>[] {
    const day = context.days[focus.dayIndex]
    if (!day) return []
    const dayEnd = day.add({ days: 1 })
    const onDay = context.events.filter(
        (event) => isBefore(event.start, dayEnd) && isAfter(event.end, day)
    )
    if (focus.minutes === null) return onDay
    const slotStart = atClockMinutes(day, focus.minutes)
    const slotEnd = atClockMinutes(day, focus.minutes + context.scale.slotMinutes)
    return onDay.filter(
        (event) =>
            !isWholeDay(event) && isBefore(event.start, slotEnd) && isAfter(event.end, slotStart)
    )
}

function shapeOf<T>(context: InteractionContext<T>, node: HTMLElement): GridShape {
    return {
        days: context.days.length,
        columnsPerRow: context.columnsPerRow,
        slotMinutes: context.scale.slotMinutes,
        firstMinute: context.scale.startHour * MINUTES_PER_HOUR,
        minutesPerDay: context.scale.endHour * MINUTES_PER_HOUR,
        rtl: getComputedStyle(node).direction === 'rtl'
    }
}

function currentFocus<T>(context: InteractionContext<T>, node: HTMLElement): GridFocus {
    const shape = shapeOf(context, node)
    const timed = node.querySelector(TIMED_CELL) !== null
    if (context.focus) {
        const kept = timed ? context.focus : { ...context.focus, minutes: null }
        return clampFocus(kept, shape)
    }
    const today = context.days.findIndex((day) => isSameDay(day, context.scheduler.now))
    return clampFocus({ dayIndex: today, minutes: timed ? DEFAULT_MINUTES : null }, shape)
}

function pointFor<T>(focus: GridFocus, context: InteractionContext<T>): GesturePoint {
    const day = context.days[focus.dayIndex] ?? context.days[0]
    if (focus.minutes === null) return { date: day, allDay: true }
    return { date: atClockMinutes(day, focus.minutes), allDay: false }
}

function describeFocus<T>(focus: GridFocus, context: InteractionContext<T>): string {
    const point = pointFor(focus, context)
    const { locale, hour12 } = context.scheduler
    const date = formatLongDate(point.date, locale)
    const time = point.allDay
        ? context.scheduler.labels.allDay
        : formatTime(point.date, locale, hour12)
    const occupied = context.getEvent(context.selectedEventId ?? '')
    return occupied
        ? describeEvent(occupied, { labels: context.scheduler.labels, locale, hour12 })
        : `${date}, ${time}`
}

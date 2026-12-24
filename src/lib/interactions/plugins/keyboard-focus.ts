import { tick } from 'svelte'
import { clampFocus, type GridShape } from '../../core/a11y/grid-navigation.js'
import { atClockMinutes, isAfter, isSameDay } from '../../core/time/zone.js'
import type { GridFocus, InteractionContext } from '../../types/interaction.types.js'
import { minutesOfDay, type GesturePoint } from '../engine/gesture.js'

const MINUTES_PER_HOUR = 60
const DEFAULT_MINUTES = 540
const TIMED_CELL = '[data-sch-day-index]:not([data-sch-all-day])'
const ALL_DAY_CELL = '[data-sch-day-index][data-sch-all-day]'
const DAY_CELL = '[data-sch-day-cell]'

export function focusTarget(node: HTMLElement): HTMLElement {
    return node.querySelector<HTMLElement>('[data-sch-focus-target]') ?? node
}

export function isTimeGrid(node: HTMLElement): boolean {
    return node.querySelector(TIMED_CELL) !== null
}

export function isDayGrid(node: HTMLElement): boolean {
    return node.querySelector(DAY_CELL) !== null
}

export function hasAllDayRow(node: HTMLElement): boolean {
    return isTimeGrid(node) && node.querySelector(ALL_DAY_CELL) !== null
}

export function shapeOf<T>(context: InteractionContext<T>, node: HTMLElement): GridShape {
    return {
        days: context.days.length,
        columnsPerRow: context.columnsPerRow,
        slotMinutes: context.scale.slotMinutes,
        firstMinute: context.scale.startHour * MINUTES_PER_HOUR,
        minutesPerDay: context.scale.endHour * MINUTES_PER_HOUR,
        rtl: getComputedStyle(node).direction === 'rtl',
        allDayRow: hasAllDayRow(node)
    }
}

export function currentFocus<T>(context: InteractionContext<T>, node: HTMLElement): GridFocus {
    const shape = shapeOf(context, node)
    const timed = isTimeGrid(node)
    if (context.focus) {
        const wholeDay = !timed || (context.focus.minutes === null && shape.allDayRow)
        const minutes = wholeDay ? null : (context.focus.minutes ?? DEFAULT_MINUTES)
        return clampFocus({ ...context.focus, minutes }, shape)
    }
    const today = context.days.findIndex((day) => isSameDay(day, context.scheduler.now))
    return clampFocus({ dayIndex: today, minutes: timed ? DEFAULT_MINUTES : null }, shape)
}

export function focusAt<T>(
    point: GesturePoint,
    context: InteractionContext<T>,
    node: HTMLElement
): GridFocus {
    const shown = context.days.findIndex(
        (day) => isSameDay(day, point.date) || isAfter(day, point.date)
    )
    const dayIndex = shown === -1 ? context.days.length - 1 : shown
    const minutes = point.allDay ? null : minutesOfDay(point.date)
    return clampFocus({ dayIndex, minutes }, shapeOf(context, node))
}

export function pointFor<T>(focus: GridFocus, context: InteractionContext<T>): GesturePoint {
    const day = context.days[focus.dayIndex] ?? context.days[0]
    if (focus.minutes === null) return { date: day, allDay: true }
    return { date: atClockMinutes(day, focus.minutes), allDay: false }
}

export function revealFocus(node: HTMLElement): void {
    void tick().then(() => {
        const root = node.closest('[data-sch-scheduler]') ?? node
        const ring = root.querySelector('[data-sch-focus]')
        ring?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    })
}

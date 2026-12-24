import { tick } from 'svelte'
import {
    clampFocus,
    navigate,
    type GridShape,
    type NavigationKey,
    type NavigationResult
} from '../../core/a11y/grid-navigation.js'
import { columnIndexOf, columnResourceId } from '../../core/layout/columns.js'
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
        days: (context.columns ?? context.days).length,
        columnsPerRow: context.columns?.length ?? context.columnsPerRow,
        slotMinutes: context.scale.slotMinutes,
        firstMinute: context.scale.startHour * MINUTES_PER_HOUR,
        minutesPerDay: context.scale.endHour * MINUTES_PER_HOUR,
        rtl: getComputedStyle(node).direction === 'rtl',
        allDayRow: hasAllDayRow(node)
    }
}

function onColumn<T>(
    focus: GridFocus,
    context: InteractionContext<T>,
    change: (column: GridFocus) => GridFocus
): GridFocus {
    const { dayIndex, minutes } = change({
        dayIndex: columnIndexOf(focus, context.columns),
        minutes: focus.minutes
    })
    const column = context.columns?.[dayIndex]
    return column
        ? { dayIndex: column.dayIndex, minutes, resourceId: columnResourceId(column) }
        : { dayIndex, minutes }
}

export function clampToGrid<T>(
    focus: GridFocus,
    context: InteractionContext<T>,
    node: HTMLElement
): GridFocus {
    return onColumn(focus, context, (column) => clampFocus(column, shapeOf(context, node)))
}

export interface FocusMove<T> {
    readonly context: InteractionContext<T>
    readonly shape: GridShape
    readonly key: NavigationKey
}

export function navigateGrid<T>(
    focus: GridFocus,
    { context, shape, key }: FocusMove<T>
): NavigationResult {
    let step: NavigationResult['step'] = 0
    const next = onColumn(focus, context, (column) => {
        const result = navigate(column, key, shape)
        step = result.step
        return result.focus
    })
    return { focus: next, step }
}

export function currentFocus<T>(context: InteractionContext<T>, node: HTMLElement): GridFocus {
    const shape = shapeOf(context, node)
    const timed = isTimeGrid(node)
    if (context.focus) {
        const wholeDay = !timed || (context.focus.minutes === null && shape.allDayRow)
        const minutes = wholeDay ? null : (context.focus.minutes ?? DEFAULT_MINUTES)
        return clampToGrid({ ...context.focus, minutes }, context, node)
    }
    const today = context.days.findIndex((day) => isSameDay(day, context.scheduler.now))
    return clampToGrid({ dayIndex: today, minutes: timed ? DEFAULT_MINUTES : null }, context, node)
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
    return clampToGrid({ dayIndex, minutes, resourceId: point.resourceId }, context, node)
}

export function pointFor<T>(focus: GridFocus, context: InteractionContext<T>): GesturePoint {
    const day = context.days[focus.dayIndex] ?? context.days[0]
    const { minutes, resourceId } = focus
    if (minutes === null) return { date: day, allDay: true, resourceId }
    return { date: atClockMinutes(day, minutes), allDay: false, resourceId }
}

export function revealFocus(node: HTMLElement): void {
    void tick().then(() => {
        const root = node.closest('[data-sch-scheduler]') ?? node
        const ring = root.querySelector('[data-sch-focus]')
        ring?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    })
}

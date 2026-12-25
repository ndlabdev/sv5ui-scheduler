import { useEventListener } from 'sv5ui'
import { tick } from 'svelte'
import type {
    GridFocus,
    InteractionContext,
    InteractionPlugin
} from '../../types/interaction.types.js'
import { describeEvent, withResource } from '../../core/a11y/announce.js'
import { isNavigationKey } from '../../core/a11y/grid-navigation.js'
import { isInteractiveTarget, isTextField } from '../../dom/targets.js'
import { formatLongDate, formatTime } from '../../core/time/format.js'
import { atClockMinutes, isAfter, isBefore } from '../../core/time/zone.js'
import { columnIndexOf, columnLookup } from '../../core/layout/columns.js'
import { rowIndexOf } from '../../core/layout/resources.js'
import { isWholeDay } from '../../core/layout/segments.js'
import type { SchedulerEvent } from '../../types/event.types.js'
import type { GridRow } from '../../types/layout.types.js'
import { isEditable } from '../../core/store/normalize.js'
import type { GestureController } from '../engine/controller.svelte.js'
import { announceContextOf } from '../engine/describe.js'
import type { ResizeEdge } from '../engine/gesture.js'
import { KeyboardEdit } from './keyboard-edit.js'
import {
    currentFocus,
    focusTarget,
    hasAllDayRow,
    navigateGrid,
    pointFor,
    revealFocus,
    shapeOf
} from './keyboard-focus.js'

const MOVE = { letter: 'm', code: 'KeyM' }
const RESIZE = { letter: 'r', code: 'KeyR' }
const UNDO = { letter: 'z', code: 'KeyZ' }

export function keyboardInteraction<T>(controller: GestureController<T>): InteractionPlugin<T> {
    const edit = new KeyboardEdit<T>(controller)
    return {
        name: 'keyboard',
        attach: (context) => (node) => {
            const target = focusTarget(node)
            if (!target.hasAttribute('tabindex')) target.tabIndex = 0
            if (!target.hasAttribute('role')) target.setAttribute('role', 'application')
            target.setAttribute('aria-label', context.scheduler.labels.grid(context.viewLabel))

            useEventListener(node, 'keydown', (event) => {
                if (stepHistory(event, context)) {
                    event.preventDefault()
                    keepFocus(target)
                    return
                }
                if (belongsToChild(event, node)) return
                const handled = edit.active
                    ? !hasModifier(event) && edit.handle(event.key)
                    : startEdit(event, selectedEvent(context), edit) ||
                      handleKey(event, context, controller, node)
                if (handled) event.preventDefault()
            })
            useEventListener(node, 'mousedown', (event) => {
                if (!isEmptyCellOutside(event.target, target)) return
                event.preventDefault()
                target.focus({ preventScroll: true })
            })
            useEventListener(target, 'focus', () => {
                context.setFocus(currentFocus(context, node))
            })
            useEventListener(target, 'blur', () => {
                queueMicrotask(() => {
                    if (target.ownerDocument.activeElement !== target) edit.leave()
                    if (!controller.active) context.setFocus(null)
                })
            })
            useEventListener(node.ownerDocument, 'pointerdown', () => edit.leave(), {
                capture: true
            })
            const unmountEdit = edit.mount({ context, node, target })
            return () => {
                unmountEdit()
                dropFocusWith(target, context)
            }
        },
        attachEvent: (context, position) => (node) => {
            useEventListener(node, 'keydown', (event) => {
                if (isTextField(event.target)) return
                const shown = context.getEvent(position.event.id) ?? position.event
                if (startEdit(event, shown, edit)) event.preventDefault()
            })
        }
    }
}

function isEmptyCellOutside(element: EventTarget | null, target: HTMLElement): boolean {
    if (!(element instanceof Element) || target.contains(element)) return false
    return element.closest('[data-sch-day-index]') !== null && !element.closest('button')
}

function hasModifier(event: KeyboardEvent): boolean {
    return event.ctrlKey || event.metaKey || event.altKey
}

function stepHistory<T>(event: KeyboardEvent, context: InteractionContext<T>): boolean {
    const isShortcut = (event.ctrlKey || event.metaKey) && !event.altKey && isLetter(event, UNDO)
    if (!isShortcut || event.defaultPrevented || isTextField(event.target)) return false
    return event.shiftKey ? context.redo() : context.undo()
}

function dropFocusWith<T>(target: HTMLElement, context: InteractionContext<T>): void {
    const held = context.focus
    queueMicrotask(() => {
        if (!target.isConnected && context.focus === held) context.setFocus(null)
    })
}

function keepFocus(target: HTMLElement): void {
    const { ownerDocument } = target
    void tick().then(() => {
        const isLost = ownerDocument.activeElement === ownerDocument.body
        if (isLost) target.focus({ preventScroll: true })
    })
}

function startEdit<T>(
    event: KeyboardEvent,
    target: SchedulerEvent<T> | undefined,
    edit: KeyboardEdit<T>
): boolean {
    if (!target || event.defaultPrevented) return false
    const edge = requestedEdge(event)
    if (edge === undefined) return false
    edit.start({ event: target, edge })
    return true
}

function requestedEdge(event: KeyboardEvent): ResizeEdge | null | undefined {
    if (hasModifier(event)) return undefined
    if (isLetter(event, MOVE)) return null
    if (isLetter(event, RESIZE)) return event.shiftKey ? 'start' : 'end'
    return undefined
}

function isLetter(event: KeyboardEvent, { letter, code }: typeof MOVE): boolean {
    const key = event.key.toLowerCase()
    if (/^[a-z]$/.test(key)) return key === letter
    return /^\p{L}$/u.test(key) && event.code === code
}

function selectedEvent<T>(context: InteractionContext<T>): SchedulerEvent<T> | undefined {
    if (context.selectedEventId === null) return undefined
    const id = context.getEvent(context.selectedEventId)?.id ?? context.selectedEventId
    return context.events.find((event) => event.id === id)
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
        const result = navigateGrid(currentFocus(context, node), { context, shape, key: event.key })
        context.setFocus(result.focus)
        revealFocus(node)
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
    if (!context.commit({ kind: 'delete', eventId: before.id, before, after: null })) return true
    context.select(null)
    context.announce(context.scheduler.labels.announce.deleted(before))
    return true
}

function selectAtFocus<T>(context: InteractionContext<T>, node: HTMLElement): boolean {
    const candidates = eventsAt(currentFocus(context, node), context, hasAllDayRow(node))
    if (candidates.length === 0) return false
    const current = candidates.findIndex((event) => event.id === context.selectedEventId)
    const next = candidates[(current + 1) % candidates.length]
    context.select(next.id)
    context.announce(context.scheduler.labels.announce.selected(next))
    return true
}

function eventsAt<T>(
    focus: GridFocus,
    context: InteractionContext<T>,
    allDayRow: boolean
): SchedulerEvent<T>[] {
    const day = context.days[focus.dayIndex]
    if (!day) return []
    const dayEnd = day.add({ days: 1 })
    const onDay = context.events.filter(
        (event) =>
            isBefore(event.start, dayEnd) &&
            isAfter(event.end, day) &&
            isInColumn(event, focus, context)
    )
    if (focus.minutes === null) return allDayRow ? onDay.filter(isWholeDay) : onDay
    const slotStart = atClockMinutes(day, focus.minutes)
    const slotEnd = atClockMinutes(day, focus.minutes + context.scale.slotMinutes)
    return onDay.filter(
        (event) =>
            (context.rows !== undefined || !isWholeDay(event)) &&
            isBefore(event.start, slotEnd) &&
            isAfter(event.end, slotStart)
    )
}

function isInColumn<T>(
    event: SchedulerEvent<T>,
    focus: GridFocus,
    context: InteractionContext<T>
): boolean {
    const { rows } = context
    if (rows) return isInRow(event, focus, rows)
    if (!context.columns) return true
    const { dayIndex } = focus
    const shown = columnLookup(context.columns)(dayIndex, event.resourceId)
    return shown === columnIndexOf(focus, context.columns)
}

function isInRow(
    { resourceId }: SchedulerEvent,
    focus: GridFocus,
    rows: readonly GridRow[]
): boolean {
    const row = rows[rowIndexOf(resourceId ?? null, rows)]
    const isHidden = row?.hiddenIds.some((id) => id === resourceId)
    return !isHidden && row === rows[rowIndexOf(focus.resourceId, rows)]
}

function describeFocus<T>(focus: GridFocus, context: InteractionContext<T>): string {
    const point = pointFor(focus, context)
    const announceContext = announceContextOf(context)
    const { locale, hour12 } = announceContext
    const date = formatLongDate(point.date, locale)
    const time = point.allDay
        ? context.scheduler.labels.allDay
        : formatTime(point.date, locale, hour12)
    const occupied = context.getEvent(context.selectedEventId ?? '')
    return occupied
        ? describeEvent(occupied, announceContext)
        : withResource(`${date}, ${time}`, focus.resourceId, announceContext)
}

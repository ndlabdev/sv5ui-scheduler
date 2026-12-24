import { announceRefused, describeTimes, withResource } from '../../core/a11y/announce.js'
import { isNavigationKey, navigate, type NavigationKey } from '../../core/a11y/grid-navigation.js'
import { isWholeDay } from '../../core/layout/segments.js'
import { isEditable } from '../../core/store/normalize.js'
import { weekDayOf } from '../../core/time/week.js'
import {
    atClockMinutes,
    isAfter,
    isBefore,
    isSameDay,
    max,
    startOfDay
} from '../../core/time/zone.js'
import type { SchedulerEvent } from '../../types/event.types.js'
import type { GridFocus, InteractionContext } from '../../types/interaction.types.js'
import type { GestureController } from '../engine/controller.svelte.js'
import { announceContextOf } from '../engine/describe.js'
import {
    lastCoveredDay,
    type DraftRange,
    type GesturePoint,
    type ResizeEdge
} from '../engine/gesture.js'
import {
    clampToGrid,
    currentFocus,
    focusAt,
    hasAllDayRow,
    isDayGrid,
    isTimeGrid,
    navigateGrid,
    revealFocus,
    shapeOf
} from './keyboard-focus.js'

const DAYS_PER_WEEK = 7
const VERTICAL: readonly string[] = ['ArrowUp', 'ArrowDown']
const PAGING: readonly string[] = ['PageUp', 'PageDown']

interface Grid<T> {
    readonly context: InteractionContext<T>
    readonly node: HTMLElement
    readonly target: HTMLElement
}

interface Subject<T> {
    readonly event: SchedulerEvent<T>
    readonly edge: ResizeEdge | null
}

interface Run<T> extends Grid<T>, Subject<T> {
    readonly focus: GridFocus
}

interface Trip {
    readonly focus: GridFocus
    readonly undo: () => void
}

export class KeyboardEdit<T> {
    readonly #controller: GestureController<T>
    #grid: Grid<T> | null = null
    #run: Run<T> | null = null

    constructor(controller: GestureController<T>) {
        this.#controller = controller
    }

    get active(): boolean {
        return this.#run !== null && this.#controller.active
    }

    mount(grid: Grid<T>): () => void {
        this.#grid = grid
        return () =>
            queueMicrotask(() => {
                if (grid.node.isConnected || !this.active) return
                this.#run = null
                this.#controller.abandon()
            })
    }

    start(subject: Subject<T>): void {
        const grid = this.#grid
        if (!grid || this.#controller.active) return
        const { event, edge } = subject
        const { context } = grid
        const { announce } = context.scheduler.labels
        if (!isEditable(event, context.scheduler.editable)) {
            context.announce(announce.notEditable(event))
            return
        }
        if (!canHold(event, grid)) return
        grid.target.focus({ preventScroll: true })
        context.select(event.id)
        this.#controller.bookmark()
        const run = { ...grid, ...subject, focus: openingFocus(grid, subject) }
        this.#begin(run)
        this.#moveTo(run, run.focus)
        context.announce(edge ? announce.resizeStarted(event, edge) : announce.moveStarted(event))
    }

    handle(key: string): boolean {
        const run = this.#run
        if (!run) return false
        if (key === 'Enter') this.#save(run)
        else if (key === 'Escape') this.#cancel(run)
        else if (isNavigationKey(key)) this.#step(run, key)
        else return key === ' '
        return true
    }

    leave(): void {
        if (!this.active) return
        this.#run = null
        this.#controller.cancel({ stay: true })
    }

    #begin(run: Run<T>): void {
        const point = pointAt(run, run.focus)
        if (!run.edge) this.#controller.beginMove(run.event, point)
        else {
            const date = point.allDay ? edgeDay(run.event, run.edge) : run.event[run.edge]
            this.#controller.beginResize(run.event, run.edge, { ...point, date })
        }
    }

    #step(run: Run<T>, key: NavigationKey): void {
        const trip = travel(run, key)
        const point = pointAt(run, trip.focus)
        if (keepsLength(run, point)) {
            this.#controller.update(point)
            this.#moveTo(run, trip.focus)
        } else trip.undo()
        const session = this.#controller.session
        if (!session) return
        const { event, refusal } = session
        const times = describeDraft({ resourceId: event.resourceId, ...session.draft }, run.context)
        const { labels } = run.context.scheduler
        run.context.announce(
            refusal ? `${times}. ${announceRefused(event, refusal, labels)}` : times
        )
    }

    #save(run: Run<T>): void {
        const { context, node } = run
        const refusal = this.#controller.refusal()
        if (refusal) {
            context.announce(announceRefused(run.event, refusal, context.scheduler.labels))
            return
        }
        this.#run = null
        if (!this.#controller.commit()) {
            context.announce(context.scheduler.labels.announce.cancelled)
        }
        context.setFocus(currentFocus(context, node))
    }

    #cancel(run: Run<T>): void {
        const { context, node, event } = run
        this.#run = null
        this.#controller.cancel()
        const timed = isTimed(run)
        context.setFocus(focusAt({ ...placeOf(event), allDay: !timed }, context, node))
        context.setFocus(currentFocus(context, node))
        revealFocus(node)
    }

    #moveTo(run: Run<T>, focus: GridFocus): void {
        this.#run = { ...run, focus }
        run.context.setFocus(focus)
        revealFocus(run.node)
    }
}

function canHold<T>(event: SchedulerEvent<T>, { context, node }: Grid<T>): boolean {
    return (
        context.rows !== undefined || !isWholeDay(event) || !isTimeGrid(node) || hasAllDayRow(node)
    )
}

function isTimed<T>({ context, node, event }: Grid<T> & Pick<Subject<T>, 'event'>): boolean {
    if (!isTimeGrid(node)) return false
    return context.rows ? event.allDay !== true : !isWholeDay(event)
}

function edgeDay(event: SchedulerEvent, edge: ResizeEdge) {
    return edge === 'end' ? lastCoveredDay(event.end) : startOfDay(event.start)
}

function openingFocus<T>(grid: Grid<T>, { event, edge }: Subject<T>): GridFocus {
    const { context, node } = grid
    const timed = isTimed({ ...grid, event })
    const lastSlot = max(event.start, event.end.subtract({ minutes: context.scale.slotMinutes }))
    const lastHeld = timed ? lastSlot : edgeDay(event, 'end')
    const date = edge === 'end' ? lastHeld : event.start
    if ((edge || timed) && !isShown(date, context.days)) context.navigate(date)
    return focusAt({ ...placeOf(event), date, allDay: !timed }, context, node)
}

function placeOf({ start, resourceId }: SchedulerEvent): Pick<GesturePoint, 'date' | 'resourceId'> {
    return { date: start, resourceId: resourceId ?? null }
}

function isShown(date: SchedulerEvent['start'], days: readonly SchedulerEvent['start'][]): boolean {
    const last = days[days.length - 1]
    return !isBefore(date, days[0]) && isBefore(date, last.add({ days: 1 }))
}

function pointAt<T>({ context, node, edge }: Run<T>, focus: GridFocus): GesturePoint {
    const day = context.days[focus.dayIndex]
    const { minutes, resourceId } = focus
    if (minutes === null) {
        return { date: day, allDay: true, keepsTime: isDayGrid(node), resourceId }
    }
    const covered = edge === 'end' ? context.scale.slotMinutes : 0
    return { date: atClockMinutes(day, minutes + covered), allDay: false, resourceId }
}

function keepsLength<T>({ event, edge }: Run<T>, point: GesturePoint): boolean {
    if (!edge) return true
    if (edge === 'start') return isBefore(point.date, event.end)
    return point.allDay
        ? !isBefore(point.date, startOfDay(event.start))
        : isAfter(point.date, event.start)
}

function travel<T>(run: Run<T>, key: NavigationKey): Trip {
    const { context, node, focus } = run
    const stay: Trip = { focus, undo: () => undefined }
    const byDay = isDayGrid(node)
    if (!context.rows && focus.minutes === null && !byDay && VERTICAL.includes(key)) return stay

    const { focus: next, step } = nextFocus(run, key)
    if (step === 0) return { ...stay, focus: next }
    const [first] = context.days
    const from = context.days[focus.dayIndex]
    context.step(step)
    if (isSameDay(first, context.days[0])) return stay
    const undo = () => context.step(step === 1 ? -1 : 1)
    const target = byDay ? dayAfterStep({ from, key, step }, context) : -1
    const landed = target === -1 ? next : { ...next, dayIndex: target }
    return { focus: clampToGrid(landed, context, node), undo }
}

function nextFocus<T>({ context, node, focus, edge }: Run<T>, key: NavigationKey) {
    const shape = { ...shapeOf(context, node), allDayRow: false }
    if (edge && context.rows && VERTICAL.includes(key)) return { focus, step: 0 as const }
    if (!edge || !context.columns) return navigateGrid(focus, { context, shape, key })
    const days = context.days.length
    return navigate(focus, key, { ...shape, days, columnsPerRow: days })
}

interface DayStep {
    readonly from: SchedulerEvent['start']
    readonly key: NavigationKey
    readonly step: 1 | -1
}

function dayAfterStep<T>({ from, key, step }: DayStep, context: InteractionContext<T>): number {
    const hidden = context.scheduler.hiddenDays
    const nextShown = () => {
        let day = from.add({ days: step })
        while (hidden.includes(weekDayOf(day))) day = day.add({ days: step })
        return day
    }
    const target = PAGING.includes(key)
        ? from.add({ months: step })
        : VERTICAL.includes(key)
          ? from.add({ days: DAYS_PER_WEEK * step })
          : nextShown()
    return context.days.findIndex((day) => isSameDay(day, target))
}

function describeDraft<T>(draft: DraftRange, context: InteractionContext<T>): string {
    const announceContext = announceContextOf(context)
    return withResource(describeTimes(draft, announceContext), draft.resourceId, announceContext)
}

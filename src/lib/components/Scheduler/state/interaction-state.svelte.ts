import type { ZonedDateTime } from '@internationalized/date'
import { tick } from 'svelte'
import type { MutationRequest } from '../../../core/store/mutations.svelte.js'
import { GestureController } from '../../../interactions/engine/controller.svelte.js'
import {
    collectColumnRects,
    resolveHit,
    type ColumnRect
} from '../../../interactions/engine/hit-test.js'
import {
    collectTimelineRects,
    resolveTimelineHit,
    type TimelineRects
} from '../../../interactions/engine/timeline-hit.js'
import { isWholeDay } from '../../../core/layout/segments.js'
import { snapToSlot } from '../../../interactions/engine/snap.js'
import type {
    GridFocus,
    HitTarget,
    InteractionContext,
    InteractionPreview,
    SlotSelection
} from '../../../types/interaction.types.js'
import type { SchedulerContext } from '../../../types/context.types.js'
import type { SchedulerEvent } from '../../../types/event.types.js'
import type { PlacementRefusal } from '../../../types/placement.types.js'
import type { GridColumn, GridRow, TimeScale } from '../../../types/layout.types.js'
import type { DateRange } from '../../../types/range.types.js'

export interface InteractionStateOptions<T> {
    readonly root: () => HTMLElement | null
    readonly view: () => string
    readonly viewLabel: () => string
    readonly range: () => DateRange
    readonly days: () => ZonedDateTime[]
    readonly columns?: () => GridColumn[] | undefined
    readonly rows?: () => GridRow[] | undefined
    readonly columnsPerRow: () => number
    readonly scale: () => TimeScale
    readonly scheduler: () => SchedulerContext
    readonly slotMinutes: () => number
    readonly creatable: () => boolean
    readonly proposeCreate: () => boolean
    readonly selectSlot: (point: Pick<HitTarget, 'date' | 'allDay' | 'resourceId'>) => void
    readonly selectRange: (selection: SlotSelection) => void
    readonly findEvent: (eventId: string) => SchedulerEvent<T> | undefined
    readonly isGone: (event: SchedulerEvent) => boolean
    readonly bookmark: () => () => void
    readonly events: () => readonly SchedulerEvent<T>[]
    readonly commit: (request: MutationRequest<T>) => boolean
    readonly checkPlacement: (request: MutationRequest<T>) => PlacementRefusal | null
    readonly undo: () => boolean
    readonly redo: () => boolean
    readonly step: (direction: 1 | -1) => void
    readonly navigate: (date: ZonedDateTime, view?: string) => void
    readonly announce: (message: string) => void
}

export class InteractionState<T> {
    selectedEventId = $state<string | null>(null)
    focus = $state.raw<GridFocus | null>(null)
    preview = $state.raw<InteractionPreview<T> | null>(null)
    readonly gesture: GestureController<T>
    readonly context: InteractionContext<T>
    readonly #options: InteractionStateOptions<T>
    #columns: ColumnRect[] | null = null
    #timeline: TimelineRects | null = null
    #created = 0

    constructor(options: InteractionStateOptions<T>) {
        this.#options = options
        this.gesture = new GestureController<T>(
            () => this.context,
            () => ({
                defaultMinutes: options.slotMinutes() * 2,
                creatable: options.creatable(),
                proposeCreate: options.proposeCreate(),
                isGone: options.isGone,
                bookmark: options.bookmark
            })
        )
        this.context = createInteractionContext(this, options)
    }

    hitTest(clientX: number, clientY: number): HitTarget | null {
        const root = this.#options.root()
        if (!root) return null
        if (this.#options.rows?.()) return this.#hitTimeline(root, clientX, clientY)
        if (!this.gesture.active || !this.#columns) this.#columns = collectColumnRects(root)
        return resolveHit({
            clientX,
            clientY,
            columns: this.#columns,
            days: this.#options.days(),
            scale: this.#options.scale()
        })
    }

    #hitTimeline(root: HTMLElement, clientX: number, clientY: number): HitTarget | null {
        if (!this.gesture.active || !this.#timeline) this.#timeline = collectTimelineRects(root)
        const rects = this.#timeline
        const { days, scale } = this.#options
        return (
            rects && resolveTimelineHit({ clientX, clientY, rects, days: days(), scale: scale() })
        )
    }

    setPreview(next: InteractionPreview<T> | null): void {
        const mayResizeRow =
            this.#options.rows?.() !== undefined ||
            !next ||
            !this.preview ||
            [next, this.preview].some(isAcrossDays)
        this.preview = next
        if (!mayResizeRow) return
        this.invalidateColumns()
        void tick().then(() => this.invalidateColumns())
    }

    invalidateColumns(): void {
        this.#columns = null
        this.#timeline = null
    }

    nextEventId(): string {
        this.#created += 1
        return `event-${Date.now().toString(36)}-${this.#created}`
    }
}

function isAcrossDays({ event }: InteractionPreview): boolean {
    return isWholeDay(event)
}

function createInteractionContext<T>(
    state: InteractionState<T>,
    options: InteractionStateOptions<T>
): InteractionContext<T> {
    return {
        get view() {
            return options.view()
        },
        get viewLabel() {
            return options.viewLabel()
        },
        get range() {
            return options.range()
        },
        get days() {
            return options.days()
        },
        get columns() {
            return options.columns?.()
        },
        get rows() {
            return options.rows?.()
        },
        get columnsPerRow() {
            return options.columnsPerRow()
        },
        get scale() {
            return options.scale()
        },
        get scheduler() {
            return options.scheduler()
        },
        get selectedEventId() {
            return state.selectedEventId
        },
        get focus() {
            return state.focus
        },
        select: (eventId) => (state.selectedEventId = eventId),
        setFocus: (next) => (state.focus = next),
        step: (direction) => options.step(direction),
        navigate: (date, view) => options.navigate(date, view),
        selectSlot: (point) => options.selectSlot(point),
        selectRange: (selection) => options.selectRange(selection),
        newEventId: () => state.nextEventId(),
        hitTest: (clientX, clientY) => state.hitTest(clientX, clientY),
        snap: (value) => snapToSlot(value, options.slotMinutes()),
        getEvent: (eventId) => options.findEvent(eventId),
        get events() {
            return options.events()
        },
        commit: (request) => options.commit(request),
        checkPlacement: (request) => options.checkPlacement(request),
        undo: () => options.undo(),
        redo: () => options.redo(),
        setPreview: (next) => state.setPreview(next),
        announce: (message) => options.announce(message)
    }
}

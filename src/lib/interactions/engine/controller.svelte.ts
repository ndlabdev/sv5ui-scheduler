import type { SchedulerEvent } from '../../types/event.types.js'
import type { InteractionContext, InteractionPreview } from '../../types/interaction.types.js'
import type { Mutation, MutationKind } from '../../types/mutation.types.js'
import type { PlacementRefusal } from '../../types/placement.types.js'
import { announceMutation, announceRefused } from '../../core/a11y/announce.js'
import { announceContextOf } from './describe.js'
import { isEditable } from '../../core/store/normalize.js'
import {
    applyDraft,
    createDraft,
    isUnchanged,
    moveDraft,
    resizeDraft,
    selectionOf,
    type DraftRange,
    type GestureMode,
    type GesturePoint,
    type ResizeEdge
} from './gesture.js'

interface Gesture<T> {
    readonly mode: GestureMode
    readonly anchor: GesturePoint
    readonly event: SchedulerEvent<T>
    readonly edge: ResizeEdge | null
    readonly draft: DraftRange
    readonly moved: boolean
    readonly external: boolean
}

export interface GestureSession<T = unknown> extends Gesture<T> {
    readonly refusal: PlacementRefusal | null
}

export interface GestureOptions {
    readonly defaultMinutes?: number
    readonly creatable?: boolean
    readonly proposeCreate?: boolean
    readonly isGone?: (event: SchedulerEvent) => boolean
    readonly bookmark?: () => () => void
}

export interface CancelOptions {
    readonly stay?: boolean
}

interface Placing<T> extends Omit<Mutation<T>, 'id' | 'origin'> {
    readonly after: SchedulerEvent<T>
}

const MUTATION_KIND: Record<GestureMode, MutationKind> = {
    create: 'create',
    move: 'move',
    resize: 'resize'
}

export class GestureController<T = unknown> {
    #session = $state.raw<GestureSession<T> | null>(null)
    readonly #context: () => InteractionContext<T>
    readonly #options: () => GestureOptions
    #goBack: (() => void) | null = null

    constructor(context: () => InteractionContext<T>, options: () => GestureOptions = () => ({})) {
        this.#context = context
        this.#options = options
    }

    get session(): GestureSession<T> | null {
        return this.#session
    }

    get active(): boolean {
        return this.#session !== null
    }

    bookmark(): void {
        this.#goBack = this.#options().bookmark?.() ?? null
    }

    beginCreate(anchor: GesturePoint): void {
        if (this.#options().creatable === false) return
        const context = this.#context()
        const draft = createDraft(anchor, anchor, context.scale.slotMinutes)
        const event: SchedulerEvent<T> = {
            id: context.newEventId(),
            title: this.#options().proposeCreate ? '' : context.scheduler.labels.newEvent,
            start: draft.start,
            end: draft.end,
            allDay: draft.allDay
        }
        this.#show({
            mode: 'create',
            anchor,
            event,
            edge: null,
            draft,
            moved: false,
            external: false
        })
    }

    beginInsert(event: SchedulerEvent<T>, anchor: GesturePoint): void {
        const draft = moveDraft(event, anchor, anchor, this.#moveOptions())
        this.#show({ mode: 'move', anchor, event, edge: null, draft, moved: true, external: true })
    }

    beginMove(event: SchedulerEvent<T>, anchor: GesturePoint): boolean {
        if (!isEditable(event, this.#context().scheduler.editable)) return false
        const draft = moveDraft(event, anchor, anchor, this.#moveOptions())
        this.#show({
            mode: 'move',
            anchor,
            event,
            edge: null,
            draft,
            moved: false,
            external: false
        })
        return true
    }

    beginResize(event: SchedulerEvent<T>, edge: ResizeEdge, anchor: GesturePoint): boolean {
        if (!isEditable(event, this.#context().scheduler.editable)) return false
        const draft = resizeDraft(event, edge, anchor, this.#context().scale.slotMinutes)
        this.#show({ mode: 'resize', anchor, event, edge, draft, moved: false, external: false })
        return true
    }

    update(current: GesturePoint): void {
        const session = this.#session
        if (!session) return
        const draft = this.#draftFor(session, current)
        if (session.moved && sameDraft(session.draft, draft)) return
        this.#show({ ...session, draft, moved: true })
    }

    commit(): boolean {
        const session = this.#session
        if (!session) return false
        this.#finish()
        const mutation = session.moved ? this.#mutationOf(session) : null
        if (!mutation) return false
        if (session.mode === 'create' && this.#options().proposeCreate) {
            return this.#propose(mutation)
        }
        const context = this.#context()
        if (!context.commit(mutation)) return false
        const made: Mutation<T> = { id: '', origin: 'user', ...mutation }
        const message = announceMutation(made, announceContextOf(context))
        if (message) context.announce(message)
        return true
    }

    refusal(): PlacementRefusal | null {
        return this.#session ? this.#refusalOf(this.#session) : null
    }

    #refusalOf(session: Gesture<T>): PlacementRefusal | null {
        const mutation = this.#mutationOf(session)
        return mutation && this.#context().checkPlacement(mutation)
    }

    #mutationOf(session: Gesture<T>): Placing<T> | null {
        const event = this.#subject(session)
        if (!event) return null
        const inserts = isInsert(session)
        return {
            kind: inserts ? 'create' : MUTATION_KIND[session.mode],
            eventId: event.id,
            before: inserts ? null : event,
            after: applyDraft(event, session.draft)
        }
    }

    #subject(session: Gesture<T>): SchedulerEvent<T> | null {
        if (isInsert(session)) return session.event
        const event = this.#latest(session.event)
        return event && !isUnchanged(event, session.draft) ? event : null
    }

    #latest(event: SchedulerEvent<T>): SchedulerEvent<T> | null {
        const context = this.#context()
        const stored = context.getEvent(event.id)
        if (!stored) return this.#options().isGone?.(event) ? null : event
        return isEditable(stored, context.scheduler.editable) ? stored : null
    }

    #propose(mutation: Placing<T>): boolean {
        const { after } = mutation
        const context = this.#context()
        const refusal = context.checkPlacement(mutation)
        if (refusal) {
            context.announce(announceRefused(after, refusal, context.scheduler.labels))
            return false
        }
        const { start, end, allDay, resourceId } = after
        context.selectRange(selectionOf({ start, end, allDay: allDay === true, resourceId }))
        return true
    }

    createAt(point: GesturePoint): boolean {
        this.beginCreate(point)
        const session = this.#session
        if (!session) return false
        this.#session = { ...session, moved: true }
        this.commit()
        return true
    }

    cancel({ stay = false }: CancelOptions = {}): void {
        if (!this.#session) return
        const goBack = stay ? null : this.#goBack
        this.#finish()
        goBack?.()
        this.#context().announce(this.#context().scheduler.labels.announce.cancelled)
    }

    abandon(): void {
        if (this.#session) this.#finish()
    }

    #show(session: Gesture<T>): void {
        const refusal = this.#refusalOf(session)
        this.#session = { ...session, refusal }
        this.#context().setPreview(previewOf(session, refusal === null))
    }

    #finish(): void {
        this.#session = null
        this.#goBack = null
        this.#context().setPreview(null)
    }

    #draftFor(session: Gesture<T>, current: GesturePoint): DraftRange {
        const slotMinutes = this.#context().scale.slotMinutes
        if (session.mode === 'create') return createDraft(session.anchor, current, slotMinutes)
        if (session.mode === 'move')
            return moveDraft(session.event, session.anchor, current, this.#moveOptions())
        return resizeDraft(session.event, session.edge ?? 'end', current, slotMinutes)
    }

    #moveOptions() {
        return {
            slotMinutes: this.#context().scale.slotMinutes,
            defaultMinutes: this.#options().defaultMinutes
        }
    }
}

function isInsert({ mode, external }: Pick<GestureSession, 'mode' | 'external'>): boolean {
    return mode === 'create' || external
}

function sameDraft(a: DraftRange, b: DraftRange): boolean {
    return (
        a.allDay === b.allDay &&
        a.resourceId === b.resourceId &&
        a.start.compare(b.start) === 0 &&
        a.end.compare(b.end) === 0
    )
}

function previewOf<T>(session: Gesture<T>, valid: boolean): InteractionPreview<T> {
    const event = applyDraft(session.event, session.draft)
    return session.external
        ? { kind: 'create', event, valid, external: true }
        : { kind: session.mode, event, valid }
}

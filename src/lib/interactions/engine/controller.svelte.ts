import type { SchedulerEvent } from '../../types/event.types.js'
import type { InteractionContext, InteractionPreview } from '../../types/interaction.types.js'
import type { MutationKind } from '../../types/mutation.types.js'
import { announceMutation } from '../../core/a11y/announce.js'
import { isEditable } from '../../core/store/normalize.js'
import {
    applyDraft,
    createDraft,
    isUnchanged,
    moveDraft,
    resizeDraft,
    type DraftRange,
    type GestureMode,
    type GesturePoint,
    type ResizeEdge
} from './gesture.js'

export interface GestureSession<T = unknown> {
    readonly mode: GestureMode
    readonly anchor: GesturePoint
    readonly event: SchedulerEvent<T>
    readonly edge: ResizeEdge | null
    readonly draft: DraftRange
    readonly moved: boolean
    readonly external: boolean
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
        this.#start({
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
        this.#start({ mode: 'move', anchor, event, edge: null, draft, moved: true, external: true })
    }

    beginMove(event: SchedulerEvent<T>, anchor: GesturePoint): boolean {
        if (!isEditable(event, this.#context().scheduler.editable)) return false
        const draft = moveDraft(event, anchor, anchor, this.#moveOptions())
        this.#start({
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
        this.#start({ mode: 'resize', anchor, event, edge, draft, moved: false, external: false })
        return true
    }

    update(current: GesturePoint): void {
        const session = this.#session
        if (!session) return
        const draft = this.#draftFor(session, current)
        if (session.moved && sameDraft(session.draft, draft)) return
        this.#session = { ...session, draft, moved: true }
        this.#context().setPreview(previewOf(session, draft))
    }

    commit(): boolean {
        const session = this.#session
        if (!session) return false
        this.#finish()
        const inserts = isInsert(session)
        const event = session.moved ? this.#subject(session) : null
        if (!event) return false
        const after = applyDraft(event, session.draft)
        const context = this.#context()
        if (this.#propose(session, after)) return true
        const mutation = {
            kind: inserts ? 'create' : MUTATION_KIND[session.mode],
            eventId: event.id,
            before: inserts ? null : event,
            after
        } as const
        context.commit(mutation)
        const message = announceMutation(
            { id: '', ...mutation },
            {
                labels: context.scheduler.labels,
                locale: context.scheduler.locale,
                hour12: context.scheduler.hour12
            }
        )
        if (message) context.announce(message)
        return true
    }

    #subject(session: GestureSession<T>): SchedulerEvent<T> | null {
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

    #propose(session: GestureSession<T>, after: SchedulerEvent<T>): boolean {
        if (session.mode !== 'create' || !this.#options().proposeCreate) return false
        this.#context().selectRange({
            start: after.start,
            end: after.end,
            allDay: after.allDay === true
        })
        return true
    }

    createAt(point: GesturePoint): boolean {
        this.beginCreate(point)
        const session = this.#session
        if (!session) return false
        this.#session = { ...session, moved: true }
        return this.commit()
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

    #start(session: GestureSession<T>): void {
        this.#session = session
        this.#context().setPreview(previewOf(session, session.draft))
    }

    #finish(): void {
        this.#session = null
        this.#goBack = null
        this.#context().setPreview(null)
    }

    #draftFor(session: GestureSession<T>, current: GesturePoint): DraftRange {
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

function isInsert(session: GestureSession): boolean {
    return session.mode === 'create' || session.external
}

function sameDraft(a: DraftRange, b: DraftRange): boolean {
    return a.allDay === b.allDay && a.start.compare(b.start) === 0 && a.end.compare(b.end) === 0
}

function previewOf<T>(session: GestureSession<T>, draft: DraftRange): InteractionPreview<T> {
    const event = applyDraft(session.event, draft)
    return session.external
        ? { kind: 'create', event, external: true }
        : { kind: session.mode, event }
}

import type { EventStore } from '../../../core/store/event-store.svelte.js'
import type { SeenChange } from '../../../core/store/history.svelte.js'
import type { ChangeRequest, MutationRequest } from '../../../core/store/mutations.svelte.js'
import { isReplacement, type Replacement } from '../../../core/store/normalize.js'
import {
    deleteReplacement,
    planOccurrenceEdit,
    scopesFor,
    type OccurrenceEditInput
} from '../../../core/store/occurrence-edits.js'
import { takesSamePlace } from '../../../core/store/placement.js'
import type { SchedulerEvent } from '../../../types/event.types.js'
import type { InteractionPreview } from '../../../types/interaction.types.js'
import type { OccurrenceEdit, OccurrenceScope } from '../../../types/occurrence.types.js'
import type { WeekDay } from '../../../types/range.types.js'

export interface OccurrenceEditingOptions<T> {
    readonly mode: () => OccurrenceEdit<T>
    readonly store: EventStore<T>
    readonly weekStartsOn: () => WeekDay
    readonly newEventId: () => string
    readonly findEvent: (eventId: string) => SchedulerEvent<T> | undefined
    readonly isPlaceable: (request: MutationRequest<T>) => boolean
    readonly save: (request: MutationRequest<T>, seen: SeenChange<T>) => void
    readonly focusEvent: (eventId: string) => void
    readonly refuse: (event: SchedulerEvent<T>) => void
    readonly setPreview: (preview: InteractionPreview<T> | null) => void
    readonly announce: (message: string) => void
    readonly cancelledMessage: () => string
}

interface OccurrenceRequest<T> extends ChangeRequest<T> {
    before: SchedulerEvent<T>
}

export interface OccurrenceQuestion<T = unknown> {
    readonly request: OccurrenceRequest<T>
    readonly scopes: readonly OccurrenceScope[]
}

export class OccurrenceEditing<T> {
    question = $state.raw<OccurrenceQuestion<T> | null>(null)
    open = $state(false)
    readonly #options: OccurrenceEditingOptions<T>
    #held: string | null = null
    #returnFocus: (() => void) | null = null

    constructor(options: OccurrenceEditingOptions<T>) {
        this.#options = options
    }

    announce(message: string): void {
        if (this.open) this.#held = message
        else this.#options.announce(message)
    }

    commit(request: ChangeRequest<T>): boolean {
        const { before } = request
        const series = before && this.#seriesOf(before)
        if (!before || !series) return this.#save(request, request)
        const change = { ...request, before }
        if (isReplacement(before)) return this.#commitReplacement(change, before, series)
        return this.#commitOccurrence(change, series)
    }

    answer(scope: OccurrenceScope): void {
        const asked = this.question
        if (!asked || !this.open) return
        this.open = false
        this.#options.setPreview(null)
        const message = this.#held
        this.#held = null
        const latest = this.#options.findEvent(asked.request.before.id)
        const series = latest && this.#seriesOf(latest)
        const isSaved =
            latest !== undefined &&
            series !== undefined &&
            this.#apply(scope, { ...asked.request, before: latest }, series)
        if (isSaved && message) this.#options.announce(message)
        if (!latest || !series) this.#options.announce(this.#options.cancelledMessage())
    }

    cancel(): void {
        if (!this.open) return
        this.open = false
        this.#held = null
        this.#options.setPreview(null)
        this.#options.announce(this.#options.cancelledMessage())
    }

    closed(): void {
        const returnFocus = this.#returnFocus
        this.#returnFocus = null
        this.question = null
        returnFocus?.()
    }

    #commitReplacement(
        change: OccurrenceRequest<T>,
        before: Replacement<T>,
        series: SchedulerEvent<T>
    ): boolean {
        return this.#save(change.after ? change : deleteReplacement(before, series), change)
    }

    #commitOccurrence(change: OccurrenceRequest<T>, series: SchedulerEvent<T>): boolean {
        const { before: occurrence, after } = change
        const scopes = scopesFor(this.#inputFor(change, series))
        const mode = this.#options.mode()
        const choice =
            typeof mode === 'function' ? mode({ occurrence, after, series, scopes }) : mode
        if (choice === 'ask' && scopes.length > 1) return this.#ask({ request: change, scopes })
        const scope = choice === 'ask' ? scopes[0] : choice && nearestScope(choice, scopes)
        if (scope && scopes.includes(scope)) return this.#apply(scope, change, series)
        this.#options.refuse(occurrence)
        return false
    }

    #apply(
        scope: OccurrenceScope,
        change: OccurrenceRequest<T>,
        series: SchedulerEvent<T>
    ): boolean {
        const { before, after } = change
        const request = planOccurrenceEdit(scope, this.#inputFor(change, series))
        if (!request) return false
        const isChecked = scope === 'occurrence' || !after || takesSamePlace(before, after)
        return (isChecked || this.#options.isPlaceable(request)) && this.#save(request, change)
    }

    #save(request: MutationRequest<T>, seen: SeenChange<T>): boolean {
        this.#options.save(request, seen)
        return true
    }

    #ask(question: OccurrenceQuestion<T>): boolean {
        if (this.open) return false
        const { kind, before, after } = question.request
        const focused = document.activeElement
        this.#returnFocus = () => {
            const isShown = focused instanceof HTMLElement && focused.isConnected
            if (isShown && focused !== document.body) focused.focus()
            else this.#options.focusEvent(before.id)
        }
        this.question = question
        this.open = true
        if (after && (kind === 'move' || kind === 'resize')) {
            this.#options.setPreview({ kind, event: after, valid: true })
        }
        return true
    }

    #inputFor(change: OccurrenceRequest<T>, series: SchedulerEvent<T>): OccurrenceEditInput<T> {
        const { store, newEventId, weekStartsOn } = this.#options
        return {
            kind: change.kind,
            series,
            occurrence: change.before,
            after: change.after,
            replacements: store.replacements(series.id),
            newSeriesId: newEventId(),
            weekStartsOn: weekStartsOn()
        }
    }

    #seriesOf(event: SchedulerEvent<T>): SchedulerEvent<T> | undefined {
        const { store } = this.#options
        const isDerived = !store.has(event.id)
        if (event.seriesId === undefined || !(isDerived || isReplacement(event))) return undefined
        const series = store.get(event.seriesId)
        return series?.recurrence ? series : undefined
    }
}

function nearestScope(scope: OccurrenceScope, scopes: readonly OccurrenceScope[]): OccurrenceScope {
    return scope === 'following' && !scopes.includes(scope) ? 'series' : scope
}

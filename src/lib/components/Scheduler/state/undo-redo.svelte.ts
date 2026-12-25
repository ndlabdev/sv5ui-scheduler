import type { HistoryDirection } from '../../../core/store/history-parts.js'
import type { ChangeHistory, HistoryStep, SeenChange } from '../../../core/store/history.svelte.js'
import type { MutationRequest } from '../../../core/store/mutations.svelte.js'
import type { SchedulerEvent } from '../../../types/event.types.js'
import type { SchedulerLabels } from '../../../types/labels.types.js'
import type { PlacementRefusal } from '../../../types/placement.types.js'

export interface UndoRedoOptions<T> {
    readonly history: ChangeHistory<T>
    readonly isAllowed: () => boolean
    readonly isBusy: () => boolean
    readonly refusalOf: (request: MutationRequest<T>) => PlacementRefusal | null
    readonly reveal: (event: SchedulerEvent<T>, request: MutationRequest<T>) => void
    readonly refused: (event: SchedulerEvent<T>, refusal: PlacementRefusal) => void
    readonly announce: (message: string) => void
    readonly labels: () => SchedulerLabels
}

export class UndoRedo<T> {
    readonly #options: UndoRedoOptions<T>

    constructor(options: UndoRedoOptions<T>) {
        this.#options = options
    }

    get canUndo(): boolean {
        return this.#can('undo')
    }

    get canRedo(): boolean {
        return this.#can('redo')
    }

    undo(): boolean {
        return this.#step('undo')
    }

    redo(): boolean {
        return this.#step('redo')
    }

    #can(direction: HistoryDirection): boolean {
        return this.#options.isAllowed() && this.#options.history.has(direction)
    }

    #step(direction: HistoryDirection): boolean {
        const { history, isBusy } = this.#options
        if (!this.#can(direction) || isBusy()) return false
        const next = history.next(direction)
        if (next.status === 'empty') return false
        if (next.status === 'ready') return this.#take(next.step)
        history.drop(next.order)
        this.#announce('outdated', next.seen)
        return false
    }

    #take(step: HistoryStep<T>): boolean {
        const { history, refusalOf, refused, reveal } = this.#options
        const { order, direction, request, seen } = step
        const refusal = refusalOf(request)
        if (refusal && request.after) {
            history.drop(order)
            refused(request.after, refusal)
            return false
        }
        const [left, reached] =
            direction === 'undo' ? [seen.after, seen.before] : [seen.before, seen.after]
        const shown = reached ?? left
        if (shown) reveal(shown, request)
        history.take(step)
        this.#announce(direction === 'undo' ? 'undone' : 'redone', seen)
        return true
    }

    #announce(kind: 'undone' | 'redone' | 'outdated', { before, after }: SeenChange<T>): void {
        const event = after ?? before
        if (!event) return
        const labels = this.#options.labels()
        const title = event.title || labels.newEvent
        this.#options.announce(labels.announce[kind]({ ...event, title }))
    }
}

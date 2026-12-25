import type { SchedulerEvent } from '../../types/event.types.js'
import type { Mutation } from '../../types/mutation.types.js'
import {
    LEADS_FROM,
    LEADS_TO,
    partOf,
    planParts,
    renamePart,
    replaceData,
    type EventLookup,
    type HistoryDirection,
    type HistoryPart
} from './history-parts.js'
import { changesOf } from './lanes.js'
import type {
    MutationOutcome,
    MutationRequest,
    ReplacedData,
    StartedMutation
} from './mutations.svelte.js'

export interface SeenChange<T = unknown> {
    readonly before: SchedulerEvent<T> | null
    readonly after: SchedulerEvent<T> | null
}

type Position = 'done' | 'undone'

interface HistoryEntry<T> {
    readonly order: number
    readonly turn: number
    readonly mutationId: string
    readonly parts: readonly HistoryPart<T>[]
    readonly seen: SeenChange<T>
    readonly position: Position
    readonly saved: Position | null
}

export interface HistoryStep<T = unknown> {
    readonly order: number
    readonly direction: HistoryDirection
    readonly request: MutationRequest<T>
    readonly seen: SeenChange<T>
}

export type NextStep<T = unknown> =
    | { readonly status: 'ready'; readonly step: HistoryStep<T> }
    | { readonly status: 'empty' }
    | { readonly status: 'outdated'; readonly order: number; readonly seen: SeenChange<T> }

export interface ChangeHistoryOptions<T = unknown> extends EventLookup<T> {
    readonly limit: () => number
    readonly start: (request: MutationRequest<T>) => StartedMutation<T>
}

const ARRIVES_AT: Record<HistoryDirection, Position> = { undo: 'undone', redo: 'done' }

export class ChangeHistory<T = unknown> {
    #entries = $state.raw<readonly HistoryEntry<T>[]>([])
    #turn = $state(0)
    readonly #options: ChangeHistoryOptions<T>
    #recorded = 0

    constructor(options: ChangeHistoryOptions<T>) {
        this.#options = options
    }

    get enabled(): boolean {
        return this.#options.limit() > 0
    }

    has(direction: HistoryDirection): boolean {
        return this.#entryFor(direction) !== undefined
    }

    commit(request: MutationRequest<T>, seen: SeenChange<T>): void {
        const { mutation, outcome } = this.#options.start(request)
        if (!this.enabled) {
            this.clear()
            return
        }
        const parts = changesOf(mutation).map(partOf)
        if (parts.every(({ fields }) => fields.length === 0)) return
        this.#recorded += 1
        this.#turn += 1
        const entry: HistoryEntry<T> = {
            order: this.#recorded,
            turn: this.#turn,
            mutationId: mutation.id,
            parts,
            seen,
            position: 'done',
            saved: null
        }
        this.#entries = this.#withinLimit([...this.#entries.filter(isStillNeeded), entry])
        void outcome.then((result) => this.#settle(entry.order, 'done', result))
    }

    next(direction: HistoryDirection): NextStep<T> {
        const entry = this.#entryFor(direction)
        if (!entry) return { status: 'empty' }
        const { order, parts, seen } = entry
        const changes = planParts(parts, direction, this.#options)
        if (!changes) return { status: 'outdated', order, seen }
        const [change, ...related] = changes
        const request = { ...change, origin: direction, ...(related.length > 0 && { related }) }
        return { status: 'ready', step: { order, direction, request, seen } }
    }

    take({ order, direction, request }: HistoryStep<T>): void {
        const { mutation, outcome } = this.#options.start(request)
        const changes = changesOf(mutation)
        this.#update(order, (entry) => ({
            ...entry,
            turn: this.#turn,
            mutationId: mutation.id,
            position: ARRIVES_AT[direction],
            parts: entry.parts.map((part, index) => {
                const { before, after } = changes[index]
                return before && after ? part : { ...part, [LEADS_FROM[direction]]: before }
            })
        }))
        void outcome.then((result) => this.#settle(order, ARRIVES_AT[direction], result))
    }

    drop(order: number): void {
        this.#update(order, () => null)
    }

    clear(): void {
        if (this.#entries.length > 0) this.#entries = []
    }

    renamed(from: string, to: string): void {
        this.#entries = this.#entries.map((entry) => ({
            ...entry,
            parts: entry.parts.map((part) => renamePart(part, from, to))
        }))
    }

    dataReplaced(replaced: ReplacedData<T>): void {
        this.#entries = this.#entries.map((entry) => ({
            ...entry,
            parts: entry.parts.map((part) => replaceData(part, replaced))
        }))
    }

    overruled(mutation: Mutation<T>, server: SchedulerEvent<T>): void {
        const entry = this.#entries.find(({ mutationId }) => mutationId === mutation.id)
        if (!entry) return
        if (server.editable === false && mutation.after?.editable !== false) {
            this.drop(entry.order)
            return
        }
        const side = entry.position === 'done' ? LEADS_TO.redo : LEADS_TO.undo
        const [first, ...rest] = entry.parts
        const parts = [{ ...first, [side]: server }, ...rest]
        this.#update(entry.order, () => ({ ...entry, parts }))
    }

    #entryFor(direction: HistoryDirection): HistoryEntry<T> | undefined {
        if (!this.enabled) return undefined
        return direction === 'undo'
            ? this.#entries.findLast(({ position }) => position === 'done')
            : this.#entries.find(
                  ({ position, turn }) => position === 'undone' && turn === this.#turn
              )
    }

    #settle(order: number, arrived: Position, outcome: MutationOutcome): void {
        const isRefused = outcome === 'reverted' || outcome === 'skipped'
        this.#update(order, (entry) => {
            const saved = isRefused ? entry.saved : arrived
            if (saved === null) return null
            const position = isRefused ? saved : entry.position
            const isForgotten =
                position === 'undone' && saved === 'undone' && entry.turn !== this.#turn
            return isForgotten ? null : { ...entry, saved, position }
        })
    }

    #withinLimit(entries: readonly HistoryEntry<T>[]): readonly HistoryEntry<T>[] {
        const done = entries.filter(({ position }) => position === 'done')
        const oldest = done.at(-this.#options.limit())?.order ?? 0
        return entries.filter(({ position, order }) => position !== 'done' || order >= oldest)
    }

    #update(order: number, change: (entry: HistoryEntry<T>) => HistoryEntry<T> | null): void {
        this.#entries = this.#entries.flatMap((entry) =>
            entry.order === order ? (change(entry) ?? []) : [entry]
        )
    }
}

function isStillNeeded({ position, saved }: HistoryEntry<unknown>): boolean {
    return position === 'done' || saved !== 'undone'
}

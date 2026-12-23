import type { SchedulerEvent } from '../../types/event.types.js'
import type { Mutation, MutationHandlers } from '../../types/mutation.types.js'
import type { TimeZoneId } from '../../types/range.types.js'
import type { EventStore } from './event-store.svelte.js'
import { emptyIdSet, withId, withoutId } from '../utils/id-set.js'
import { createLaneRegistry, rebase, type Lane, type LaneRegistry } from './lanes.js'
import { isSameEvent, normalizeEvent } from './normalize.js'
import { createKeyedQueue, type KeyedQueue } from './queue.js'

export type MutationRequest<T = unknown> = Omit<Mutation<T>, 'id'>

export type MutationOutcome = 'committed' | 'reverted' | 'skipped' | 'kept-server' | 'kept-local'

export interface MutationPipelineOptions<T = unknown> {
    store: EventStore<T>
    timeZone: () => TimeZoneId
    handlers: () => MutationHandlers<T>
    willRevert?: (mutation: Mutation<T>) => void
    willKeepServer?: (mutation: Mutation<T>, server: SchedulerEvent<T>) => void
}

interface Save<T> {
    readonly mutation: Mutation<T>
    readonly lane: Lane<T>
    readonly handlers: MutationHandlers<T>
    readonly shownData: T | undefined
}

export class MutationPipeline<T = unknown> {
    #pending = $state.raw(emptyIdSet())
    readonly #store: EventStore<T>
    readonly #queue: KeyedQueue = createKeyedQueue()
    readonly #lanes: LaneRegistry<T> = createLaneRegistry<T>()
    readonly #options: MutationPipelineOptions<T>
    #sequence = 0

    constructor(options: MutationPipelineOptions<T>) {
        this.#store = options.store
        this.#options = options
    }

    get pending(): ReadonlySet<string> {
        return this.#pending
    }

    isPending(eventId: string): boolean {
        return this.#pending.has(eventId)
    }

    find(eventId: string): SchedulerEvent<T> | undefined {
        return (
            this.#store.get(eventId) ??
            this.#store.get(this.#lanes.currentId({ kind: 'update', eventId }))
        )
    }

    async commit(request: MutationRequest<T>): Promise<MutationOutcome> {
        const eventId = this.#targetOf(request)
        const mutation = rebase({ id: this.#nextId(), ...request }, { eventId, settled: null })
        this.#applyOptimistic(mutation)

        const handlers = this.#options.handlers()
        if (!handlers.onMutate) return 'committed'

        const lane = this.#lanes.laneFor(eventId)
        this.#pending = withId(this.#pending, eventId)
        try {
            const result = await this.#queue.enqueue(lane.key, () =>
                this.#persist({
                    mutation: rebase(mutation, lane),
                    lane,
                    handlers,
                    shownData: mutation.after?.data
                })
            )
            return result.status === 'skipped' ? 'skipped' : result.value
        } finally {
            if (this.#queue.pending(lane.key) === 0) {
                this.#pending = withoutId(this.#pending, lane.eventId)
                this.#lanes.release(lane)
            }
        }
    }

    #targetOf(request: MutationRequest<T>): string {
        const isLive = request.kind !== 'create' && this.#store.has(request.eventId)
        return isLive ? request.eventId : this.#lanes.currentId(request)
    }

    async #persist(save: Save<T>): Promise<MutationOutcome> {
        const { mutation, handlers } = save
        try {
            const result = await handlers.onMutate?.(mutation)
            if (!result || !mutation.after) return this.#confirm(save, mutation.after)
            const server = normalizeEvent(result, this.#options.timeZone())
            return this.#reconcile(save, mutation.after, server)
        } catch (error) {
            this.#revert(save)
            handlers.onError?.(mutation, error)
            return 'reverted'
        }
    }

    #reconcile(
        save: Save<T>,
        after: SchedulerEvent<T>,
        answer: SchedulerEvent<T>
    ): MutationOutcome {
        const { mutation, lane, handlers } = save
        const server = answer.data === undefined ? withData(answer, after.data) : answer
        this.#adoptId(lane, server.id)
        if (this.#isSuperseded(lane)) {
            lane.settled = server
            return 'committed'
        }
        const local = { ...after, id: server.id }
        if (isSameEvent(server, local)) return this.#confirm(save, withData(local, server.data))
        const resolution = handlers.onConflict?.(mutation, server) ?? 'keep-server'
        if (resolution === 'keep-local') return this.#confirm(save, local, 'kept-local')
        this.#options.willKeepServer?.(mutation, server)
        lane.settled = server
        this.#store.apply({ type: 'upsert', event: server })
        return 'kept-server'
    }

    #isSuperseded(lane: Lane<T>): boolean {
        return this.#queue.pending(lane.key) > 1
    }

    #adoptId(lane: Lane<T>, id: string): void {
        const previous = lane.eventId
        if (id === previous) return
        const current = this.#store.get(previous)
        this.#lanes.rename(lane, id)
        this.#pending = withId(withoutId(this.#pending, previous), id)
        if (!current) return
        this.#store.apply({ type: 'remove', eventId: previous })
        this.#store.apply({ type: 'upsert', event: { ...current, id } })
    }

    #confirm(
        { lane, shownData }: Save<T>,
        after: SchedulerEvent<T> | null,
        outcome: MutationOutcome = 'committed'
    ): MutationOutcome {
        lane.settled = after
        if (this.#isSuperseded(lane)) return outcome
        const current = this.#store.get(lane.eventId)
        if (!after) {
            if (current) this.#store.apply({ type: 'remove', eventId: lane.eventId })
            return outcome
        }
        const keepsData = after.data === shownData || after.data === current?.data
        if (current && keepsData && isSameEvent(current, after)) return outcome
        this.#store.apply({ type: 'upsert', event: after })
        return outcome
    }

    #applyOptimistic(mutation: Mutation<T>): void {
        if (mutation.after) this.#store.apply({ type: 'upsert', event: mutation.after })
        else this.#store.apply({ type: 'remove', eventId: mutation.eventId })
    }

    #revert({ mutation, lane }: Save<T>): void {
        this.#queue.cancelPending(lane.key)
        this.#options.willRevert?.(mutation)
        if (mutation.before) {
            const restored = lane.settled ?? { ...mutation.before, id: lane.eventId }
            this.#store.apply({ type: 'upsert', event: restored })
        } else this.#store.apply({ type: 'remove', eventId: lane.eventId })
    }

    #nextId(): string {
        this.#sequence += 1
        return `m${this.#sequence}`
    }
}

function withData<T>(event: SchedulerEvent<T>, data: T | undefined): SchedulerEvent<T> {
    return event.data === data ? event : { ...event, data }
}

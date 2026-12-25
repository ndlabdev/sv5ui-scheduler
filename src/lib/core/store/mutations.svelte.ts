import type { SchedulerEvent } from '../../types/event.types.js'
import type {
    Mutation,
    MutationHandlers,
    MutationOrigin,
    MutationResult
} from '../../types/mutation.types.js'
import type { TimeZoneId } from '../../types/range.types.js'
import type { EventStore } from './event-store.svelte.js'
import { emptyIdSet, withId, withoutId } from '../utils/id-set.js'
import {
    changesOf,
    createLaneRegistry,
    currentIdIn,
    isSuperseded,
    joinLane,
    laneIds,
    leaveLane,
    rebase,
    type EventChange,
    type Lane,
    type LaneRegistry
} from './lanes.js'
import { isReplacement, isSameEvent, normalizeEvent } from './normalize.js'
import { createKeyedQueue, type KeyedQueue } from './queue.js'

export type ChangeRequest<T = unknown> = Omit<Mutation<T>, 'id' | 'related' | 'origin'>

export interface MutationRequest<T = unknown> extends ChangeRequest<T> {
    related?: ChangeRequest<T>[]
    origin?: MutationOrigin
}

export type MutationOutcome = 'committed' | 'reverted' | 'skipped' | 'kept-server' | 'kept-local'

export interface StartedMutation<T = unknown> {
    readonly mutation: Mutation<T>
    readonly outcome: Promise<MutationOutcome>
}

export interface ReplacedData<T = unknown> {
    readonly eventId: string
    readonly from: T | undefined
    readonly to: T | undefined
}

export interface MutationPipelineOptions<T = unknown> {
    store: EventStore<T>
    timeZone: () => TimeZoneId
    handlers: () => MutationHandlers<T>
    willRevert?: (mutation: Mutation<T>) => void
    willKeepServer?: (mutation: Mutation<T>, server: SchedulerEvent<T>) => void
    onRenamed?: (from: string, to: string) => void
    onDataReplaced?: (replaced: ReplacedData<T>) => void
}

interface Save<T> {
    readonly mutation: Mutation<T>
    readonly sent: Mutation<T>
    readonly lane: Lane<T>
    readonly handlers: MutationHandlers<T>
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
        const current = this.#lanes.currentId({ kind: 'update', eventId })
        return (
            this.#store.get(eventId) ??
            this.#store.get(current) ??
            this.#store.occurrence(this.#withCurrentSeries(eventId))
        )
    }

    commit(request: MutationRequest<T>): Promise<MutationOutcome> {
        return this.start(request).outcome
    }

    start(request: MutationRequest<T>): StartedMutation<T> {
        const mutation = this.#mutationFrom(request)
        return { mutation, outcome: this.#run(mutation) }
    }

    async #run(mutation: Mutation<T>): Promise<MutationOutcome> {
        const changes = changesOf(mutation)
        const eventIds = changes.map((change) => change.eventId)
        for (const change of changes) this.#applyOptimistic(change)

        const handlers = this.#options.handlers()
        if (!handlers.onMutate) return 'committed'

        const lane = this.#lanes.open(laneIds(changes))
        joinLane(lane, changes)
        this.#pending = eventIds.reduce(withId, this.#pending)
        try {
            const result = await this.#queue.enqueue(lane.key, () =>
                this.#persist({ mutation: rebase(mutation, lane), sent: mutation, lane, handlers })
            )
            return result.status === 'skipped' ? 'skipped' : result.value
        } finally {
            this.#pending = leaveLane(lane, eventIds).reduce(withoutId, this.#pending)
            if (this.#queue.pending(lane.key) === 0) this.#lanes.release(lane)
        }
    }

    #mutationFrom({ related, origin = 'user', ...request }: MutationRequest<T>): Mutation<T> {
        const mutation = this.#identify(request, origin)
        if (!related?.length) return mutation
        return { ...mutation, related: related.map((change) => this.#identify(change, origin)) }
    }

    #identify(request: ChangeRequest<T>, origin: MutationOrigin): Mutation<T> {
        const eventId = this.#targetOf(request)
        const onto = (event: SchedulerEvent<T>): SchedulerEvent<T> =>
            this.#withStoredSeries(event.id === eventId ? event : { ...event, id: eventId })
        const { before, after } = request
        return {
            ...request,
            id: this.#nextId(),
            origin,
            eventId,
            before: before && onto(before),
            after: after && onto(after)
        }
    }

    #withStoredSeries(event: SchedulerEvent<T>): SchedulerEvent<T> {
        if (!isReplacement(event) || this.#store.has(event.seriesId)) return event
        const seriesId = this.#lanes.currentId({ kind: 'update', eventId: event.seriesId })
        return seriesId === event.seriesId ? event : { ...event, seriesId }
    }

    #withCurrentSeries(eventId: string): string {
        const end = eventId.lastIndexOf('@')
        if (end === -1) return eventId
        const series = eventId.slice(0, end)
        const current = this.#lanes.currentId({ kind: 'update', eventId: series })
        return `${current}${eventId.slice(end)}`
    }

    #targetOf(request: Pick<ChangeRequest<T>, 'kind' | 'eventId'>): string {
        const isLive = request.kind !== 'create' && this.#store.has(request.eventId)
        return isLive ? request.eventId : this.#lanes.currentId(request)
    }

    async #persist(save: Save<T>): Promise<MutationOutcome> {
        const { mutation, handlers } = save
        try {
            const result = await handlers.onMutate?.(mutation)
            const outcome = this.#settle(save, result)
            this.#confirmRelated(save)
            this.#reportEarlierData(save)
            return outcome
        } catch (error) {
            this.#revert(save)
            handlers.onError?.(mutation, error)
            return 'reverted'
        }
    }

    #settle(save: Save<T>, result: MutationResult<T>): MutationOutcome {
        const { mutation } = save
        if (!result || !mutation.after) return this.#confirm(save, mutation.after)
        const answer = normalizeEvent(result, this.#options.timeZone())
        return this.#reconcile(save, mutation.after, answer)
    }

    #reconcile(
        save: Save<T>,
        after: SchedulerEvent<T>,
        answer: SchedulerEvent<T>
    ): MutationOutcome {
        const { mutation, lane, handlers } = save
        const server = withUnansweredFields(answer, after)
        this.#adoptId(lane, currentIdIn(lane, mutation.eventId), server.id)
        if (isSuperseded(lane, server.id)) {
            lane.settled.set(server.id, server)
            return 'committed'
        }
        const local = { ...after, id: server.id }
        if (isSameEvent(server, local)) return this.#confirm(save, withData(local, server.data))
        const resolution = handlers.onConflict?.(mutation, server) ?? 'keep-server'
        if (resolution === 'keep-local') return this.#confirm(save, local, 'kept-local')
        this.#options.willKeepServer?.(mutation, server)
        lane.settled.set(server.id, server)
        this.#store.apply({ type: 'upsert', event: server })
        return 'kept-server'
    }

    #adoptId(lane: Lane<T>, previous: string, id: string): void {
        if (id === previous) return
        const current = this.#store.get(previous)
        const replacements = this.#store.replacements(previous)
        this.#lanes.rename(lane, previous, id)
        this.#pending = withId(withoutId(this.#pending, previous), id)
        if (current) {
            this.#store.apply({ type: 'remove', eventId: previous })
            this.#store.apply({ type: 'upsert', event: { ...current, id } })
        }
        for (const event of replacements) {
            this.#store.apply({ type: 'upsert', event: { ...event, seriesId: id } })
        }
        this.#options.onRenamed?.(previous, id)
    }

    #confirm(
        { mutation, sent, lane }: Save<T>,
        after: SchedulerEvent<T> | null,
        outcome: MutationOutcome = 'committed'
    ): MutationOutcome {
        const eventId = currentIdIn(lane, mutation.eventId)
        this.#confirmEvent(lane, eventId, { after, shownData: sent.after?.data })
        return outcome
    }

    #confirmRelated({ sent, lane }: Save<T>): void {
        for (const change of rebase(sent, lane).related ?? []) {
            const shown = sent.related?.find(({ id }) => id === change.id)
            this.#confirmEvent(lane, change.eventId, {
                after: change.after,
                shownData: shown?.after?.data
            })
        }
    }

    #reportEarlierData({ mutation, sent, lane }: Save<T>): void {
        const rebased = changesOf(mutation)
        for (const [index, { eventId, before, after }] of changesOf(sent).entries()) {
            const from = before?.data
            if (before === null || from === after?.data) continue
            this.#reportData({
                eventId: currentIdIn(lane, eventId),
                from,
                to: rebased[index].before?.data
            })
        }
    }

    #reportData(replaced: ReplacedData<T>): void {
        if (replaced.from !== replaced.to) this.#options.onDataReplaced?.(replaced)
    }

    #confirmEvent(
        lane: Lane<T>,
        eventId: string,
        { after, shownData }: { after: SchedulerEvent<T> | null; shownData: T | undefined }
    ): void {
        lane.settled.set(eventId, after)
        if (isSuperseded(lane, eventId)) return
        const current = this.#store.get(eventId)
        if (!after) {
            if (current) this.#store.apply({ type: 'remove', eventId })
            return
        }
        this.#reportData({ eventId, from: shownData, to: after.data })
        const keepsData = after.data === shownData || after.data === current?.data
        if (current && keepsData && isSameEvent(current, after)) return
        this.#store.apply({ type: 'upsert', event: after })
    }

    #applyOptimistic(mutation: EventChange<T>): void {
        if (mutation.after) this.#store.apply({ type: 'upsert', event: mutation.after })
        else this.#store.apply({ type: 'remove', eventId: mutation.eventId })
    }

    #revert({ mutation, lane }: Save<T>): void {
        this.#queue.cancelPending(lane.key)
        this.#options.willRevert?.(mutation)
        for (const eventId of lane.waiting.keys()) {
            const settled = lane.settled.get(eventId)
            if (settled) this.#store.apply({ type: 'upsert', event: settled })
            else this.#store.apply({ type: 'remove', eventId })
        }
    }

    #nextId(): string {
        this.#sequence += 1
        return `m${this.#sequence}`
    }
}

function withData<T>(event: SchedulerEvent<T>, data: T | undefined): SchedulerEvent<T> {
    return event.data === data ? event : { ...event, data }
}

function withUnansweredFields<T>(
    answer: SchedulerEvent<T>,
    sent: SchedulerEvent<T>
): SchedulerEvent<T> {
    const event = answer.data === undefined ? withData(answer, sent.data) : answer
    if (!isReplacement(sent)) return event
    return {
        ...event,
        seriesId: event.seriesId ?? sent.seriesId,
        originalStart: event.originalStart ?? sent.originalStart
    }
}

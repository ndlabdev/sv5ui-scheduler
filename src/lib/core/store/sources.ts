import type { EventInput, SchedulerEvent } from '../../types/event.types.js'
import type { EventPatch } from '../../types/mutation.types.js'
import type { DateRange, TimeZoneId } from '../../types/range.types.js'
import type { EventSource, EventSourceFn } from '../../types/source.types.js'
import { overlaps } from '../time/range.js'
import { cover, EMPTY_COVERAGE, uncovered, type Coverage } from '../time/coverage.js'
import { isReplacement, normalizeEvents, warnDuplicateId } from './normalize.js'

export type LoadResult<T = unknown> =
    { status: 'loaded'; events: SchedulerEvent<T>[] } | { status: 'superseded' }

export interface SourceLoader<T = unknown> {
    load(range: DateRange): Promise<LoadResult<T>>
    apply(patch: EventPatch<T>): void
    find(eventId: string): SchedulerEvent<T> | undefined
    invalidate(): void
}

const SUPERSEDED: LoadResult<never> = { status: 'superseded' }

export function createSourceLoader<T>(
    source: EventSource<T>,
    timeZone: () => TimeZoneId
): SourceLoader<T> {
    return Array.isArray(source)
        ? createArrayLoader(source, timeZone)
        : createFunctionLoader(source, timeZone)
}

function createArrayLoader<T>(
    inputs: readonly EventInput<T>[],
    timeZone: () => TimeZoneId
): SourceLoader<T> {
    const cache = createEventCache<T>(timeZone)
    let read = false

    function filled(): EventCache<T> {
        if (!read) {
            read = true
            cache.remember(inputs)
        }
        return cache
    }

    return {
        async load() {
            return { status: 'loaded', events: filled().events() }
        },
        apply(patch) {
            filled().apply(patch)
        },
        find(eventId) {
            return filled().find(eventId)
        },
        invalidate() {
            read = false
            cache.clear()
        }
    }
}

interface EventCache<T> {
    events(): SchedulerEvent<T>[]
    remember(batch: readonly EventInput<T>[]): void
    apply(patch: EventPatch<T>): void
    find(eventId: string): SchedulerEvent<T> | undefined
    clear(): void
}

function createEventCache<T>(timeZone: () => TimeZoneId): EventCache<T> {
    const inputs = new Map<string, EventInput<T>>()
    let zone: TimeZoneId | null = null
    let events: SchedulerEvent<T>[] | null = null
    return {
        events() {
            const current = timeZone()
            if (!events || zone !== current) {
                zone = current
                events = normalizeEvents([...inputs.values()], current)
            }
            return events
        },
        remember(batch) {
            const seen = new Set<string>()
            for (const input of batch) {
                if (seen.has(input.id)) warnDuplicateId(input.id)
                seen.add(input.id)
                inputs.set(input.id, input)
            }
            events = null
        },
        apply(patch) {
            if (patch.type === 'upsert') inputs.set(patch.event.id, patch.event)
            if (patch.type === 'remove') inputs.delete(patch.eventId)
            if (patch.type !== 'reset') events = null
        },
        find(eventId) {
            const input = inputs.get(eventId)
            return input && normalizeEvents([input], timeZone())[0]
        },
        clear() {
            inputs.clear()
            events = null
        }
    }
}

function createFunctionLoader<T>(
    fetch: EventSourceFn<T>,
    timeZone: () => TimeZoneId
): SourceLoader<T> {
    const cache = createEventCache<T>(timeZone)
    let coverage: Coverage = EMPTY_COVERAGE
    let inflight: {
        key: string
        controller: AbortController
        promise: Promise<LoadResult<T>>
    } | null = null

    function cached(range: DateRange): SchedulerEvent<T>[] {
        return cache.events().filter((event) => isKeptEverywhere(event) || overlaps(event, range))
    }

    function abandon(): void {
        inflight?.controller.abort()
        inflight = null
    }

    return {
        load(range) {
            const gaps = uncovered(coverage, range)
            if (gaps.length === 0) {
                abandon()
                return Promise.resolve({ status: 'loaded', events: cached(range) })
            }
            const key = rangeKey(range)
            if (inflight?.key === key) return inflight.promise

            abandon()
            const controller = new AbortController()
            const requests = gaps.map(
                (gap) =>
                    new Promise<EventInput<T>[]>((resolve) =>
                        resolve(
                            fetch({ range: gap, timeZone: timeZone(), signal: controller.signal })
                        )
                    )
            )
            const promise = Promise.all(requests).then(
                (batches) => {
                    if (controller.signal.aborted) return SUPERSEDED
                    for (const [i, batch] of batches.entries()) {
                        cache.remember(batch)
                        coverage = cover(coverage, gaps[i])
                    }
                    if (inflight?.controller === controller) inflight = null
                    return { status: 'loaded' as const, events: cached(range) }
                },
                (error) => {
                    if (inflight?.controller === controller) inflight = null
                    if (controller.signal.aborted) return SUPERSEDED
                    throw error
                }
            )
            inflight = { key, controller, promise }
            return promise
        },
        apply: cache.apply,
        find: cache.find,
        invalidate() {
            cache.clear()
            coverage = EMPTY_COVERAGE
            abandon()
        }
    }
}

function isKeptEverywhere(event: SchedulerEvent): boolean {
    return event.recurrence !== undefined || isReplacement(event)
}

function rangeKey(range: DateRange): string {
    return `${range.start.toDate().getTime()}:${range.end.toDate().getTime()}`
}

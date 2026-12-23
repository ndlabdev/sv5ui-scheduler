import type { SchedulerEvent } from '../../types/event.types.js'
import type { Mutation } from '../../types/mutation.types.js'

export interface Lane<T = unknown> {
    readonly key: string
    readonly eventId: string
    settled: SchedulerEvent<T> | null
}

export interface LaneRegistry<T = unknown> {
    laneFor(eventId: string): Lane<T>
    currentId(mutation: Pick<Mutation<T>, 'kind' | 'eventId'>): string
    rename(lane: Lane<T>, eventId: string): void
    release(lane: Lane<T>): void
}

export function createLaneRegistry<T>(): LaneRegistry<T> {
    const lanes = new Map<string, { key: string; eventId: string; settled: Lane<T>['settled'] }>()
    const replaced = new Map<string, string>()
    let opened = 0

    return {
        laneFor(eventId) {
            const open = lanes.get(eventId)
            if (open) return open
            opened += 1
            const lane = { key: `lane-${opened}`, eventId, settled: null }
            lanes.set(eventId, lane)
            return lane
        },
        currentId({ kind, eventId }) {
            if (kind === 'create') {
                replaced.delete(eventId)
                return eventId
            }
            let current = eventId
            for (let next = replaced.get(current); next; next = replaced.get(current))
                current = next
            return current
        },
        rename(lane, eventId) {
            const open = lanes.get(lane.eventId)
            if (open !== lane) return
            lanes.delete(open.eventId)
            replaced.delete(eventId)
            replaced.set(open.eventId, eventId)
            open.eventId = eventId
            lanes.set(eventId, open)
        },
        release(lane) {
            if (lanes.get(lane.eventId) === lane) lanes.delete(lane.eventId)
        }
    }
}

export function rebase<T>(
    mutation: Mutation<T>,
    { eventId, settled }: Pick<Lane<T>, 'eventId' | 'settled'>
): Mutation<T> {
    const { before, after } = mutation
    const outdated = before !== null && settled !== null && before.data !== settled.data
    if (mutation.eventId === eventId && !outdated) return mutation
    const onto = (event: SchedulerEvent<T>): SchedulerEvent<T> =>
        outdated && event.data === before.data
            ? { ...event, id: eventId, data: settled.data }
            : { ...event, id: eventId }
    return { ...mutation, eventId, before: before && onto(before), after: after && onto(after) }
}

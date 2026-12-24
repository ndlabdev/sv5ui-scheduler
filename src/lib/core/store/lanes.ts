import type { SchedulerEvent } from '../../types/event.types.js'
import type { Mutation } from '../../types/mutation.types.js'
import { isReplacement } from './normalize.js'

export type EventChange<T = unknown> = Pick<Mutation<T>, 'kind' | 'eventId' | 'before' | 'after'>

export interface Lane<T = unknown> {
    readonly key: string
    readonly settled: Map<string, SchedulerEvent<T> | null>
    readonly waiting: Map<string, number>
    readonly renamed: Map<string, string>
}

export interface LaneRegistry<T = unknown> {
    open(eventIds: readonly string[]): Lane<T>
    currentId(mutation: Pick<Mutation<T>, 'kind' | 'eventId'>): string
    rename(lane: Lane<T>, from: string, to: string): void
    release(lane: Lane<T>): void
}

export function createLaneRegistry<T>(): LaneRegistry<T> {
    const lanes = new Map<string, Lane<T>>()
    const replaced = new Map<string, string>()
    let opened = 0

    function newLane(): Lane<T> {
        opened += 1
        return {
            key: `lane-${opened}`,
            settled: new Map(),
            waiting: new Map(),
            renamed: new Map()
        }
    }

    return {
        open(eventIds) {
            const known = eventIds.find((eventId) => lanes.has(eventId))
            const lane = (known !== undefined && lanes.get(known)) || newLane()
            for (const eventId of eventIds) {
                if (!lanes.has(eventId)) lanes.set(eventId, lane)
            }
            return lane
        },
        currentId({ kind, eventId }) {
            if (kind === 'create') {
                replaced.delete(eventId)
                return eventId
            }
            return latestId(replaced, eventId)
        },
        rename(lane, from, to) {
            replaced.delete(to)
            replaced.set(from, to)
            lane.renamed.delete(to)
            lane.renamed.set(from, to)
            moveKey(lane.waiting, from, to)
            moveKey(lane.settled, from, to)
            for (const [eventId, event] of lane.settled) {
                if (event) lane.settled.set(eventId, withCurrentIds(event, lane))
            }
            if (lanes.get(from) !== lane) return
            lanes.delete(from)
            lanes.set(to, lane)
        },
        release(lane) {
            for (const [eventId, open] of lanes) {
                if (open === lane) lanes.delete(eventId)
            }
        }
    }
}

export function changesOf<T>(mutation: Mutation<T>): Mutation<T>[] {
    return [mutation, ...(mutation.related ?? [])]
}

export function laneIds<T>(changes: readonly EventChange<T>[]): string[] {
    return [...new Set([...changes.map(rootOf), ...changes.map(({ eventId }) => eventId)])]
}

function rootOf<T>({ eventId, before, after }: EventChange<T>): string {
    const event = after ?? before
    return event && isReplacement(event) ? event.seriesId : eventId
}

export function joinLane<T>(lane: Lane<T>, changes: readonly EventChange<T>[]): void {
    for (const { eventId, before } of changes) {
        const waiting = lane.waiting.get(eventId) ?? 0
        if (waiting === 0) lane.settled.set(eventId, before)
        lane.waiting.set(eventId, waiting + 1)
    }
}

export function leaveLane<T>(lane: Lane<T>, eventIds: readonly string[]): string[] {
    return eventIds
        .map((eventId) => currentIdIn(lane, eventId))
        .filter((eventId) => {
            const left = (lane.waiting.get(eventId) ?? 1) - 1
            if (left > 0) lane.waiting.set(eventId, left)
            else lane.waiting.delete(eventId)
            return left <= 0
        })
}

export function currentIdIn(lane: Pick<Lane, 'renamed'>, eventId: string): string {
    return latestId(lane.renamed, eventId)
}

export function isSuperseded(lane: Lane, eventId: string): boolean {
    return (lane.waiting.get(eventId) ?? 0) > 1
}

export function rebase<T>(
    mutation: Mutation<T>,
    lane: Pick<Lane<T>, 'settled' | 'renamed'>
): Mutation<T> {
    const rebased = rebaseChange(mutation, lane)
    const { related } = mutation
    if (!related) return rebased
    const changes = related.map((change) => rebaseChange(change, lane))
    const isKept = changes.every((change, index) => change === related[index])
    return isKept ? rebased : { ...rebased, related: changes }
}

function rebaseChange<T>(
    change: Mutation<T>,
    lane: Pick<Lane<T>, 'settled' | 'renamed'>
): Mutation<T> {
    const { before, after } = change
    const eventId = currentIdIn(lane, change.eventId)
    const settled = lane.settled.get(eventId)
    const outdated = before && settled && before.data !== settled.data ? before : null
    const onto = (event: SchedulerEvent<T>): SchedulerEvent<T> => {
        const current = withCurrentIds(event, lane)
        return outdated && settled && event.data === outdated.data
            ? { ...current, data: settled.data }
            : current
    }
    const next = { before: before && onto(before), after: after && onto(after) }
    if (eventId === change.eventId && next.before === before && next.after === after) return change
    return { ...change, eventId, ...next }
}

function withCurrentIds<T>(
    event: SchedulerEvent<T>,
    lane: Pick<Lane, 'renamed'>
): SchedulerEvent<T> {
    const id = currentIdIn(lane, event.id)
    if (!isReplacement(event)) return id === event.id ? event : { ...event, id }
    const seriesId = currentIdIn(lane, event.seriesId)
    return id === event.id && seriesId === event.seriesId ? event : { ...event, id, seriesId }
}

function latestId(renamed: ReadonlyMap<string, string>, eventId: string): string {
    let current = eventId
    for (let next = renamed.get(current); next; next = renamed.get(current)) current = next
    return current
}

function moveKey<V>(map: Map<string, V>, from: string, to: string): void {
    const value = map.get(from)
    if (value === undefined) return
    map.delete(from)
    map.set(to, value)
}

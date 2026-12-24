import type { ZonedDateTime } from '@internationalized/date'
import type { SchedulerEvent } from './event.types.js'
import type { MutationKind } from './mutation.types.js'

/**
 * A place an event is about to take, as handed to `canPlace`.
 */
export interface Placement<T = unknown> {
    /**
     * How the event gets there. `'update'` is a change made through
     * `eventPanel` or a plugin.
     */
    kind: Exclude<MutationKind, 'delete'>

    /**
     * The event as it would be saved, with its new times.
     */
    event: SchedulerEvent<T>

    /**
     * The event as it is now. `null` when `kind` is `'create'`.
     */
    before: SchedulerEvent<T> | null

    start: ZonedDateTime

    /**
     * Exclusive end.
     */
    end: ZonedDateTime

    allDay: boolean

    /**
     * Loaded events that share time with the placement, hidden ones included.
     * Background events and events of another `resourceId` are left out, and
     * all-day events are only compared with all-day events.
     */
    overlapping: SchedulerEvent<T>[]
}

/**
 * Why a placement was refused: it shares time with another event, it leaves
 * the business hours, or `canPlace` returned `false`.
 */
export type PlacementRefusal = 'overlap' | 'closed' | 'rule'

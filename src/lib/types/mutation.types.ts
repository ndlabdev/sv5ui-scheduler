import type { EventInput, SchedulerEvent } from './event.types.js'

/**
 * What a mutation did. `move` and `resize` are `update`s made by dragging or
 * from the keyboard, kept distinct so handlers can react to them differently.
 * `resize` changes `start` or `end`. `move` changes `start`, `end` and
 * `allDay`, and in a view split by resource also `resourceId`.
 */
export type MutationKind = 'create' | 'update' | 'delete' | 'move' | 'resize'

/**
 * Where a mutation comes from: a change by the user, or taking one back or
 * making it again through `undo` and `redo`.
 */
export type MutationOrigin = 'user' | 'undo' | 'redo'

/**
 * One change to one event, as reported to `MutationHandlers`.
 */
export interface Mutation<T = unknown> {
    /**
     * Unique per mutation, assigned by the scheduler.
     */
    id: string

    kind: MutationKind

    /**
     * Tells an undo or a redo from a change the user made. Both are saved like
     * any other change; use it to leave out side effects such as an email.
     */
    origin: MutationOrigin

    eventId: string

    /**
     * State before the change. `null` when `kind` is `'create'`.
     */
    before: SchedulerEvent<T> | null

    /**
     * State after the change. `null` when `kind` is `'delete'`.
     */
    after: SchedulerEvent<T> | null

    /**
     * Changes to other events that belong to this one and have to be saved
     * with it, all or none. Set when a change to an occurrence also changes
     * its series or the events that replace occurrences. They are applied and
     * rolled back together, and `onMutate` is called once for all of them.
     */
    related?: Mutation<T>[]
}

/**
 * Which side wins when the server returns something other than what was sent.
 */
export type ConflictResolution = 'keep-server' | 'keep-local'

/**
 * What `onMutate` may return. `void` confirms the optimistic state; an event
 * is the server's version and is compared against `after` to detect a
 * conflict. When it carries a different `id`, as servers assigning ids on
 * create do, the event adopts that id, and changes made meanwhile are saved
 * under it. A difference in `data` alone is not a conflict: the returned `data`
 * is kept, and an answer without `data`, `seriesId` or `originalStart` leaves
 * the local ones. The answer is about `mutation.after`; events in `related` are
 * confirmed as sent, and follow the series when it gets another `id`. When the event
 * was changed again before the answer arrived, the later change stays and its
 * own answer decides. Either way the confirmed state is
 * written back to the store, so a refetch that landed while the save was in
 * flight cannot undo it.
 */
export type MutationResult<T = unknown> = void | EventInput<T>

/**
 * Callbacks around the mutation pipeline. All are optional; without
 * `onMutate` every change commits locally and immediately.
 */
export interface MutationHandlers<T = unknown> {
    /**
     * Persist one mutation. The change is already applied optimistically when
     * this runs. Throwing or rejecting rolls the event back to `before` with
     * an animation. Returning an event triggers conflict detection.
     */
    onMutate?: (mutation: Mutation<T>) => MutationResult<T> | Promise<MutationResult<T>>

    /**
     * Decide what to keep when `onMutate` returned an event that differs from
     * `mutation.after`.
     * @default 'keep-server'
     */
    onConflict?: (mutation: Mutation<T>, server: SchedulerEvent<T>) => ConflictResolution

    /**
     * Called after a rollback, with whatever `onMutate` threw or rejected with.
     */
    onError?: (mutation: Mutation<T>, error: unknown) => void
}

/**
 * A change applied to the event store. `upsert` and `remove` are what
 * mutations produce; `reset` replaces the whole set when the source changes.
 */
export type EventPatch<T = unknown> =
    | { type: 'upsert'; event: SchedulerEvent<T> }
    | { type: 'remove'; eventId: string }
    | { type: 'reset'; events: SchedulerEvent<T>[] }

/**
 * Wraps the store's `apply`. Receives the next link in the chain and returns
 * the function the store will call. Runs in registration order.
 */
export type StoreMiddleware<T = unknown> = (
    next: (patch: EventPatch<T>) => void
) => (patch: EventPatch<T>) => void

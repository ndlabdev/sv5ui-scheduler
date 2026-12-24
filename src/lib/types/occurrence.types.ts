import type { SchedulerEvent } from './event.types.js'

/**
 * What a change to one occurrence of a series applies to: that occurrence,
 * that one and every later one, or the whole series.
 */
export type OccurrenceScope = 'occurrence' | 'following' | 'series'

/**
 * A change a user made to an occurrence, before it is known what it applies to.
 */
export interface OccurrenceChange<T = unknown> {
    /**
     * The occurrence as it was shown.
     */
    occurrence: SchedulerEvent<T>

    /**
     * The occurrence as the user left it. `null` when it is deleted.
     */
    after: SchedulerEvent<T> | null

    /**
     * The event that holds the rule.
     */
    series: SchedulerEvent<T>

    /**
     * The choices that make sense for this change. `'following'` is left out on
     * the first occurrence, where it equals `'series'`. Moving to another day
     * leaves only `'occurrence'` when the rule names its days in a way that
     * cannot follow, such as the second Tuesday.
     */
    scopes: readonly OccurrenceScope[]
}

/**
 * How changes to an occurrence are applied. A function decides per change and
 * returns a scope, `'ask'` for the built-in question, or `false` to refuse.
 */
export type OccurrenceEdit<T = unknown> =
    | 'ask'
    | OccurrenceScope
    | ((change: OccurrenceChange<T>) => OccurrenceScope | 'ask' | false)
    | false

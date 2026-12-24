import type { ZonedDateTime } from '@internationalized/date'
import type { DateInput, WeekDay } from './range.types.js'

/**
 * Repetition unit of a recurrence rule, as in RFC 5545 `FREQ`.
 */
export type RecurrenceFrequency = 'daily' | 'weekly' | 'monthly' | 'yearly'

/**
 * A weekday qualified by its position inside the month or year, as in RFC 5545
 * `BYDAY` with an ordinal such as `-1MO` for the last Monday.
 *
 * It counts within the month for `monthly` rules and for `yearly` rules with
 * `byMonth`, and within the year for other `yearly` rules. `daily` and
 * `weekly` rules and rules with `byWeekNo` ignore it, with a warning in
 * development.
 */
export interface OrdinalWeekDay {
    day: WeekDay

    /**
     * `1` is the first occurrence in the month or year, `-1` the last. A
     * month without a fifth one is skipped.
     */
    ordinal: number
}

/**
 * Recurrence rule modelled on RFC 5545 `RRULE`, for `daily` and longer
 * frequencies. The `by*` fields narrow each other: a date has to match all of
 * them. A field its frequency does not allow is ignored with a warning in
 * development; nothing throws.
 *
 * An event whose own start does not match its rule is not shown on that date.
 */
export interface RecurrenceRule {
    freq: RecurrenceFrequency

    /**
     * Number of `freq` units between occurrences.
     * @default 1
     */
    interval?: number

    /**
     * Weekdays the rule applies to, as in RFC 5545 `BYDAY`. A `daily` rule is
     * limited to them; `weekly`, `monthly` and `yearly` rules repeat on every
     * one of them in the period. `monthly` and `yearly` rules also accept
     * `{ day, ordinal }`, such as the second Tuesday.
     */
    byDay?: Array<WeekDay | OrdinalWeekDay>

    /**
     * Total number of occurrences the rule produces, including the first and
     * those removed by `exDates`. `rDates` are not counted. Mutually exclusive
     * with `until`; when both are set `count` wins.
     */
    count?: number

    /**
     * Last instant an occurrence may start at, inclusive. Does not affect
     * `rDates`.
     */
    until?: ZonedDateTime

    /**
     * Occurrences to remove from the series, compared by instant.
     */
    exDates?: ZonedDateTime[]

    /**
     * Extra occurrences to add to the series, as in RFC 5545 `RDATE`. Each
     * is the start of an occurrence as long as the event, at any clock time.
     * One that is also in `exDates` is not shown.
     */
    rDates?: ZonedDateTime[]

    /**
     * Keeps only the nth dates of those the other `by*` fields produce in one
     * period, as in RFC 5545 `BYSETPOS`. Negative counts from the end:
     * `byDay: [1, 2, 3, 4, 5]` with `bySetPos: [-1]` is the last working day.
     */
    bySetPos?: number[]

    /**
     * Days of the month, `1` to `31`, or negative from the end: `-1` is the
     * last day. Days a month does not have are skipped. Not allowed in `weekly`
     * rules.
     */
    byMonthDay?: number[]

    /**
     * Months of the year, `1` to `12`. A `yearly` rule repeats in each of
     * them, on the day of the start unless another field names the days. Other
     * rules are limited to them.
     */
    byMonth?: number[]

    /**
     * ISO 8601 week numbers, `1` to `53` or negative from the end. Repeats on
     * the weekday of the start unless another field names the days. Weeks start
     * on Monday unless `weekStart` says otherwise. Only for `yearly` rules.
     */
    byWeekNo?: number[]

    /**
     * Days of the year, `1` to `366` or negative from the end. Only for
     * `yearly` rules.
     */
    byYearDay?: number[]

    /**
     * First day of the week, as in RFC 5545 `WKST`. Matters for `weekly` rules
     * with an `interval` above `1` or with `bySetPos`, and for `byWeekNo`, which
     * uses Monday when this is unset.
     * @default the scheduler's `weekStartsOn`
     */
    weekStart?: WeekDay
}

/**
 * `RecurrenceRule` as accepted at the public boundary, with dates given as
 * `DateInput`. Normalised to `RecurrenceRule` together with the event.
 */
export type RecurrenceRuleInput = Omit<RecurrenceRule, 'until' | 'exDates' | 'rDates'> & {
    until?: DateInput
    exDates?: DateInput[]
    rDates?: DateInput[]
}

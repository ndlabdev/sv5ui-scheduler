import type { SchedulerEvent } from '../../types/event.types.js'
import type { DateRange } from '../../types/range.types.js'
import { cover, EMPTY_COVERAGE, uncovered, type Coverage } from '../time/coverage.js'
import { DEFAULT_LIMIT, expandSeries, type ExpandOptions, type Occurrence } from './expand.js'
import { instant } from './spans.js'

export type ExpandSeries<T = unknown> = (
    series: SchedulerEvent<T>,
    range: DateRange,
    options: ExpandOptions
) => readonly Occurrence<T>[]

interface Held<T> {
    readonly settings: string
    readonly coverage: Coverage
    readonly occurrences: readonly Occurrence<T>[]
}

const HELD_LIMIT = 1000

export function createExpander<T>(): ExpandSeries<T> {
    const heldBySeries = new WeakMap<SchedulerEvent<T>, Held<T>>()

    return (series, range, options) => {
        const limit = options.limit ?? DEFAULT_LIMIT
        const settings = `${options.timeZone ?? ''}|${options.weekStartsOn}|${options.editable === true}`
        const known = heldBySeries.get(series)
        const held = known?.settings === settings ? known : emptyFor<T>(settings)
        const gaps = uncovered(held.coverage, range)
        if (gaps.length === 0) return within(held, range).slice(0, limit)

        const added = gaps.map((gap) => expandSeries(series, gap, options))
        if (added.some((occurrences) => occurrences.length >= limit)) {
            return expandSeries(series, range, options)
        }
        const next = trim(merge(held, gaps, added.flat()), range)
        heldBySeries.set(series, next)
        return within(next, range).slice(0, limit)
    }
}

function emptyFor<T>(settings: string): Held<T> {
    return { settings, coverage: EMPTY_COVERAGE, occurrences: [] }
}

function within<T>(held: Held<T>, range: DateRange): Occurrence<T>[] {
    const startMs = instant(range.start)
    const endMs = instant(range.end)
    return held.occurrences.filter((item) => item.startMs < endMs && item.endMs > startMs)
}

function merge<T>(held: Held<T>, gaps: DateRange[], added: Occurrence<T>[]): Held<T> {
    return {
        settings: held.settings,
        coverage: gaps.reduce(cover, held.coverage),
        occurrences: [...held.occurrences, ...added]
            .sort((a, b) => a.startMs - b.startMs)
            .filter((item, i, all) => i === 0 || item.startMs !== all[i - 1].startMs)
    }
}

function trim<T>(held: Held<T>, range: DateRange): Held<T> {
    if (held.occurrences.length <= HELD_LIMIT) return held
    return { settings: held.settings, coverage: [range], occurrences: within(held, range) }
}

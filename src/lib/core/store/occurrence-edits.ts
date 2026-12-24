import type { SchedulerEvent } from '../../types/event.types.js'
import type { OccurrenceScope } from '../../types/occurrence.types.js'
import type { MutationKind } from '../../types/mutation.types.js'
import type { WeekDay } from '../../types/range.types.js'
import { positionInRule } from '../recurrence/expand.js'
import { moveSeries, type MovedSeries } from '../recurrence/series-move.js'
import { splitSeries } from '../recurrence/series-split.js'
import { isBefore } from '../time/zone.js'
import type { ChangeRequest, MutationRequest } from './mutations.svelte.js'
import type { Replacement } from './normalize.js'

export interface OccurrenceEditInput<T = unknown> {
    readonly kind: MutationKind
    readonly series: SchedulerEvent<T>
    readonly occurrence: SchedulerEvent<T>
    readonly after: SchedulerEvent<T> | null
    readonly replacements: readonly Replacement<T>[]
    readonly newSeriesId: string
    readonly weekStartsOn: WeekDay
}

interface Edit<T> extends OccurrenceEditInput<T> {
    readonly after: SchedulerEvent<T>
}

type Plan = <T>(input: OccurrenceEditInput<T>) => MutationRequest<T> | null

const SCOPES: readonly OccurrenceScope[] = ['occurrence', 'following', 'series']

const PLANS: Record<OccurrenceScope, Plan> = {
    occurrence: (input) =>
        isEdit(input) ? replaceOccurrence(input) : excludeStart(input, input.occurrence.start),
    following: (input) => (isEdit(input) ? editFollowing(input) : deleteFollowing(input)),
    series: (input) => (isEdit(input) ? editSeries(input) : deleteSeries(input))
}

export function planOccurrenceEdit<T>(
    scope: OccurrenceScope,
    input: OccurrenceEditInput<T>
): MutationRequest<T> | null {
    return PLANS[scope](input)
}

export function scopesFor<T>(input: OccurrenceEditInput<T>): OccurrenceScope[] {
    return SCOPES.filter((scope) => planOccurrenceEdit(scope, input) !== null)
}

export function deleteReplacement<T>(
    replacement: Replacement<T>,
    series: SchedulerEvent<T>
): MutationRequest<T> {
    return {
        kind: 'delete',
        eventId: replacement.id,
        before: replacement,
        after: null,
        related: [excludeStart({ series }, replacement.originalStart)]
    }
}

function isEdit<T>(input: OccurrenceEditInput<T>): input is Edit<T> {
    return input.after !== null
}

function replaceOccurrence<T>({ occurrence, after, series }: Edit<T>): MutationRequest<T> | null {
    if (after.recurrence) return null
    return {
        kind: 'create',
        eventId: occurrence.id,
        before: null,
        after: {
            ...after,
            id: occurrence.id,
            seriesId: series.id,
            originalStart: occurrence.start
        }
    }
}

function excludeStart<T>(
    { series }: Pick<OccurrenceEditInput<T>, 'series'>,
    start: SchedulerEvent['start']
): ChangeRequest<T> {
    const { recurrence } = series
    const after = recurrence && {
        ...series,
        recurrence: { ...recurrence, exDates: [...(recurrence.exDates ?? []), start] }
    }
    return updateOf(series, after ?? series)
}

function editSeries<T>(input: Edit<T>): MutationRequest<T> | null {
    const { kind, series, replacements } = input
    const moved = moveFrom(input, series)
    if (!moved) return null
    return {
        kind,
        eventId: series.id,
        before: series,
        after: moved.series,
        related: movedReplacements(replacements, moved)
    }
}

function deleteSeries<T>({ series, replacements }: OccurrenceEditInput<T>): MutationRequest<T> {
    return {
        kind: 'delete',
        eventId: series.id,
        before: series,
        after: null,
        related: replacements.map(deletionOf)
    }
}

function editFollowing<T>(input: Edit<T>): MutationRequest<T> | null {
    const { series, occurrence, weekStartsOn, newSeriesId } = input
    const split = splitSeries(series, occurrence.start, weekStartsOn)
    if (!split?.tail) return null
    const moved = moveFrom(input, { ...split.tail, id: newSeriesId })
    if (!moved) return null
    return {
        kind: 'create',
        eventId: newSeriesId,
        before: null,
        after: moved.series,
        related: [
            updateOf(series, split.head),
            ...movedReplacements(laterReplacements(input), moved)
        ]
    }
}

function deleteFollowing<T>(input: OccurrenceEditInput<T>): MutationRequest<T> | null {
    const { series, occurrence, weekStartsOn } = input
    const split = splitSeries(series, occurrence.start, weekStartsOn)
    if (!split) return null
    return {
        ...updateOf(series, split.head),
        related: laterReplacements(input).map(deletionOf)
    }
}

function laterReplacements<T>({
    replacements,
    occurrence
}: OccurrenceEditInput<T>): Replacement<T>[] {
    return replacements.filter(({ originalStart }) => !isBefore(originalStart, occurrence.start))
}

function moveFrom<T>(
    { occurrence, after, weekStartsOn }: Edit<T>,
    series: SchedulerEvent<T>
): MovedSeries<T> | null {
    const moved = moveSeries(series, { from: occurrence, to: after }, weekStartsOn)
    const isMoved = after.start.compare(occurrence.start) !== 0
    if (!moved || after.recurrence || !isMoved) return moved
    return positionInRule(moved.series, after.start, weekStartsOn).matches ? moved : null
}

function movedReplacements<T>(
    replacements: readonly Replacement<T>[],
    { series, move }: MovedSeries<T>
): ChangeRequest<T>[] {
    return replacements.flatMap((event) => {
        const originalStart = move(event.originalStart)
        const isKept =
            event.seriesId === series.id && originalStart.compare(event.originalStart) === 0
        return isKept ? [] : [updateOf(event, { ...event, seriesId: series.id, originalStart })]
    })
}

function updateOf<T>(before: SchedulerEvent<T>, after: SchedulerEvent<T>): ChangeRequest<T> {
    return { kind: 'update', eventId: before.id, before, after }
}

function deletionOf<T>(event: SchedulerEvent<T>): ChangeRequest<T> {
    return { kind: 'delete', eventId: event.id, before: event, after: null }
}

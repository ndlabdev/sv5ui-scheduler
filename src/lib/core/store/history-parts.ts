import type { SchedulerEvent } from '../../types/event.types.js'
import type { Mutation, MutationKind } from '../../types/mutation.types.js'
import { isAfter } from '../time/zone.js'
import type { ChangeRequest, ReplacedData } from './mutations.svelte.js'
import { isReplacement, sameInstant, sameRule } from './normalize.js'
import { isSameData } from './same-data.js'

export type HistoryDirection = 'undo' | 'redo'

export type HistorySide = 'before' | 'after'

export interface EventLookup<T = unknown> {
    readonly find: (eventId: string) => SchedulerEvent<T> | undefined
    readonly replacements: (seriesId: string) => readonly SchedulerEvent<T>[]
}

type Field = Exclude<keyof SchedulerEvent, 'id'>

export interface HistoryPart<T = unknown> {
    readonly kind: MutationKind
    readonly eventId: string
    readonly before: SchedulerEvent<T> | null
    readonly after: SchedulerEvent<T> | null
    readonly fields: readonly Field[]
}

type PlainField = Exclude<Field, 'start' | 'end' | 'originalStart' | 'recurrence' | 'data'>

const DEFAULTS: Partial<Record<PlainField, boolean>> = {
    allDay: false,
    background: false,
    editable: true
}

const FIELDS: readonly Field[] = [
    'title',
    'start',
    'end',
    'allDay',
    'resourceId',
    'calendarId',
    'recurrence',
    'seriesId',
    'originalStart',
    'editable',
    'background',
    'color',
    'data'
]

const INVERSE: Record<MutationKind, MutationKind> = {
    create: 'delete',
    delete: 'create',
    update: 'update',
    move: 'move',
    resize: 'resize'
}

export const LEADS_FROM: Record<HistoryDirection, HistorySide> = { undo: 'after', redo: 'before' }
export const LEADS_TO: Record<HistoryDirection, HistorySide> = { undo: 'before', redo: 'after' }

export function partOf<T>({ kind, eventId, before, after }: Mutation<T>): HistoryPart<T> {
    return { kind, eventId, before, after, fields: changedFields(before, after) }
}

function changedFields<T>(
    before: SchedulerEvent<T> | null,
    after: SchedulerEvent<T> | null
): readonly Field[] {
    if (before && after) return FIELDS.filter((field) => !isSameField(field, before, after))
    const whole = before ?? after
    return FIELDS.filter((field) => field !== 'data' || whole?.data !== undefined)
}

export function planParts<T>(
    parts: readonly HistoryPart<T>[],
    direction: HistoryDirection,
    lookup: EventLookup<T>
): ChangeRequest<T>[] | null {
    const changes = parts.flatMap(
        (part) => changeOf(part, lookup.find(part.eventId), direction) ?? []
    )
    const isWhole = changes.length === parts.length
    return isWhole && keepsSeriesTogether(changes, lookup) ? changes : null
}

function keepsSeriesTogether<T>(
    changes: readonly ChangeRequest<T>[],
    { find, replacements }: EventLookup<T>
): boolean {
    const changed = new Map(changes.map(({ eventId, after }) => [eventId, after]))
    const isStored = (id: string) =>
        changed.has(id) ? changed.get(id) !== null : find(id) !== undefined
    return changes.every(({ eventId, after }) =>
        after
            ? !isReplacement(after) || isStored(after.seriesId)
            : replacements(eventId).every(({ id }) => changed.has(id))
    )
}

function changeOf<T>(
    part: HistoryPart<T>,
    current: SchedulerEvent<T> | undefined,
    direction: HistoryDirection
): ChangeRequest<T> | null {
    const { eventId } = part
    const expected = part[LEADS_FROM[direction]]
    const wanted = part[LEADS_TO[direction]]
    const kind = direction === 'undo' ? INVERSE[part.kind] : part.kind
    if (!expected) {
        return current || !wanted ? null : { kind, eventId, before: null, after: wanted }
    }
    if (!current || !isAsLeft(part.fields, current, expected)) return null
    if (!wanted) return { kind, eventId, before: current, after: null }
    const after = withFields(current, wanted, part.fields)
    return isAfter(after.end, after.start) ? { kind, eventId, before: current, after } : null
}

function isAsLeft<T>(
    fields: readonly Field[],
    current: SchedulerEvent<T>,
    expected: SchedulerEvent<T>
): boolean {
    const isLocked = current.editable === false && expected.editable !== false
    return !isLocked && fields.every((field) => isSameField(field, current, expected))
}

function withFields<T>(
    current: SchedulerEvent<T>,
    wanted: SchedulerEvent<T>,
    fields: readonly Field[]
): SchedulerEvent<T> {
    const event = { ...current }
    for (const field of fields) copyField(field, event, wanted)
    return event
}

function copyField<T, K extends Field>(
    field: K,
    to: Pick<SchedulerEvent<T>, K>,
    from: Pick<SchedulerEvent<T>, K>
): void {
    to[field] = from[field]
}

function isSameField(field: Field, a: SchedulerEvent, b: SchedulerEvent): boolean {
    if (field === 'start' || field === 'end' || field === 'originalStart') {
        return sameInstant(a[field], b[field])
    }
    if (field === 'recurrence') return sameRule(a.recurrence, b.recurrence)
    if (field === 'data') return isSameData(a.data, b.data)
    return valueOf(a, field) === valueOf(b, field)
}

function valueOf(event: SchedulerEvent, field: PlainField): string | boolean | undefined {
    return event[field] ?? DEFAULTS[field]
}

export function renamePart<T>(part: HistoryPart<T>, from: string, to: string): HistoryPart<T> {
    const before = renameEvent(part.before, from, to)
    const after = renameEvent(part.after, from, to)
    const eventId = part.eventId === from ? to : part.eventId
    const isKept = before === part.before && after === part.after && eventId === part.eventId
    return isKept ? part : { ...part, eventId, before, after }
}

function renameEvent<T>(
    event: SchedulerEvent<T> | null,
    from: string,
    to: string
): SchedulerEvent<T> | null {
    if (!event || (event.id !== from && event.seriesId !== from)) return event
    const renamed = { ...event }
    if (event.id === from) renamed.id = to
    if (event.seriesId === from) renamed.seriesId = to
    return renamed
}

export function replaceData<T>(
    part: HistoryPart<T>,
    { eventId, from, to }: ReplacedData<T>
): HistoryPart<T> {
    if (part.eventId !== eventId) return part
    const replaced = (event: SchedulerEvent<T> | null) =>
        event && isSameData(event.data, from) ? { ...event, data: to } : event
    return { ...part, before: replaced(part.before), after: replaced(part.after) }
}

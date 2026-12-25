import { parseZonedDateTime } from '@internationalized/date'
import { describe, expect, it, vi } from 'vitest'
import type { SchedulerEvent } from '../../types/event.types.js'
import type { Mutation, MutationHandlers } from '../../types/mutation.types.js'
import { EventStore } from './event-store.svelte.js'
import type { HistoryDirection } from './history-parts.js'
import { ChangeHistory } from './history.svelte.js'
import { MutationPipeline, type ChangeRequest, type MutationRequest } from './mutations.svelte.js'
import { isSameEvent, normalizeEvent } from './normalize.js'

interface Payload {
    version?: number
    note?: string
}
type Event = SchedulerEvent<Payload>

const at = (iso: string) => parseZonedDateTime(`${iso}[UTC]`)

const base: Event = {
    id: 'a',
    title: 'Standup',
    start: at('2026-09-07T09:00'),
    end: at('2026-09-07T10:00')
}
const moved: Event = { ...base, start: at('2026-09-08T09:00'), end: at('2026-09-08T10:00') }

const change = (
    kind: Mutation['kind'],
    before: Event | null,
    after: Event | null
): ChangeRequest<Payload> => ({ kind, eventId: (after ?? before)?.id ?? '', before, after })

interface Setup {
    events?: Event[]
    limit?: number
    onMutate?: MutationHandlers<Payload>['onMutate']
    onConflict?: MutationHandlers<Payload>['onConflict']
}

function setup({ events = [base], limit = 10, onMutate, onConflict }: Setup = {}) {
    const store = new EventStore<Payload>()
    store.apply({ type: 'reset', events })
    const sent: Mutation<Payload>[] = []
    const pipeline = new MutationPipeline<Payload>({
        store,
        timeZone: () => 'UTC',
        handlers: () => ({
            onMutate: (mutation) => {
                sent.push(mutation)
                return onMutate?.(mutation)
            },
            onConflict
        }),
        willKeepServer: (mutation, server) => history.overruled(mutation, server),
        onRenamed: (from, to) => history.renamed(from, to),
        onDataReplaced: (replaced) => history.dataReplaced(replaced)
    })
    const history: ChangeHistory<Payload> = new ChangeHistory<Payload>({
        limit: () => limit,
        find: (eventId) => store.get(eventId),
        replacements: (seriesId) => store.replacements(seriesId),
        start: (request) => pipeline.start(request)
    })
    const make = (request: MutationRequest<Payload>) => history.commit(request, request)
    const step = (direction: HistoryDirection) => {
        const next = history.next(direction)
        if (next.status === 'ready') history.take(next.step)
        return next.status
    }
    const holds = (...expected: Event[]) =>
        store.size === expected.length &&
        expected.every((event) => {
            const held = store.get(event.id)
            return held !== undefined && isSameEvent(held, event)
        })
    const settled = () => vi.waitUntil(() => pipeline.pending.size === 0)
    return { store, pipeline, history, sent, make, step, holds, settled }
}

function answers() {
    const waiting: PromiseWithResolvers<Event | void>[] = []
    const onMutate = () => {
        const answer = Promise.withResolvers<Event | void>()
        waiting.push(answer)
        return answer.promise
    }
    const next = async () => {
        await vi.waitUntil(() => waiting.length > 0)
        const [first] = waiting.splice(0, 1)
        return first
    }
    return { onMutate, next }
}

describe('each kind of change', () => {
    const cases: [Mutation['kind'], Event | null, Event | null, Mutation['kind']][] = [
        ['move', base, moved, 'move'],
        ['resize', base, { ...base, end: at('2026-09-07T12:00') }, 'resize'],
        ['update', base, { ...base, title: 'Retro', color: 'error' }, 'update'],
        ['delete', base, null, 'create'],
        ['create', null, { ...base, id: 'n' }, 'delete']
    ]

    it.each(cases)('undoes and redoes a %s', async (kind, before, after, inverse) => {
        const others = before ? [] : [base]
        const { make, step, holds, sent, settled } = setup()
        make(change(kind, before, after))
        await settled()
        expect(step('undo')).toBe('ready')
        expect(holds(base)).toBe(true)
        await settled()
        expect(step('redo')).toBe('ready')
        expect(holds(...others, ...(after ? [after] : []))).toBe(true)
        await settled()
        expect(sent.map((mutation) => [mutation.kind, mutation.origin])).toEqual([
            [kind, 'user'],
            [inverse, 'undo'],
            [kind, 'redo']
        ])
    })

    it('goes back through several changes in order and forward again', () => {
        const { make, step, holds } = setup()
        const renamed = { ...moved, title: 'Retro' }
        make(change('move', base, moved))
        make(change('update', moved, renamed))
        step('undo')
        expect(holds(moved)).toBe(true)
        step('undo')
        expect(holds(base)).toBe(true)
        expect(step('undo')).toBe('empty')
        step('redo')
        expect(holds(moved)).toBe(true)
        step('redo')
        expect(holds(renamed)).toBe(true)
        expect(step('redo')).toBe('empty')
    })
})

describe('what is remembered', () => {
    it('is nothing while the limit is 0', () => {
        const { make, history } = setup({ limit: 0 })
        make(change('move', base, moved))
        expect(history.has('undo')).toBe(false)
        expect(history.next('undo').status).toBe('empty')
    })

    it('is the latest changes up to the limit', () => {
        const { make, step, store } = setup({ limit: 2 })
        const titled = (title: string): Event => ({ ...base, title })
        make(change('update', base, titled('1')))
        make(change('update', titled('1'), titled('2')))
        make(change('update', titled('2'), titled('3')))
        expect([step('undo'), step('undo'), step('undo')]).toEqual(['ready', 'ready', 'empty'])
        expect(store.get('a')?.title).toBe('1')
    })

    it('is not a change that altered nothing', () => {
        const { make, history } = setup()
        make(change('update', base, { ...base, allDay: false, data: undefined }))
        expect(history.has('undo')).toBe(false)
    })

    it('has nothing to redo after a new change', async () => {
        const { make, step, history, settled } = setup()
        make(change('move', base, moved))
        step('undo')
        expect(history.has('redo')).toBe(true)
        make(change('update', base, { ...base, title: 'Retro' }))
        expect(history.has('redo')).toBe(false)
        await settled()
        expect(step('undo')).toBe('ready')
        expect(step('undo')).toBe('empty')
    })

    it('is gone after clear', () => {
        const { make, history } = setup()
        make(change('move', base, moved))
        history.clear()
        expect(history.has('undo')).toBe(false)
    })
})

describe('only what the change touched', () => {
    it('goes back, newer values elsewhere on the event stay', () => {
        const { make, step, store } = setup()
        make(change('move', base, moved))
        const elsewhere = { ...moved, title: 'Renamed', data: { version: 7 } }
        store.apply({ type: 'upsert', event: elsewhere })
        expect(step('undo')).toBe('ready')
        expect(store.get('a')).toMatchObject({ title: 'Renamed', data: { version: 7 } })
        expect(store.get('a')?.start.toString()).toBe(base.start.toString())
    })

    it('puts data back when the change set it', () => {
        const before = { ...base, data: { note: 'old' } }
        const { make, step, store } = setup({ events: [before] })
        make(change('update', before, { ...before, data: { note: 'new' } }))
        step('undo')
        expect(store.get('a')?.data).toEqual({ note: 'old' })
    })
})

describe('changes from elsewhere', () => {
    const later = { ...base, start: at('2026-09-10T09:00'), end: at('2026-09-10T10:00') }

    it('are never overwritten', async () => {
        const { make, step, store, holds, sent, settled } = setup()
        make(change('move', base, moved))
        await settled()
        store.apply({ type: 'upsert', event: later })
        expect(step('undo')).toBe('outdated')
        expect(holds(later)).toBe(true)
        expect(sent).toHaveLength(1)
    })

    it('leave the older entries usable once the outdated one is dropped', () => {
        const other = { ...base, id: 'b' }
        const { make, history, step, store } = setup({ events: [base, other] })
        make(change('update', other, { ...other, title: 'B2' }))
        make(change('move', base, moved))
        store.apply({ type: 'remove', eventId: 'a' })
        const next = history.next('undo')
        if (next.status === 'outdated') history.drop(next.order)
        expect(step('undo')).toBe('ready')
        expect(store.get('b')?.title).toBe('Standup')
    })

    it.each<[string, Event | null, Event | null, Event[]]>([
        ['the created event was changed', null, base, [moved]],
        ['the created event is gone', null, base, []],
        ['the deleted event is back', base, null, [base]],
        ['the event was locked', base, moved, [{ ...moved, editable: false }]],
        ['the event would end before it starts', base, { ...base, end: moved.end }, [moved]]
    ])('stop an undo when %s', (_, before, after, events) => {
        const { make, step, store } = setup({ events: before ? [before] : [] })
        make(change(before ? (after ? 'resize' : 'delete') : 'create', before, after))
        store.apply({ type: 'reset', events })
        expect(step('undo')).toBe('outdated')
    })

    it('stop the undo of a created series that has new replacements', () => {
        const series: Event = { ...base, recurrence: { freq: 'daily' } }
        const { make, step, store } = setup({ events: [] })
        make(change('create', null, series))
        const replacement = { ...moved, id: 'r', seriesId: 'a', originalStart: moved.start }
        store.apply({ type: 'upsert', event: replacement })
        expect(step('undo')).toBe('outdated')
    })

    it('stop bringing back a replacement whose series is gone', () => {
        const series: Event = { ...base, recurrence: { freq: 'daily' } }
        const replacement = { ...moved, id: 'r', seriesId: 'a', originalStart: moved.start }
        const { make, step, store } = setup({ events: [series, replacement] })
        make(change('delete', replacement, null))
        store.apply({ type: 'remove', eventId: 'a' })
        expect(step('undo')).toBe('outdated')
    })

    it('do not count when they set the same values in new objects', () => {
        const { make, step, store } = setup()
        const after = { ...base, data: { note: 'x' } }
        make(change('update', base, after))
        const input = { id: 'a', title: 'Standup', data: { note: 'x' } }
        const start = '2026-09-07T09:00'
        const end = '2026-09-07T10:00'
        store.apply({
            type: 'reset',
            events: [normalizeEvent({ ...input, start, end }, 'UTC')]
        })
        expect(step('undo')).toBe('ready')
    })
})

describe('ids the server assigns', () => {
    it('are followed when a create is undone and redone', async () => {
        const { make, step, holds, settled, sent } = setup({
            events: [],
            onMutate: ({ after }) => (after ? { ...after, id: `s${sent.length}` } : undefined)
        })
        make(change('create', null, base))
        await settled()
        expect(holds({ ...base, id: 's1' })).toBe(true)
        step('undo')
        await settled()
        expect(holds()).toBe(true)
        expect(sent[1]).toMatchObject({ kind: 'delete', eventId: 's1' })
        step('redo')
        await settled()
        expect(holds({ ...base, id: 's3' })).toBe(true)
        expect(step('undo')).toBe('ready')
    })

    it('carry older entries along when undoing a delete gives another one', async () => {
        const { make, step, holds, settled } = setup({
            onMutate: ({ kind, after }) =>
                kind === 'create' && after ? { ...after, id: 'again' } : undefined
        })
        make(change('move', base, moved))
        make(change('delete', moved, null))
        await settled()
        step('undo')
        await settled()
        expect(holds({ ...moved, id: 'again' })).toBe(true)
        expect(step('undo')).toBe('ready')
        expect(holds({ ...base, id: 'again' })).toBe(true)
    })

    it('are used when the undo was made before the answer', async () => {
        const { onMutate, next } = answers()
        const { make, step, holds, settled, sent } = setup({ events: [], onMutate })
        make(change('create', null, base))
        expect(step('undo')).toBe('ready')
        expect(holds()).toBe(true)
        const create = await next()
        create.resolve({ ...base, id: 's1' })
        const removal = await next()
        expect(sent[1]).toMatchObject({ kind: 'delete', eventId: 's1', origin: 'undo' })
        removal.resolve()
        await settled()
        expect(holds()).toBe(true)
        expect(step('redo')).toBe('ready')
        expect(holds({ ...base, id: 's1' })).toBe(true)
    })
})

describe('data the server replaces', () => {
    it('does not get in the way and is not taken back', async () => {
        const before = { ...base, data: { version: 1 } }
        const { make, step, store, settled } = setup({
            events: [before],
            onMutate: ({ after }) =>
                after ? { ...after, data: { version: (after.data?.version ?? 0) + 1 } } : undefined
        })
        make(change('move', before, { ...moved, data: before.data }))
        await settled()
        expect(store.get('a')?.data).toEqual({ version: 2 })
        expect(step('undo')).toBe('ready')
        expect(store.get('a')?.data).toEqual({ version: 2 })
        await settled()
        expect(store.get('a')?.data).toEqual({ version: 3 })
        expect(step('redo')).toBe('ready')
    })

    it('still counts as what the change set', async () => {
        const before = { ...base, data: { note: 'old' } }
        const { make, step, store, settled } = setup({
            events: [before],
            onMutate: ({ after, origin }) =>
                after && origin === 'user' ? { ...after, data: { note: 'NEW' } } : undefined
        })
        make(change('update', before, { ...before, data: { note: 'new' } }))
        await settled()
        expect(store.get('a')?.data).toEqual({ note: 'NEW' })
        expect(step('undo')).toBe('ready')
        expect(store.get('a')?.data).toEqual({ note: 'old' })
    })

    it('does not stop quick undos while the answers are still coming', async () => {
        const { onMutate, next } = answers()
        const before = { ...base, data: { note: 'old' } }
        const noted = { ...before, data: { note: 'new' } }
        const { make, step, store, settled } = setup({ events: [before], onMutate })
        make(change('update', before, noted))
        make(change('move', noted, { ...moved, data: noted.data }))
        const update = await next()
        update.resolve({ ...noted, data: { note: 'NEW' } })
        const move = await next()
        expect(step('undo')).toBe('ready')
        expect(step('undo')).toBe('ready')
        move.resolve()
        for (let undone = 0; undone < 2; undone += 1) (await next()).resolve()
        await settled()
        expect(store.get('a')?.data).toEqual({ note: 'old' })
        expect(store.get('a')?.start.toString()).toBe(base.start.toString())
    })

    it('is what a queued delete brings back', async () => {
        const { onMutate, next } = answers()
        const before = { ...base, data: { version: 1 } }
        const after = { ...moved, data: before.data }
        const { make, step, store, settled } = setup({ events: [before], onMutate })
        make(change('move', before, after))
        make(change('delete', after, null))
        const move = await next()
        move.resolve({ ...after, data: { version: 2 } })
        const removal = await next()
        removal.resolve()
        await settled()
        expect(step('undo')).toBe('ready')
        expect(store.get('a')?.data).toEqual({ version: 2 })
    })
})

describe('a conflict the server won', () => {
    const answer = { ...moved, start: at('2026-09-08T08:00') }

    it('can still be undone', async () => {
        const { make, step, holds, settled } = setup({
            onMutate: ({ origin }) => (origin === 'user' ? answer : undefined)
        })
        make(change('move', base, moved))
        await settled()
        expect(holds(answer)).toBe(true)
        expect(step('undo')).toBe('ready')
        expect(holds(base)).toBe(true)
    })

    it('cannot when the server locked the event', async () => {
        const { make, history, settled } = setup({
            onMutate: () => ({ ...answer, editable: false })
        })
        make(change('move', base, moved))
        await settled()
        expect(history.has('undo')).toBe(false)
    })
})

describe('saves that are refused', () => {
    it('leave no entry', async () => {
        const { onMutate, next } = answers()
        const { make, history, holds } = setup({ onMutate })
        make(change('move', base, moved))
        expect(history.has('undo')).toBe(true)
        const move = await next()
        move.reject(new Error('offline'))
        await vi.waitUntil(() => !history.has('undo'))
        expect(holds(base)).toBe(true)
        expect(history.has('redo')).toBe(false)
    })

    it('leave no entry when the undo was already waiting behind it', async () => {
        const { onMutate, next } = answers()
        const { make, step, history, holds, settled, sent } = setup({ onMutate })
        make(change('move', base, moved))
        step('undo')
        const move = await next()
        move.reject(new Error('offline'))
        await settled()
        await vi.waitUntil(() => !history.has('redo'))
        expect(holds(base)).toBe(true)
        expect(history.has('undo')).toBe(false)
        expect(sent).toHaveLength(1)
    })

    it.each<[HistoryDirection, Event]>([
        ['undo', moved],
        ['redo', base]
    ])('leave the event and the history as they were after an %s', async (direction, kept) => {
        const { make, step, history, holds, settled } = setup({
            onMutate: ({ origin }) => {
                if (origin === direction) throw new Error('refused')
            }
        })
        make(change('move', base, moved))
        await settled()
        if (direction === 'redo') step('undo')
        await settled()
        step(direction)
        await settled()
        await vi.waitUntil(() => history.has(direction))
        expect(holds(kept)).toBe(true)
        expect(history.has(direction === 'undo' ? 'redo' : 'undo')).toBe(false)
    })

    it('keep a refused undo in its place when a new change was made meanwhile', async () => {
        const { onMutate, next } = answers()
        const other = { ...base, id: 'b' }
        const { make, step, holds, settled } = setup({ events: [base, other], onMutate })
        make(change('move', base, moved))
        const move = await next()
        move.resolve()
        await settled()
        step('undo')
        const undo = await next()
        make(change('update', other, { ...other, title: 'B2' }))
        const update = await next()
        undo.reject(new Error('refused'))
        update.resolve()
        await settled()
        expect(holds(moved, { ...other, title: 'B2' })).toBe(true)
        expect(step('undo')).toBe('ready')
        expect(holds(moved, other)).toBe(true)
        expect(step('undo')).toBe('ready')
        expect(holds(base, other)).toBe(true)
    })
})

describe('a change with several parts', () => {
    const series: Event = { ...base, id: 's', recurrence: { freq: 'daily', count: 5 } }
    const late: Event = {
        ...base,
        id: 'late',
        start: at('2026-09-10T15:00'),
        end: at('2026-09-10T16:00'),
        seriesId: 's',
        originalStart: at('2026-09-10T09:00')
    }
    const head: Event = { ...series, recurrence: { freq: 'daily', count: 2 } }
    const tail: Event = {
        ...series,
        id: 'n',
        start: at('2026-09-09T09:00'),
        end: at('2026-09-09T10:00'),
        recurrence: { freq: 'daily', count: 3 }
    }
    const split: MutationRequest<Payload> = {
        ...change('create', null, tail),
        related: [
            change('update', series, head),
            change('update', late, { ...late, seriesId: 'n' })
        ]
    }

    it('is one entry, saved in one call', async () => {
        const { make, step, holds, settled, sent } = setup({ events: [series, late] })
        make(split)
        await settled()
        expect(step('undo')).toBe('ready')
        expect(holds(series, late)).toBe(true)
        await settled()
        expect(sent).toHaveLength(2)
        expect(sent[1].related?.map(({ kind, origin }) => [kind, origin])).toEqual([
            ['update', 'undo'],
            ['update', 'undo']
        ])
        expect(step('redo')).toBe('ready')
        expect(holds(head, tail, { ...late, seriesId: 'n' })).toBe(true)
    })

    it('follows the id the server gave the new series', async () => {
        const { make, step, holds, settled } = setup({
            events: [series, late],
            onMutate: ({ kind, after }) =>
                kind === 'create' && after ? { ...after, id: 'server' } : undefined
        })
        make(split)
        await settled()
        expect(holds(head, { ...tail, id: 'server' }, { ...late, seriesId: 'server' })).toBe(true)
        expect(step('undo')).toBe('ready')
        expect(holds(series, late)).toBe(true)
    })

    it('is left out as a whole when one part was changed elsewhere', async () => {
        const { make, step, store, holds, settled } = setup({ events: [series, late] })
        make(split)
        await settled()
        const other: Event = { ...head, recurrence: { freq: 'weekly' } }
        store.apply({ type: 'upsert', event: other })
        expect(step('undo')).toBe('outdated')
        expect(holds(other, tail, { ...late, seriesId: 'n' })).toBe(true)
    })

    it('brings a deleted series back with its replacements', async () => {
        const { make, step, holds, settled } = setup({ events: [series, late] })
        make({ ...change('delete', series, null), related: [change('delete', late, null)] })
        await settled()
        expect(holds()).toBe(true)
        expect(step('undo')).toBe('ready')
        expect(holds(series, late)).toBe(true)
    })
})

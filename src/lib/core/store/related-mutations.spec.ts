import { parseZonedDateTime } from '@internationalized/date'
import { describe, expect, it, vi } from 'vitest'
import type { SchedulerEvent } from '../../types/event.types.js'
import type { Mutation, MutationHandlers } from '../../types/mutation.types.js'
import { EventStore } from './event-store.svelte.js'
import { isSameEvent } from './normalize.js'
import { MutationPipeline, type ChangeRequest, type MutationRequest } from './mutations.svelte.js'

const at = (iso: string) => parseZonedDateTime(`${iso}[UTC]`)

const series: SchedulerEvent = {
    id: 's',
    title: 'Standup',
    start: at('2026-09-07T09:00'),
    end: at('2026-09-07T10:00'),
    recurrence: { freq: 'daily', count: 5 }
}

const replacement = (id: string, day: string, seriesId = 's'): SchedulerEvent => ({
    id,
    title: id,
    start: at(`${day}T15:00`),
    end: at(`${day}T16:00`),
    seriesId,
    originalStart: at(`${day}T09:00`)
})

const createOf = (after: SchedulerEvent): ChangeRequest => ({
    kind: 'create',
    eventId: after.id,
    before: null,
    after
})
const updateOf = (before: SchedulerEvent, after: SchedulerEvent): ChangeRequest => ({
    kind: 'update',
    eventId: before.id,
    before,
    after
})

function gate() {
    let open!: () => void
    let fail!: () => void
    const passed = new Promise<void>((resolve, reject) => {
        open = resolve
        fail = () => reject(new Error('offline'))
    })
    return { passed, open, fail }
}

function setup(events: SchedulerEvent[], onMutate: MutationHandlers['onMutate']) {
    const store = new EventStore()
    store.apply({ type: 'reset', events })
    const pipeline = new MutationPipeline({
        store,
        timeZone: () => 'UTC',
        handlers: () => ({ onMutate })
    })
    const holds = (expected: SchedulerEvent[]) =>
        store.size === expected.length &&
        expected.every((event) => {
            const held = store.get(event.id)
            return held !== undefined && isSameEvent(held, event)
        })
    return { store, pipeline, holds }
}

const late = replacement('late', '2026-09-10')
const head = { ...series, recurrence: { freq: 'daily' as const, count: 2 } }
const tail = {
    ...series,
    id: 'n',
    start: at('2026-09-09T09:00'),
    end: at('2026-09-09T10:00'),
    recurrence: { freq: 'daily' as const, count: 3 }
}
const split: MutationRequest = {
    ...createOf(tail),
    related: [updateOf(series, head), updateOf(late, { ...late, seriesId: 'n' })]
}

describe('changes that are saved together', () => {
    it('reach onMutate once, each with its own id', async () => {
        const onMutate = vi.fn()
        const { pipeline, holds } = setup([series, late], onMutate)
        await pipeline.commit(split)
        expect(onMutate).toHaveBeenCalledTimes(1)
        const mutation: Mutation = onMutate.mock.calls[0][0]
        const ids = [mutation.id, ...(mutation.related ?? []).map(({ id }) => id)]
        expect(new Set(ids).size).toBe(3)
        expect(holds([head, tail, { ...late, seriesId: 'n' }])).toBe(true)
        expect(pipeline.pending.size).toBe(0)
    })

    it('are all pending meanwhile and all restored when saving fails', async () => {
        const { passed, fail } = gate()
        const { pipeline, holds } = setup([series, late], () => passed)
        const saving = pipeline.commit(split)
        expect([...pipeline.pending].sort()).toEqual(['late', 'n', 's'])
        expect(holds([head, tail, { ...late, seriesId: 'n' }])).toBe(true)
        fail()
        expect(await saving).toBe('reverted')
        expect(holds([series, late])).toBe(true)
        expect(pipeline.pending.size).toBe(0)
    })

    it('follow the new series when the server gives it another id', async () => {
        const seen: Mutation[] = []
        const { passed, open } = gate()
        const { store, pipeline, holds } = setup([series, late], async (mutation) => {
            seen.push(mutation)
            await passed
            if (mutation.eventId === 'n') return { ...mutation.after!, id: 'server-1' }
        })
        const moved = { ...late, seriesId: 'n' }
        const first = pipeline.commit(split)
        const second = pipeline.commit(updateOf(moved, { ...moved, title: 'Renamed' }))
        expect(pipeline.find('n@2026-09-09T09:00:00.000Z')?.seriesId).toBe('n')
        open()
        await Promise.all([first, second])
        expect(seen[1].after).toMatchObject({ id: 'late', seriesId: 'server-1', title: 'Renamed' })
        expect(
            holds([
                head,
                { ...tail, id: 'server-1' },
                { ...late, seriesId: 'server-1', title: 'Renamed' }
            ])
        ).toBe(true)
        expect(store.has('n')).toBe(false)
        expect(pipeline.find('n@2026-09-09T09:00:00.000Z')?.seriesId).toBe('server-1')
    })
})

describe('changes to one series', () => {
    it('wait for each other, and a failure takes back the ones behind it', async () => {
        const { passed, fail } = gate()
        const onMutate = vi.fn(() => passed)
        const { pipeline, holds } = setup([series], onMutate)
        const outcomes = Promise.all([
            pipeline.commit(createOf(replacement('a', '2026-09-08'))),
            pipeline.commit(createOf(replacement('b', '2026-09-09')))
        ])
        await Promise.resolve()
        expect(onMutate).toHaveBeenCalledTimes(1)
        fail()
        expect(await outcomes).toEqual(['reverted', 'skipped'])
        expect(holds([series])).toBe(true)
        expect(pipeline.pending.size).toBe(0)
    })

    it('keep what was saved before the failure', async () => {
        let saved = 0
        const { pipeline, holds } = setup([series], async () => {
            saved += 1
            if (saved === 2) throw new Error('offline')
        })
        const a = replacement('a', '2026-09-08')
        await Promise.all([
            pipeline.commit(createOf(a)),
            pipeline.commit(createOf(replacement('b', '2026-09-09')))
        ])
        expect(holds([series, a])).toBe(true)
    })

    it('show the version of the server although another occurrence is waiting', async () => {
        const { pipeline, store } = setup([series], async ({ after }) => {
            if (after?.id === 'a') return { ...after, title: 'From the server' }
        })
        await Promise.all([
            pipeline.commit(createOf(replacement('a', '2026-09-08'))),
            pipeline.commit(createOf(replacement('b', '2026-09-09')))
        ])
        expect(store.get('a')?.title).toBe('From the server')
    })

    it('do not hold up other events', async () => {
        const { passed, open } = gate()
        const other = { ...replacement('x', '2026-09-08'), seriesId: undefined }
        const { pipeline } = setup([series, other], ({ eventId }) =>
            eventId === 'x' ? undefined : passed
        )
        const waiting = pipeline.commit(createOf(replacement('a', '2026-09-08')))
        expect(await pipeline.commit(updateOf(other, { ...other, title: 'y' }))).toBe('committed')
        open()
        await waiting
    })
})

describe('an answer without the fields of a replacement', () => {
    it('keeps the link to the series', async () => {
        const { pipeline, holds } = setup([series], ({ after }) => ({
            id: 'server-9',
            title: after!.title,
            start: after!.start,
            end: after!.end
        }))
        const a = replacement('a', '2026-09-08')
        expect(await pipeline.commit(createOf(a))).toBe('committed')
        expect(holds([series, { ...a, id: 'server-9' }])).toBe(true)
    })
})

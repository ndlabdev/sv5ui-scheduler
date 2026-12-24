import { parseZonedDateTime, toTimeZone } from '@internationalized/date'
import { describe, expect, it, vi } from 'vitest'
import type { SchedulerEvent } from '../../types/event.types.js'
import type { StoreMiddleware } from '../../types/mutation.types.js'
import { createRange } from '../time/range.js'
import { EventStore } from './event-store.svelte.js'

const at = (iso: string) => parseZonedDateTime(`2026-09-12T${iso}[UTC]`)
const event = (id: string, start = '09:00', end = '10:00'): SchedulerEvent => ({
    id,
    title: id,
    start: at(start),
    end: at(end)
})

describe('EventStore', () => {
    it('starts empty at version 0', () => {
        const store = new EventStore()
        expect(store.size).toBe(0)
        expect(store.version).toBe(0)
        expect(store.all()).toEqual([])
    })

    it('bumps the version once per effective patch', () => {
        const store = new EventStore()
        store.apply({ type: 'upsert', event: event('a') })
        store.apply({ type: 'upsert', event: event('b') })
        expect(store.version).toBe(2)
        expect(store.size).toBe(2)
    })

    it('does not bump the version for a patch that changes nothing', () => {
        const store = new EventStore()
        store.apply({ type: 'remove', eventId: 'missing' })
        expect(store.version).toBe(0)
    })

    it('reads by id and by range', () => {
        const store = new EventStore()
        store.apply({ type: 'upsert', event: event('a', '09:00', '10:00') })
        store.apply({ type: 'upsert', event: event('b', '14:00', '15:00') })
        expect(store.get('a')?.title).toBe('a')
        expect(store.has('zzz')).toBe(false)
        expect(store.query(createRange(at('08:00'), at('12:00'))).map((e) => e.id)).toEqual(['a'])
    })

    it('routes every patch through the middleware chain', () => {
        const seen = vi.fn()
        const observe: StoreMiddleware = (next) => (patch) => {
            seen(patch.type)
            next(patch)
        }
        const blockRemoves: StoreMiddleware = (next) => (patch) => {
            if (patch.type !== 'remove') next(patch)
        }
        const store = new EventStore([observe, blockRemoves])
        store.apply({ type: 'upsert', event: event('a') })
        store.apply({ type: 'remove', eventId: 'a' })
        expect(seen.mock.calls.map(([type]) => type)).toEqual(['upsert', 'remove'])
        expect(store.has('a')).toBe(true)
    })
})

describe('EventStore with a recurring series', () => {
    const daily: SchedulerEvent = {
        ...event('s', '09:00', '10:00'),
        recurrence: { freq: 'daily', count: 3 }
    }

    it('lists the series itself in all() and its occurrences in query()', () => {
        const store = new EventStore()
        store.apply({ type: 'upsert', event: daily })
        expect(store.all().map((e) => e.id)).toEqual(['s'])
        const week = createRange(at('00:00'), at('00:00').add({ days: 7 }))
        expect(store.query(week).map((e) => e.seriesId)).toEqual(['s', 's', 's'])
        expect(store.series().map((e) => e.id)).toEqual(['s'])
    })

    it('expands with the configured week start', () => {
        const store = new EventStore([], () => ({ weekStartsOn: 0 }))
        store.apply({
            type: 'upsert',
            event: { ...daily, recurrence: { freq: 'weekly', interval: 2, byDay: [6] } }
        })
        const month = createRange(at('00:00'), at('00:00').add({ days: 28 }))
        expect(store.query(month).map((e) => e.start.day)).toEqual([12, 26])
    })

    it('hands out the same occurrences after an unrelated change', () => {
        const store = new EventStore()
        store.apply({ type: 'reset', events: [daily, event('a')] })
        const week = createRange(at('00:00'), at('00:00').add({ days: 7 }))
        const occurrences = () => store.query(week).filter((e) => e.seriesId === 's')
        const before = occurrences()
        store.apply({ type: 'upsert', event: { ...event('a'), title: 'renamed' } })
        store.apply({ type: 'reset', events: [{ ...daily }, event('b')] })
        const after = occurrences()
        expect(after).toHaveLength(3)
        expect(after.every((occurrence, i) => occurrence === before[i])).toBe(true)
    })

    it('draws a changed series anew', () => {
        const store = new EventStore()
        store.apply({ type: 'upsert', event: daily })
        const week = createRange(at('00:00'), at('00:00').add({ days: 7 }))
        store.query(week)
        store.apply({ type: 'upsert', event: { ...daily, title: 'renamed' } })
        expect(store.query(week).map((e) => e.title)).toEqual(['renamed', 'renamed', 'renamed'])
    })
})

describe('events that replace an occurrence', () => {
    const daily: SchedulerEvent = { ...event('s'), recurrence: { freq: 'daily', count: 3 } }
    const week = createRange(at('00:00'), at('00:00').add({ days: 7 }))
    const replacement = (id: string, days: number, movedBy: number): SchedulerEvent => ({
        ...event(id),
        seriesId: 's',
        originalStart: daily.start.add({ days }),
        start: at('15:00').add({ days: movedBy }),
        end: at('16:00').add({ days: movedBy })
    })
    const setup = (events: SchedulerEvent[]) => {
        const store = new EventStore([], () => ({ weekStartsOn: 1, editable: true }))
        store.apply({ type: 'reset', events })
        return { store, shown: () => store.query(week).map(({ id }) => id) }
    }

    it('take its place, also when they were moved out of the range', () => {
        const near = setup([daily, replacement('r', 1, 1)])
        expect(near.shown()).toEqual([
            's@2026-09-12T09:00:00.000Z',
            'r',
            's@2026-09-14T09:00:00.000Z'
        ])
        const far = setup([daily, replacement('r', 1, 40)])
        expect(far.shown()).toEqual(['s@2026-09-12T09:00:00.000Z', 's@2026-09-14T09:00:00.000Z'])
        far.store.apply({ type: 'remove', eventId: 'r' })
        expect(far.shown()).toHaveLength(3)
    })

    it('compare the start as an instant, whatever its zone', () => {
        const other = replacement('r', 1, 1)
        const originalStart = toTimeZone(daily.start.add({ days: 1 }), 'Asia/Ho_Chi_Minh')
        expect(setup([daily, { ...other, originalStart }]).shown()).toHaveLength(3)
    })

    it('are ordinary events when their series is gone', () => {
        expect(setup([replacement('r', 1, 1)]).shown()).toEqual(['r'])
    })

    it('never leave two events with one id', () => {
        const id = 's@2026-09-13T09:00:00.000Z'
        const { store, shown } = setup([daily, { ...replacement(id, 2, 2) }])
        expect(new Set(shown()).size).toBe(3)
        const other = shown().find((item) => item !== id && item.startsWith(id))!
        expect(store.occurrence(other)?.start.day).toBe(13)
        expect(store.occurrence(id)).toBeUndefined()
    })

    it('are found by series, and occurrences by id', () => {
        const { store } = setup([daily, replacement('r', 1, 1)])
        expect(store.replacements('s').map(({ id }) => id)).toEqual(['r'])
        const found = store.occurrence('s@2026-09-14T09:00:00.000Z')
        expect(found?.seriesId).toBe('s')
        expect(found?.editable).toBeUndefined()
        for (const id of ['s@2026-09-13T09:00:00.000Z', 's@2026-09-20T09:00:00.000Z', 's@x', 'q']) {
            expect(store.occurrence(id)).toBeUndefined()
        }
    })
})

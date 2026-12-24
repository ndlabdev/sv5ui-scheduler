import { describe, expect, it } from 'vitest'
import { contextFor, event, week } from '../../../tests/fixtures/layout.js'
import type { SchedulerResource } from '../../types/event.types.js'
import type { GridColumn, PositionedEvent } from '../../types/layout.types.js'
import { columnIndexOf, resourceColumns } from './columns.js'
import { resourceLeaves } from './resources.js'
import { createPositionMemo } from './stable.js'
import { monthGridLayout, timeGridLayout } from './strategies.js'

const resource = (id: string, extra: Partial<SchedulerResource> = {}): SchedulerResource => ({
    id,
    title: id,
    ...extra
})
const range = week('2026-09-07')
const base = contextFor(range)
const [monday] = base.days
const day = { start: monday, end: monday.add({ days: 1 }) }
const names = (columns: readonly GridColumn[]) =>
    columns.map((column) => `${column.dayIndex}${column.resource?.id ?? '-'}`)
const paths = (resources: SchedulerResource[]) =>
    resourceLeaves(resources).map((leaf) =>
        [...leaf.parents, leaf.resource].map(({ id }) => id).join('/')
    )

function split(ids: string[], options: { days?: number; unassigned?: boolean } = {}) {
    const days = base.days.slice(0, options.days ?? 1)
    const leaves = resourceLeaves(ids.map((id) => resource(id)))
    const columns = resourceColumns({ days, leaves, unassigned: options.unassigned ?? true })
    return { ...base, days, columns, columnsPerRow: columns.length }
}

describe('resourceLeaves', () => {
    it('sorts by order and keeps the given order for the rest', () => {
        expect(
            paths([
                resource('d'),
                resource('b', { order: 2 }),
                resource('c'),
                resource('a', { order: 1 })
            ])
        ).toEqual(['a', 'b', 'd', 'c'])
    })

    it('sorts among siblings and names the parents, the outermost first', () => {
        expect(
            paths([
                resource('r2', { parentId: 'floor', order: 2 }),
                resource('r1', { parentId: 'floor', order: 1 }),
                resource('house', { order: 2 }),
                resource('floor', { parentId: 'house' }),
                resource('van', { order: 1 })
            ])
        ).toEqual(['van', 'house/floor/r1', 'house/floor/r2'])
    })

    it('treats an unknown parent as none', () => {
        expect(paths([resource('a', { parentId: 'gone' })])).toEqual(['a'])
    })

    it('ends on parents that point at each other, and keeps every one reachable', () => {
        expect(
            paths([
                resource('a', { parentId: 'b' }),
                resource('b', { parentId: 'a' }),
                resource('c')
            ])
        ).toEqual(['c', 'a/b'])
        expect(paths([resource('a', { parentId: 'a' })])).toEqual(['a'])
    })

    it('uses the first of two resources with one id', () => {
        expect(resourceLeaves([resource('a'), resource('a', { title: 'again' })])).toHaveLength(1)
    })
})

describe('resourceColumns', () => {
    it('keeps the days of a resource together and puts the unassigned ones last', () => {
        expect(names(split(['a', 'b'], { days: 2 }).columns)).toEqual([
            '0a',
            '1a',
            '0b',
            '1b',
            '0-',
            '1-'
        ])
    })
})

describe('layout by resource', () => {
    const place = (positions: PositionedEvent[]) =>
        positions.map((position) =>
            position.kind === 'span'
                ? [position.event.id, position.startColumn, position.endColumn, position.lane]
                : position.kind === 'time'
                  ? [position.event.id, position.columnIndex, position.columns]
                  : []
        )
    const nine = (id: string, resourceId?: string) =>
        event(id, '2026-09-07T09:00', '2026-09-07T10:00', { resourceId })
    const allDay = (id: string, end: string, resourceId?: string) =>
        event(id, '2026-09-07T00:00', `${end}T00:00`, { allDay: true, resourceId })

    it('solves overlaps in each column on its own', () => {
        const events = [nine('1', 'a'), nine('2', 'a'), nine('3', 'b'), nine('4'), nine('5', 'x')]
        expect(place(timeGridLayout.layout(events, day, split(['a', 'b'])))).toEqual([
            ['1', 0, 2],
            ['2', 0, 2],
            ['3', 1, 1],
            ['4', 2, 2],
            ['5', 2, 2]
        ])
    })

    it('leaves out events without a column', () => {
        const context = split(['a'], { unassigned: false })
        const events = [nine('1', 'a'), nine('2'), allDay('3', '2026-09-08')]
        expect(place(timeGridLayout.layout(events, day, context))).toEqual([['1', 0, 1]])
    })

    it('gives every resource its own part of the all-day row', () => {
        const events = [
            allDay('1', '2026-09-08', 'a'),
            allDay('2', '2026-09-08', 'b'),
            allDay('3', '2026-09-08', 'b')
        ]
        expect(place(timeGridLayout.layout(events, day, split(['a', 'b'])))).toEqual([
            ['1', 0, 1, 0],
            ['2', 1, 2, 0],
            ['3', 1, 2, 1]
        ])
    })

    it('spans the days of one resource only', () => {
        const context = split(['a', 'b'], { days: 3 })
        const events = [allDay('1', '2026-09-09', 'b')]
        expect(place(timeGridLayout.layout(events, range, context))).toEqual([['1', 3, 5, 0]])
    })

    it('does not split the month grid', () => {
        const [span] = monthGridLayout.layout([nine('1', 'b')], day, split(['a', 'b']))
        expect(span).toMatchObject({ startColumn: 0 })
    })

    it('does not reuse the placement of an event that changed its column', () => {
        const keep = createPositionMemo()
        const placed = nine('1', 'a')
        const first = keep(timeGridLayout.layout([placed], day, split(['a', 'b'])))
        const again = keep(timeGridLayout.layout([placed], day, split(['a', 'b'])))
        const reordered = keep(timeGridLayout.layout([placed], day, split(['b', 'a'])))
        expect(again[0]).toBe(first[0])
        expect(reordered[0]).toMatchObject({ columnIndex: 1 })
    })
})

describe('columnIndexOf', () => {
    const { columns } = split(['a', 'b'], { days: 2 })

    it.each([
        [{ dayIndex: 1, resourceId: 'b' }, 3],
        [{ dayIndex: 1, resourceId: null }, 5],
        [{ dayIndex: 1 }, 1],
        [{ dayIndex: 0, resourceId: 'gone' }, 4],
        [{ dayIndex: 7, resourceId: 'a' }, -1]
    ])('finds %j', (focus, index) => {
        expect(columnIndexOf(focus, columns)).toBe(index)
    })

    it('is the day while days are the columns', () => {
        expect(columnIndexOf({ dayIndex: 4, resourceId: 'a' }, undefined)).toBe(4)
    })
})

import { describe, expect, it } from 'vitest'
import type { SchedulerResource } from '../../types/event.types.js'
import { resourceNodes, resourceRows, rowIndexOf, rowResourceId } from './resources.js'

const resource = (id: string, parentId?: string): SchedulerResource => ({ id, title: id, parentId })
const tree = [
    resource('house'),
    resource('floor', 'house'),
    resource('a', 'floor'),
    resource('b', 'floor'),
    resource('van')
]
const rowsOf = (collapsed: string[] = [], unassigned = false) =>
    resourceRows({ nodes: resourceNodes(tree), collapsed: new Set(collapsed), unassigned })
const ids = (rows: ReturnType<typeof rowsOf>) => rows.map(rowResourceId)

describe('resourceRows', () => {
    it('gives every resource a row, parents first, with its depth', () => {
        const rows = rowsOf()
        expect(ids(rows)).toEqual(['house', 'floor', 'a', 'b', 'van'])
        expect(rows.map(({ parents }) => parents.length)).toEqual([0, 1, 2, 2, 0])
        expect(rows.map(({ hasChildren }) => hasChildren)).toEqual([
            true,
            true,
            false,
            false,
            false
        ])
    })

    it('hides everything below a collapsed resource and remembers what', () => {
        const rows = rowsOf(['house'])
        expect(ids(rows)).toEqual(['house', 'van'])
        expect(rows[0].hiddenIds).toEqual(['floor', 'a', 'b'])
    })

    it('credits the outermost collapsed resource when several are', () => {
        const rows = rowsOf(['house', 'floor'])
        expect(rows[0].hiddenIds).toEqual(['floor', 'a', 'b'])
    })

    it('ignores a collapsed id without children', () => {
        expect(ids(rowsOf(['van', 'gone']))).toEqual(['house', 'floor', 'a', 'b', 'van'])
    })

    it('adds the row without a resource last', () => {
        expect(ids(rowsOf([], true)).at(-1)).toBeNull()
    })
})

describe('rowIndexOf', () => {
    it('finds the row of a resource, or the one that hides it', () => {
        expect(rowIndexOf('b', rowsOf())).toBe(3)
        expect(rowIndexOf('b', rowsOf(['floor']))).toBe(1)
    })

    it('falls back to the row without a resource, then to the first', () => {
        expect(rowIndexOf('gone', rowsOf([], true))).toBe(5)
        expect(rowIndexOf('gone', rowsOf())).toBe(0)
        expect(rowIndexOf(undefined, rowsOf())).toBe(0)
    })
})

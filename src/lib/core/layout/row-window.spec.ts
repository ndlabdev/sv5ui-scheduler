import { describe, expect, it } from 'vitest'
import { rowAt, rowOffsets, rowsBetween } from './row-window.js'

const offsets = rowOffsets([40, 100, 40])

describe('row window', () => {
    it('adds the heights up, ending with the total', () => {
        expect(offsets).toEqual([0, 40, 140, 180])
        expect(rowOffsets([])).toEqual([0])
    })

    it('finds the row at a height, end-exclusive and clamped', () => {
        expect([-5, 0, 39, 40, 139, 140, 500].map((y) => rowAt(offsets, y))).toEqual([
            0, 0, 0, 1, 1, 2, 2
        ])
    })

    it('agrees with a linear search over many rows', () => {
        const heights = Array.from({ length: 500 }, (_, i) => 40 + (i % 7) * 13)
        const many = rowOffsets(heights)
        for (let y = 0; y < many[500]; y += 97) {
            const linear = many.findLastIndex((offset) => offset <= y)
            expect(rowAt(many, y)).toBe(linear)
        }
    })

    it('spans the rows two heights touch', () => {
        expect(rowsBetween(offsets, 50, 150)).toEqual({ first: 1, last: 2 })
        expect(rowsBetween([0], 0, 600)).toEqual({ first: 0, last: 0 })
    })
})

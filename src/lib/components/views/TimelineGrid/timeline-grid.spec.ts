import { describe, expect, it } from 'vitest'
import { at } from '../../../../tests/fixtures/layout.js'
import { rowOffsets } from '../../../core/layout/row-window.js'
import { createTimeScale } from '../../../core/time/scale.js'
import {
    closedBlocks,
    focusBlock,
    hourTicks,
    mountedRows,
    openingPart,
    printedTickStep
} from './timeline-grid.js'

const scale = createTimeScale({ slotMinutes: 60, startHour: 8, endHour: 18 })
const hours = { start: '09:00', end: '17:00', days: [1, 2, 3, 4, 5] as (1 | 2 | 3 | 4 | 5)[] }

describe('mountedRows', () => {
    const offsets = rowOffsets(Array.from({ length: 100 }, () => 50))
    const rows = (pinned: number[] = [], scrollTop = 2000) =>
        mountedRows({ offsets, scrollTop, height: 500, pinned })

    it('covers the view plus a margin on both sides', () => {
        const mounted = rows()
        expect([mounted[0], mounted.at(-1)]).toEqual([35, 54])
        expect(rows([], 0)[0]).toBe(0)
    })

    it('adds pinned rows once, in order, and skips those that are gone', () => {
        const mounted = rows([90, 3, 40, 100])
        expect([mounted[0], mounted[1], mounted.at(-1)]).toEqual([3, 35, 90])
        expect(new Set(mounted).size).toBe(mounted.length)
    })

    it('mounts every row while printing', () => {
        const input = { offsets, scrollTop: 2000, height: 500, pinned: [], printing: true }
        expect(mountedRows(input)).toHaveLength(100)
    })

    it('mounts nothing without rows', () => {
        expect(mountedRows({ offsets: [0], scrollTop: 0, height: 500, pinned: [0] })).toEqual([])
    })
})

describe('axis parts', () => {
    it('labels every hour, or every slot when slots are longer', () => {
        expect(hourTicks(scale, 'en-US', undefined).map(({ label }) => label)).toHaveLength(10)
        const wide = createTimeScale({ slotMinutes: 240 })
        const ticks = hourTicks(wide, 'en-US', undefined)
        expect(ticks.map(({ key }) => key)).toEqual([0, 4, 8, 12, 16, 20])
        expect(ticks[1].left).toBeCloseTo(4 / 24)
    })

    it('prints fewer hours the more days share the page, and none without room', () => {
        const whole = createTimeScale({ slotMinutes: 60 })
        expect([1, 7].map((days) => printedTickStep(whole, days))).toEqual([2, 12])
        const work = createTimeScale({ slotMinutes: 60, startHour: 7, endHour: 20 })
        const step = printedTickStep(work, 7)
        expect(hourTicks(work, 'en-US', undefined, step).map(({ key }) => key)).toEqual([7])
        expect(printedTickStep(work, 1)).toBe(1)
    })

    it('shades the closed hours of a day, and closed days entirely', () => {
        const blocks = (day: string, unit: 'slot' | 'day') =>
            closedBlocks({ day: at(`${day}T00:00`), scale, unit, hours, holidays: new Map() })
        expect(blocks('2026-09-09', 'slot').map(({ width }) => width.toFixed(2))).toEqual([
            '0.10',
            '0.10'
        ])
        expect(blocks('2026-09-12', 'slot')).toEqual([{ left: 0, width: 1 }])
        expect(blocks('2026-09-09', 'day')).toEqual([])
        expect(blocks('2026-09-12', 'day')).toEqual([{ left: 0, width: 1 }])
    })

    it('puts the focus ring on a slot or on a day', () => {
        const slot = focusBlock({ dayIndex: 1, minutes: 540, scale, dayCount: 2 })
        expect(slot.left).toBeCloseTo(0.55)
        expect(slot.width).toBeCloseTo(0.05)
        expect(focusBlock({ dayIndex: 1, minutes: null, scale, dayCount: 2 })).toEqual({
            left: 0.5,
            width: 0.5
        })
    })

    it('opens now, or at the opening hour of the first day', () => {
        const input = { positions: [], scale, dayCount: 2, hours }
        expect(openingPart({ ...input, now: 0.7, unit: 'slot' })).toBe(0.7)
        expect(openingPart({ ...input, now: null, unit: 'slot' })).toBeCloseTo(0.05)
        expect(openingPart({ ...input, now: null, unit: 'day' })).toBe(0)
    })
})

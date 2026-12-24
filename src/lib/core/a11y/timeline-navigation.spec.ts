import { describe, expect, it } from 'vitest'
import type { NavigationKey } from './grid-navigation.js'
import { navigateTimeline, type TimelineFocus, type TimelineShape } from './timeline-navigation.js'

const shape: TimelineShape = {
    days: 3,
    rows: 4,
    slotMinutes: 60,
    firstMinute: 480,
    minutesPerDay: 1080
}
const at = (dayIndex: number, minutes: number | null, rowIndex = 0): TimelineFocus => ({
    dayIndex,
    minutes,
    rowIndex
})
const go = (focus: TimelineFocus, key: NavigationKey, extra: Partial<TimelineShape> = {}) => {
    const { focus: next, step } = navigateTimeline(focus, key, { ...shape, ...extra })
    return [next.dayIndex, next.minutes, next.rowIndex, step]
}

describe('navigateTimeline', () => {
    it('moves along time and on to the next day at the last slot', () => {
        expect(go(at(0, 480), 'ArrowRight')).toEqual([0, 540, 0, 0])
        expect(go(at(0, 1020), 'ArrowRight')).toEqual([1, 480, 0, 0])
        expect(go(at(1, 480), 'ArrowLeft')).toEqual([0, 1020, 0, 0])
    })

    it('steps the range at both ends', () => {
        expect(go(at(2, 1020), 'ArrowRight')).toEqual([0, 480, 0, 1])
        expect(go(at(0, 480), 'ArrowLeft')).toEqual([2, 1020, 0, -1])
        expect(go(at(0, 480), 'PageDown')).toEqual([0, 480, 0, 1])
        expect(go(at(0, 480), 'PageUp')).toEqual([0, 480, 0, -1])
    })

    it('moves by days on whole days', () => {
        expect(go(at(0, null), 'ArrowRight')).toEqual([1, null, 0, 0])
        expect(go(at(2, null), 'ArrowRight')).toEqual([0, null, 0, 1])
        expect(go(at(1, null), 'Home')).toEqual([0, null, 0, 0])
        expect(go(at(1, null), 'End')).toEqual([2, null, 0, 0])
    })

    it('jumps to the ends of the day', () => {
        expect(go(at(1, 600), 'Home')).toEqual([1, 480, 0, 0])
        expect(go(at(1, 600), 'End')).toEqual([1, 1020, 0, 0])
    })

    it('moves between rows and stops at the first and the last', () => {
        expect(go(at(0, 480, 1), 'ArrowDown')).toEqual([0, 480, 2, 0])
        expect(go(at(0, 480, 3), 'ArrowDown')).toEqual([0, 480, 3, 0])
        expect(go(at(0, 480, 0), 'ArrowUp')).toEqual([0, 480, 0, 0])
    })

    it('follows the reading direction', () => {
        expect(go(at(0, 480), 'ArrowLeft', { rtl: true })).toEqual([0, 540, 0, 0])
    })
})

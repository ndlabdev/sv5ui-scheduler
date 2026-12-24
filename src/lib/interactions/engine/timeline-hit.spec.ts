import { describe, expect, it } from 'vitest'
import { at } from '../../../tests/fixtures/layout.js'
import { createTimeScale } from '../../core/time/scale.js'
import { iso } from '../../../tests/fixtures/dom.js'
import { forEvent, resolveTimelineHit, type TimelineRects } from './timeline-hit.js'

const days = [at('2026-09-07T00:00'), at('2026-09-08T00:00')]
const scale = createTimeScale({ slotMinutes: 60 })
const rects: TimelineRects = {
    clip: { left: 100, right: 1000, top: 50, bottom: 400 },
    axisLeft: -100,
    axisRight: 1340,
    rtl: false,
    wholeDays: false,
    rows: [
        { top: 20, bottom: 60, resourceId: 'a' },
        { top: 60, bottom: 160, resourceId: 'b' },
        { top: 160, bottom: 200, resourceId: null }
    ]
}
const hit = (clientX: number, clientY: number, extra: Partial<TimelineRects> = {}) =>
    resolveTimelineHit({ clientX, clientY, rects: { ...rects, ...extra }, days, scale })

describe('resolveTimelineHit', () => {
    it('reads the time along the axis and the resource from the row', () => {
        const target = hit(170, 100)!
        expect(iso(target.date)).toBe('2026-09-07T09:00')
        expect(target).toMatchObject({ dayIndex: 0, resourceId: 'b', allDay: false })
        expect(iso(hit(740, 170)!.date)).toBe('2026-09-08T04:00')
        expect(hit(740, 170)!.resourceId).toBeNull()
    })

    it('measures from the right in a right to left layout', () => {
        expect(iso(hit(800, 100, { rtl: true })!.date)).toBe('2026-09-07T18:00')
    })

    it('gives whole days where the view works in days', () => {
        const target = hit(740, 100, { wholeDays: true })!
        expect(target).toMatchObject({ dayIndex: 1, allDay: true, keepsTime: true })
        expect(iso(target.date)).toBe('2026-09-08T00:00')
    })

    it('misses under the fixed parts, outside the view and below the last row', () => {
        expect(hit(99, 100)).toBeNull()
        expect(hit(500, 49)).toBeNull()
        expect(hit(1000, 100)).toBeNull()
        expect(hit(500, 201)).toBeNull()
        expect(hit(500, 100, { rows: [] })).toBeNull()
    })
})

describe('forEvent', () => {
    const late = hit(615, 100)!

    it('turns the end of a day into that day for an all-day event', () => {
        expect(iso(late.date)).toBe('2026-09-08T00:00')
        const target = forEvent(late, { allDay: true }, { rows: [], days })
        expect(target).toMatchObject({ allDay: true, dayIndex: 0 })
        expect(iso(target.date)).toBe('2026-09-07T00:00')
    })

    it('leaves timed events and other views alone', () => {
        expect(forEvent(late, {}, { rows: [], days })).toBe(late)
        expect(forEvent(late, { allDay: true }, { days })).toBe(late)
    })
})

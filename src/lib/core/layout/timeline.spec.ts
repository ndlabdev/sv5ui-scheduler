import { describe, expect, it } from 'vitest'
import { at, contextFor, event, week } from '../../../tests/fixtures/layout.js'
import type { SchedulerEvent } from '../../types/event.types.js'
import type { LayoutContext, TimelinePosition } from '../../types/layout.types.js'
import { visibleDays } from '../time/hidden-days.js'
import { eachDay } from '../time/range.js'
import { createTimeScale } from '../time/scale.js'
import { resourceNodes, resourceRows } from './resources.js'
import { createPositionMemo } from './stable.js'
import { timelineDaysLayout, timelineLayout } from './strategies.js'
import { createTimelineAxis } from './timeline-axis.js'
import { busyBars, ghostLane } from './timeline.js'

interface Setup {
    ids?: string[]
    unassigned?: boolean
    collapsed?: string[]
    hidden?: (0 | 1 | 2 | 3 | 4 | 5 | 6)[]
    hours?: [number, number]
    monday?: string
}

const DAY = 1440
const tree = (ids: string[]) =>
    ids.map((path) => {
        const [id, parentId] = path.split('<')
        return { id, title: id, parentId }
    })

function setup({ ids = ['a', 'b'], unassigned = false, collapsed = [], ...rest }: Setup = {}) {
    const range = week(rest.monday ?? '2026-09-07')
    const [startHour, endHour] = rest.hours ?? [0, 24]
    const rows = resourceRows({
        nodes: resourceNodes(tree(ids)),
        collapsed: new Set(collapsed),
        unassigned
    })
    const context: LayoutContext = {
        ...contextFor(range),
        days: visibleDays(eachDay(range), rest.hidden ?? []),
        scale: createTimeScale({ slotMinutes: 60, startHour, endHour }),
        rows
    }
    const place = (events: SchedulerEvent[], layout = timelineLayout) =>
        layout.layout(events, range, context).filter((p) => p.kind === 'timeline')
    const axis = createTimelineAxis(context.days, context.scale, 'slot')
    const minutes = ({ left, width }: Pick<TimelinePosition, 'left' | 'width'>) => [
        Math.round(left * axis.length),
        Math.round((left + width) * axis.length)
    ]
    return { context, axis, rows, place, minutes }
}

const inRoom = (id: string, start: string, end: string, extra: Partial<SchedulerEvent> = {}) =>
    event(id, start, end, { resourceId: 'a', ...extra })
const flags = ({ continuesBefore, continuesAfter }: TimelinePosition) => [
    continuesBefore,
    continuesAfter
]

describe('placement along the axis', () => {
    it('puts an event at its clock time on its day', () => {
        const { place, minutes } = setup()
        const [placed] = place([inRoom('x', '2026-09-09T09:00', '2026-09-09T11:30')])
        expect(minutes(placed)).toEqual([2 * DAY + 540, 2 * DAY + 690])
        expect(placed).toMatchObject({ rowIndex: 0, resourceId: 'a', lane: 0 })
    })

    it('draws an event over midnight as one bar', () => {
        const { place, minutes } = setup()
        const placed = place([inRoom('x', '2026-09-07T22:00', '2026-09-09T02:00')])
        expect(placed).toHaveLength(1)
        expect(minutes(placed[0])).toEqual([1320, 2 * DAY + 120])
    })

    it('ends an event at midnight with its day', () => {
        const { place, minutes } = setup()
        const [placed] = place([inRoom('x', '2026-09-07T22:00', '2026-09-08T00:00')])
        expect(minutes(placed)).toEqual([1320, DAY])
        expect(flags(placed)).toEqual([false, false])
    })

    it('covers whole days with an all-day event', () => {
        const { place, minutes } = setup({ hours: [8, 18] })
        const [placed] = place([
            inRoom('x', '2026-09-08T00:00', '2026-09-10T00:00', { allDay: true })
        ])
        expect(minutes(placed)).toEqual([600, 1800])
        expect(flags(placed)).toEqual([false, false])
    })

    it('says on which side an event continues outside the range', () => {
        const { place, minutes } = setup()
        const [before, after] = place([
            inRoom('before', '2026-09-05T10:00', '2026-09-07T10:00'),
            inRoom('after', '2026-09-13T10:00', '2026-09-15T10:00')
        ])
        expect(flags(before)).toEqual([true, false])
        expect(minutes(before)).toEqual([0, 600])
        expect(flags(after)).toEqual([false, true])
        expect(minutes(after)).toEqual([6 * DAY + 600, 7 * DAY])
    })
})

describe('daylight saving time', () => {
    it.each([
        ['skips an hour', '2026-03-02', '2026-03-08'],
        ['repeats an hour', '2026-10-26', '2026-11-01']
    ])('keeps 09:00 under 09:00 on a day that %s', (_name, monday, sunday) => {
        const { place, minutes } = setup({ monday })
        const [placed] = place([inRoom('x', `${sunday}T09:00`, `${sunday}T10:00`)])
        expect(minutes(placed)).toEqual([6 * DAY + 540, 6 * DAY + 600])
    })

    it('still draws an event inside the repeated hour', () => {
        const { place, minutes, axis } = setup({ monday: '2026-10-26' })
        const start = at('2026-11-01T01:45')
        const placed = place([
            {
                ...inRoom('x', '2026-11-01T01:45', '2026-11-01T03:00'),
                end: start.add({ minutes: 30 })
            }
        ])
        expect(placed).toHaveLength(1)
        expect(minutes(placed[0])).toEqual([6 * DAY + 105, 6 * DAY + 105 + axis.shortest])
    })
})

describe('hidden days and hours', () => {
    it('closes the gap a hidden day leaves', () => {
        const { place, minutes } = setup({ hidden: [3] })
        const [thursday, across] = place([
            inRoom('thursday', '2026-09-10T09:00', '2026-09-10T10:00'),
            inRoom('across', '2026-09-08T12:00', '2026-09-10T12:00')
        ])
        expect(minutes(thursday)).toEqual([2 * DAY + 540, 2 * DAY + 600])
        expect(minutes(across)).toEqual([DAY + 720, 2 * DAY + 720])
    })

    it('leaves out an event that lies on hidden days, and cuts one that touches them', () => {
        const { place, minutes } = setup({ hidden: [6, 0] })
        const placed = place([
            inRoom('gone', '2026-09-12T09:00', '2026-09-13T10:00'),
            inRoom('cut', '2026-09-11T20:00', '2026-09-12T10:00')
        ])
        expect(placed.map((p) => p.event.id)).toEqual(['cut'])
        expect(minutes(placed[0])).toEqual([4 * DAY + 1200, 5 * DAY])
        expect(flags(placed[0])).toEqual([false, true])
    })

    it('draws only the visible hours of every day', () => {
        const { place, minutes, axis } = setup({ hours: [8, 18] })
        expect(axis.length).toBe(7 * 600)
        const placed = place([
            inRoom('inside', '2026-09-08T09:00', '2026-09-08T10:00'),
            inRoom('early', '2026-09-08T06:00', '2026-09-08T07:30'),
            inRoom('late', '2026-09-08T17:00', '2026-09-08T19:00')
        ])
        expect(placed.map((p) => p.event.id)).toEqual(['inside', 'late'])
        expect(minutes(placed[0])).toEqual([660, 720])
        expect(minutes(placed[1])).toEqual([1140, 1200])
        expect(flags(placed[1])).toEqual([false, true])
    })

    it('keeps whole days in the month timeline, whatever the hours', () => {
        const { place } = setup({ hours: [8, 18] })
        const [placed] = place(
            [inRoom('early', '2026-09-08T00:00', '2026-09-08T12:00')],
            timelineDaysLayout
        )
        expect(placed.left).toBeCloseTo(1 / 7)
        expect(placed.width).toBeCloseTo(0.5 / 7)
    })
})

describe('rows and lanes', () => {
    it('puts events that share time in lanes of their row only', () => {
        const { place } = setup()
        const lanes = place([
            inRoom('one', '2026-09-09T09:00', '2026-09-09T11:00'),
            inRoom('two', '2026-09-09T10:00', '2026-09-09T12:00'),
            inRoom('three', '2026-09-09T11:00', '2026-09-09T12:00'),
            inRoom('other', '2026-09-09T09:00', '2026-09-09T11:00', { resourceId: 'b' })
        ]).map((p) => [p.event.id, p.rowIndex, p.lane])
        expect(lanes).toEqual([
            ['one', 0, 0],
            ['two', 0, 1],
            ['three', 0, 0],
            ['other', 1, 0]
        ])
    })

    it('widens a very short event without covering its neighbour', () => {
        const { place } = setup()
        const [short, next] = place(
            [
                inRoom('short', '2026-09-09T09:00', '2026-09-09T09:15'),
                inRoom('next', '2026-09-09T10:00', '2026-09-09T22:00')
            ],
            timelineDaysLayout
        )
        expect(short.width).toBeGreaterThan(next.left - short.left)
        expect([short.lane, next.lane]).toEqual([0, 1])
    })

    it('keeps a widened event inside the axis', () => {
        const { place } = setup()
        const [last] = place(
            [inRoom('last', '2026-09-13T23:30', '2026-09-14T00:00')],
            timelineDaysLayout
        )
        expect(last.left + last.width).toBeCloseTo(1)
        expect(last.width).toBeGreaterThan(0.05)
    })

    it('puts unknown resources in the row without one, or leaves them out', () => {
        const lost = inRoom('lost', '2026-09-09T09:00', '2026-09-09T11:00', { resourceId: 'gone' })
        const [placed] = setup({ unassigned: true }).place([lost])
        expect(placed).toMatchObject({ rowIndex: 2, resourceId: null })
        expect(setup().place([lost])).toEqual([])
    })

    it('draws background events behind, in no lane', () => {
        const { place } = setup()
        const placed = place([
            inRoom('shade', '2026-09-09T08:00', '2026-09-09T12:00', { background: true }),
            inRoom('one', '2026-09-09T09:00', '2026-09-09T11:00')
        ])
        expect(placed.map((p) => p.lane)).toEqual([0, 0])
    })

    it('keeps the placements that did not change', () => {
        const { place } = setup()
        const keep = createPositionMemo()
        const one = inRoom('one', '2026-09-09T09:00', '2026-09-09T11:00')
        const two = inRoom('two', '2026-09-10T09:00', '2026-09-10T11:00')
        const first = keep(place([one, two]))
        const second = keep(place([one, { ...two, title: 'renamed' }]))
        expect(second[0]).toBe(first[0])
        expect(second[1]).not.toBe(first[1])
    })
})

describe('a collapsed resource', () => {
    const ids = ['floor', 'a<floor', 'b<floor', 'c']

    it('hides the events of its children and keeps its own', () => {
        const { place } = setup({ ids, collapsed: ['floor'], unassigned: true })
        const placed = place([
            inRoom('child', '2026-09-09T09:00', '2026-09-09T11:00'),
            inRoom('own', '2026-09-09T09:00', '2026-09-09T11:00', { resourceId: 'floor' })
        ])
        expect(placed.map((p) => [p.event.id, p.rowIndex])).toEqual([['own', 0]])
    })

    it('merges their busy time into as few bars as possible', () => {
        const { rows, axis, minutes } = setup({ ids, collapsed: ['floor'] })
        const bars = busyBars(
            [
                inRoom('1', '2026-09-07T09:00', '2026-09-07T11:00'),
                inRoom('2', '2026-09-07T10:00', '2026-09-07T12:00', { resourceId: 'b' }),
                inRoom('3', '2026-09-07T12:00', '2026-09-07T13:00'),
                inRoom('4', '2026-09-07T15:00', '2026-09-07T16:00'),
                inRoom('5', '2026-09-07T20:00', '2026-09-07T21:00', { background: true }),
                inRoom('6', '2026-09-07T20:00', '2026-09-07T21:00', { resourceId: 'c' })
            ],
            rows,
            axis
        )
        expect([...bars.keys()]).toEqual([0])
        expect(bars.get(0)!.map(minutes)).toEqual([
            [540, 780],
            [900, 960]
        ])
    })
})

describe('ghostLane', () => {
    const { place } = setup()
    const row = place([
        inRoom('one', '2026-09-09T09:00', '2026-09-09T11:00'),
        inRoom('two', '2026-09-09T10:00', '2026-09-09T12:00')
    ])
    const ghost = (id: string, start: string, end: string) =>
        place([inRoom(id, `2026-09-09T${start}`, `2026-09-09T${end}`)])[0]

    it('keeps the lane of the dragged event while it is free', () => {
        expect(ghostLane(ghost('two', '10:00', '11:00'), row)).toBe(1)
        expect(ghostLane(ghost('two', '15:00', '16:00'), row)).toBe(1)
    })

    it('takes the first lane free at that time for any other', () => {
        expect(ghostLane(ghost('new', '10:00', '11:00'), row)).toBe(2)
        expect(ghostLane(ghost('new', '11:00', '12:00'), row)).toBe(0)
    })
})

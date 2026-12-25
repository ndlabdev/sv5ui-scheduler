import { parseZonedDateTime } from '@internationalized/date'
import { describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-svelte'
import type { SchedulerProps } from '../../lib/components/Scheduler/scheduler.types.js'
import type { SchedulerResource } from '../../lib/types/event.types.js'
import type { Mutation } from '../../lib/types/mutation.types.js'
import { Scheduler } from '../../lib/index.js'
import CreatePanelScheduler from '../fixtures/CreatePanelScheduler.svelte'
import DragSourceScheduler from '../fixtures/DragSourceScheduler.svelte'
import TimelineScheduler from '../fixtures/TimelineScheduler.svelte'
import {
    SCROLL_TEST_TIMEOUT,
    SCROLL_TIMEOUT,
    ZONE,
    anchor,
    centre,
    drag,
    frame,
    input,
    iso,
    pointer,
    press,
    settle,
    type Point,
    wait
} from '../fixtures/dom.js'

const DAY = '2026-09-09'
const DAY_MINUTES = 1440
const rooms: SchedulerResource[] = [
    { id: 'b', title: 'Room B', order: 2 },
    { id: 'a', title: 'Room A', order: 1 },
    { id: 'c', title: 'Room C', order: 3 }
]
const floors: SchedulerResource[] = [
    { id: 'floor', title: 'Floor 1' },
    { id: 'a', title: 'Room A', parentId: 'floor' },
    { id: 'b', title: 'Room B', parentId: 'floor' },
    { id: 'van', title: 'Van' }
]
const crew = (count: number): SchedulerResource[] =>
    Array.from({ length: count }, (_, i) => ({ id: `r${i}`, title: `Person ${i}` }))
const review = input('review', `${DAY}T09:00`, `${DAY}T11:00`, { resourceId: 'a' })
const lost = input('lost', `${DAY}T09:00`, `${DAY}T11:00`, { resourceId: 'gone' })
const trip = input('trip', DAY, '2026-09-10', { allDay: true, resourceId: 'b' })

const body = (container: Element) => container.querySelector<HTMLElement>('[data-sch-timeline]')!
const viewportOf = (container: Element) =>
    container.querySelector<HTMLElement>('[data-sch-scroll-x]')!
const rowOf = (container: Element, id: string | null) =>
    container.querySelector<HTMLElement>(
        `[data-sch-row]${id === null ? '[data-sch-unassigned]' : `[data-sch-resource="${id}"]`}`
    )!
const eventOf = (container: Element, id: string) =>
    container.querySelector<HTMLElement>(`[data-sch-event="${id}"]`)!

function point(container: Element, id: string | null, time: string, hours = [0, 24]): Point {
    const [day, clock] = time.split('T')
    const [hour, minute] = clock.split(':').map(Number)
    const cell = container.querySelector(`[data-sch-timeline-axis] [data-sch-day="${day}"]`)!
    const box = cell.getBoundingClientRect()
    const rtl = getComputedStyle(cell).direction === 'rtl'
    const part = (hour * 60 + minute - hours[0] * 60) / ((hours[1] - hours[0]) * 60)
    const row = rowOf(container, id).getBoundingClientRect()
    return {
        clientX: rtl ? box.right - part * box.width - 1 : box.left + part * box.width + 1,
        clientY: row.top + 12
    }
}

async function open(props: Partial<SchedulerProps> = {}, width = 1500) {
    const onMutate = vi.fn()
    const screen = render(Scheduler, {
        props: {
            timeZone: ZONE,
            date: anchor,
            view: 'timeline-day',
            resources: rooms,
            events: [review],
            height: 600,
            onMutate,
            ...props
        }
    })
    const { container } = screen
    container.style.width = `${width}px`
    await wait(80)
    return {
        container,
        onMutate,
        viewport: viewportOf(container),
        row: (id: string | null) => rowOf(container, id),
        event: (id: string) => eventOf(container, id),
        at: (id: string | null, time: string, day = DAY) => point(container, id, `${day}T${time}`),
        saved: () => onMutate.mock.calls.map(([mutation]) => mutation as Mutation),
        said: () => container.querySelector('.sr-only[aria-live]')!.textContent,
        rows: () =>
            [...container.querySelectorAll('[data-sch-row]')].map((node) =>
                node.querySelector('[role="rowheader"]')!.textContent!.trim()
            ),
        keys: async (...names: string[]) => {
            for (const name of names) {
                press(body(container), name)
                await settle()
            }
        },
        update: async (changes: Partial<SchedulerProps>) => {
            await screen.rerender(changes)
            await settle()
        }
    }
}

const summary = ({ kind, after }: Mutation) => [
    kind,
    after!.resourceId,
    iso(after!.start),
    iso(after!.end)
]
const inside = (inner: Element, outer: Element) => {
    const a = inner.getBoundingClientRect()
    const b = outer.getBoundingClientRect()
    return a.top >= b.top - 1 && a.bottom <= b.bottom + 1
}
const edgeOf = (element: Element, side: 'left' | 'right'): Point => {
    const box = element.getBoundingClientRect()
    return {
        clientX: side === 'left' ? box.left + 2 : box.right - 2,
        clientY: box.top + box.height / 2
    }
}
const weekly = { view: 'timeline-week', timelineSlotMinutes: 240 }
const WEEK_WIDTH = 2400
const later = {
    ...weekly,
    date: anchor.add({ days: 7 }),
    events: [input('review', '2026-09-16T08:00', '2026-09-16T16:00', { resourceId: 'r0' })],
    resources: [{ id: 'r0', title: 'Person 0' }]
}

async function carry(target: HTMLElement, from: Point, stops: (() => Point)[]) {
    target.dispatchEvent(pointer('pointerdown', from))
    for (const stop of stops) {
        target.dispatchEvent(pointer('pointermove', stop()))
        await frame()
    }
    target.dispatchEvent(pointer('pointerup', stops[stops.length - 1]()))
    await settle()
}

describe('rows', () => {
    it('draws one row per resource in order, and each event in its own', async () => {
        const { rows, event, row } = await open({ events: [review, trip] })
        expect(rows()).toEqual(['Room A', 'Room B', 'Room C'])
        expect(inside(event('review'), row('a'))).toBe(true)
        expect(inside(event('trip'), row('b'))).toBe(true)
    })

    it('puts an event under its time', async () => {
        const { event, at } = await open()
        const box = event('review').getBoundingClientRect()
        expect(box.left).toBeCloseTo(at('a', '09:00').clientX - 1, 0)
        expect(box.right).toBeCloseTo(at('a', '11:00').clientX - 1, 0)
    })

    it('grows a row with the events that share its time', async () => {
        const { row, event } = await open({
            events: [review, input('second', `${DAY}T10:00`, `${DAY}T12:00`, { resourceId: 'a' })]
        })
        const heights = ['a', 'b'].map((id) => row(id).offsetHeight)
        expect(heights[0]).toBeGreaterThan(heights[1])
        const [first, second] = ['review', 'second'].map((id) => event(id).getBoundingClientRect())
        expect(second.top).toBeGreaterThanOrEqual(first.bottom)
        expect(row('b').getBoundingClientRect().top).toBeCloseTo(
            row('a').getBoundingClientRect().bottom,
            0
        )
    })

    it('adds a row for events that fit none, only while there are any', async () => {
        const { rows, event, row, update } = await open({ events: [review, lost] })
        expect(rows()).toEqual(['Room A', 'Room B', 'Room C', 'Unassigned'])
        expect(inside(event('lost'), row(null))).toBe(true)
        await update({ unassigned: false })
        expect(rows()).toHaveLength(3)
        expect(event('lost')).toBeNull()
    })

    it('shows one row without a resource while there are none', async () => {
        const { rows, event } = await open({ resources: [] })
        expect(rows()).toEqual(['Unassigned'])
        expect(event('review')).not.toBeNull()
    })

    it('is offered by the switcher only with resources', async () => {
        const offered = async (props: Partial<SchedulerProps>) => {
            const { container } = await open({ view: 'week', ...props })
            const options = [...container.querySelectorAll('[role="tab"]')]
            return options.map((node) => node.textContent!.trim())
        }
        const names = ['Timeline day', 'Timeline week', 'Timeline month']
        expect(await offered({})).toEqual(expect.arrayContaining(names))
        const without = await offered({ resources: undefined })
        expect(without.filter((name) => names.includes(name))).toEqual([])
    })

    it('stretches over a wide view and scrolls in a narrow one', async () => {
        const wide = await open({}, 2000)
        expect(wide.viewport.scrollWidth).toBe(wide.viewport.clientWidth)
        const narrow = await open({}, 800)
        expect(narrow.viewport.clientWidth).toBeLessThanOrEqual(800)
        expect(narrow.viewport.scrollWidth).toBeGreaterThan(1200)
    })
})

describe('a tree of resources', () => {
    const booked = [
        review,
        input('call', `${DAY}T10:00`, `${DAY}T12:00`, { resourceId: 'b' }),
        input('late', `${DAY}T15:00`, `${DAY}T16:00`, { resourceId: 'b' })
    ]
    const bars = (container: Element) => [
        ...container.querySelectorAll<HTMLElement>('[data-sch-busy-bar]')
    ]

    it('collapses a resource into one row with its busy time', async () => {
        const { container, rows, at, event } = await open({ resources: floors, events: booked })
        expect(rows()).toEqual(['Floor 1', 'Room A', 'Room B', 'Van'])
        container.querySelector<HTMLElement>('[data-sch-row] button[aria-expanded]')!.click()
        await settle()
        expect(rows()).toEqual(['Floor 1', 'Van'])
        expect(event('review')).toBeNull()
        const [first, second] = bars(container).map((bar) => bar.getBoundingClientRect())
        expect(bars(container)).toHaveLength(2)
        expect(first.left).toBeCloseTo(at('floor', '09:00').clientX - 1, 0)
        expect(first.right).toBeCloseTo(at('floor', '12:00').clientX - 1, 0)
        expect(second.left).toBeCloseTo(at('floor', '15:00').clientX - 1, 0)
    })

    it('does not let a busy bar be moved', async () => {
        const { container, saved, at } = await open({
            resources: floors,
            events: booked,
            collapsedResources: ['floor'],
            creatable: false
        })
        await drag(body(container), at('floor', '09:30'), at('van', '09:30'))
        expect(saved()).toEqual([])
    })

    it('lets a resource with children hold events of its own', async () => {
        const own = input('own', `${DAY}T09:00`, `${DAY}T10:00`, { resourceId: 'floor' })
        const { container, event, row, at, saved } = await open({
            resources: floors,
            events: [...booked, own],
            collapsedResources: ['floor']
        })
        expect(inside(event('own'), row('floor'))).toBe(true)
        const bar = bars(container)[0].getBoundingClientRect()
        expect(event('own').getBoundingClientRect().top).toBeGreaterThanOrEqual(bar.bottom)
        await drag(event('own'), at('floor', '09:30'), at('van', '09:30'))
        expect(saved().map(summary)).toEqual([['move', 'van', `${DAY}T09:00`, `${DAY}T10:00`]])
    })

    it('binds the collapsed ids and hands them to the label snippet', async () => {
        const { container, component } = render(TimelineScheduler, {
            props: {
                timeZone: ZONE,
                date: anchor,
                view: 'timeline-day',
                resources: floors,
                events: booked,
                height: 600
            }
        })
        await settle()
        const labels = () =>
            [...container.querySelectorAll('[data-probe-label]')].map((node) =>
                node.textContent!.trim()
            )
        expect(labels()).toEqual([
            'Floor 1:0:true',
            'Room A:1:undefined',
            'Room B:1:undefined',
            'Van:0:undefined'
        ])
        container.querySelector<HTMLElement>('[data-probe-label="floor"]')!.click()
        await settle()
        expect(component.getCollapsed()).toEqual(['floor'])
        expect(labels()).toEqual(['Floor 1:0:false', 'Van:0:undefined'])
        component.collapse([])
        await settle()
        expect(labels()).toHaveLength(4)
    })
})

describe('dragging', () => {
    it('moves an event in time', async () => {
        const { event, at, saved } = await open()
        await drag(event('review'), at('a', '10:00'), at('a', '13:00'))
        expect(saved().map(summary)).toEqual([['move', 'a', `${DAY}T12:00`, `${DAY}T14:00`]])
    })

    it('moves an event to another resource', async () => {
        const { event, at, saved, said, row } = await open()
        await drag(event('review'), at('a', '10:00'), at('c', '10:00'))
        expect(saved().map(summary)).toEqual([['move', 'c', `${DAY}T09:00`, `${DAY}T11:00`]])
        expect(inside(event('review'), row('c'))).toBe(true)
        expect(said()).toContain('Room C')
    })

    it('moves an event to another day, over the end of a day too', async () => {
        const { event, at, saved } = await open(weekly, WEEK_WIDTH)
        await drag(event('review'), at('a', '10:00'), at('b', '22:00', '2026-09-11'))
        expect(summary(saved()[0])).toEqual(['move', 'b', '2026-09-11T20:00', '2026-09-11T22:00'])
    })

    it.each([
        ['right', '14:00', [`${DAY}T09:00`, `${DAY}T14:00`]],
        ['left', '07:00', [`${DAY}T07:00`, `${DAY}T11:00`]]
    ] as const)('resizes from the %s edge and stays in its row', async (side, to, times) => {
        const { event, at, saved } = await open()
        await drag(event('review'), edgeOf(event('review'), side), at('c', to))
        expect(saved().map(summary)).toEqual([['resize', 'a', ...times]])
    })

    it('creates in the row where the drag started', async () => {
        const { container, at, saved } = await open({ events: [] })
        await drag(body(container), at('b', '10:00'), at('c', '13:00'))
        expect(saved().map(summary)).toEqual([['create', 'b', `${DAY}T10:00`, `${DAY}T13:00`]])
    })

    it('reports the row of a picked slot', async () => {
        const onSelectSlot = vi.fn()
        const { container, at } = await open({ events: [], onSelectSlot })
        body(container).dispatchEvent(pointer('pointerdown', at('b', '10:00')))
        body(container).dispatchEvent(pointer('pointerup', at('b', '10:00')))
        const [selection] = onSelectSlot.mock.calls[0]
        expect(selection).toMatchObject({ resourceId: 'b', allDay: false })
        expect([iso(selection.start), iso(selection.end)]).toEqual([`${DAY}T10:00`, `${DAY}T11:00`])
    })

    it('keeps an all-day event all-day and moves it by days', async () => {
        const { event, at, saved } = await open({ ...weekly, events: [trip] }, WEEK_WIDTH)
        await drag(event('trip'), at('b', '12:00'), at('c', '23:30', '2026-09-11'))
        expect(saved()[0].after).toMatchObject({ allDay: true, resourceId: 'c' })
        expect(summary(saved()[0]).slice(2)).toEqual(['2026-09-11T00:00', '2026-09-12T00:00'])
    })

    it('resizes an all-day event by days', async () => {
        const { event, at, saved } = await open({ ...weekly, events: [trip] }, WEEK_WIDTH)
        await drag(event('trip'), edgeOf(event('trip'), 'right'), at('b', '13:00', '2026-09-11'))
        expect(saved()[0].after!.allDay).toBe(true)
        expect(summary(saved()[0]).slice(2)).toEqual([`${DAY}T00:00`, '2026-09-12T00:00'])
    })

    it('does not resize an event on the side it continues', async () => {
        const long = input('long', '2026-09-08T12:00', '2026-09-10T12:00', { resourceId: 'a' })
        const { event, at, saved } = await open({ events: [long], view: 'timeline-day' })
        await drag(event('long'), edgeOf(event('long'), 'left'), at('a', '06:00'))
        expect(saved().map(({ kind }) => kind)).toEqual(['move'])
    })

    it('shows the ghost in a lane of its own while the time is taken', async () => {
        const booked = input('booked', `${DAY}T09:00`, `${DAY}T11:00`, { resourceId: 'b' })
        const { container, event, at, row } = await open({ events: [review, booked] })
        const before = row('b').offsetHeight
        const target = event('review')
        target.dispatchEvent(pointer('pointerdown', at('a', '10:00')))
        for (const time of ['10:10', '10:20']) {
            target.dispatchEvent(pointer('pointermove', at('b', time)))
            await frame()
        }
        const ghost = container.querySelector('[data-sch-ghost]')!.getBoundingClientRect()
        expect(row('b').offsetHeight).toBeGreaterThan(before)
        expect(ghost.top).toBeGreaterThanOrEqual(event('booked').getBoundingClientRect().bottom)
        target.dispatchEvent(pointer('pointercancel', at('b', '10:00')))
        await settle()
        expect(row('b').offsetHeight).toBe(before)
    })

    it('blocks an overlap only within a resource', async () => {
        const booked = input('booked', `${DAY}T09:00`, `${DAY}T10:00`, { resourceId: 'b' })
        const { event, at, saved } = await open({ events: [review, booked], allowOverlap: false })
        await drag(event('review'), at('a', '10:00'), at('b', '10:00'))
        expect(saved()).toEqual([])
        await carry(event('review'), at('a', '10:00'), [
            () => at('b', '10:00'),
            () => at('c', '10:00')
        ])
        expect(saved().map(summary)).toEqual([['move', 'c', `${DAY}T09:00`, `${DAY}T11:00`]])
    })

    it('keeps the row under the pointer while crossing busy rows', async () => {
        const resources = crew(8)
        const events = resources
            .filter((_, index) => index % 2 === 0)
            .map(({ id }) => input(id, `${DAY}T09:00`, `${DAY}T11:00`, { resourceId: id }))
        const { container, event, at, saved } = await open({ resources, events })
        const under = ({ clientY }: Point) =>
            [...container.querySelectorAll<HTMLElement>('[data-sch-row]')].find((node) => {
                const box = node.getBoundingClientRect()
                return clientY >= box.top && clientY < box.bottom
            })
        const target = event('r0')
        target.dispatchEvent(pointer('pointerdown', at('r0', '10:00')))
        let to = at('r0', '10:00')
        for (let i = 0; i < 12; i++) {
            to = { ...to, clientY: to.clientY + 32 }
            target.dispatchEvent(pointer('pointermove', to))
            await frame()
            const row = under(to)!
            const ghost = container.querySelector('[data-sch-ghost]')!
            ghost.getAnimations().forEach((animation) => animation.finish())
            expect(inside(ghost, row)).toBe(true)
        }
        const last = under(to)!.dataset.schResource
        target.dispatchEvent(pointer('pointerup', to))
        await settle()
        expect(saved()[0].after!.resourceId).toBe(last)
    })

    it('moves an event after a hold by touch', async () => {
        const { event, at, saved } = await open()
        const target = event('review')
        const touch = (type: string, to: Point) => target.dispatchEvent(pointer(type, to, 'touch'))
        touch('pointerdown', at('a', '10:00'))
        await wait(350)
        touch('pointermove', at('b', '11:00'))
        await frame()
        touch('pointermove', at('b', '12:00'))
        touch('pointerup', at('b', '12:00'))
        await settle()
        expect(saved().map(summary)).toEqual([['move', 'b', `${DAY}T11:00`, `${DAY}T13:00`]])
    })
})

describe('the month', () => {
    const monthly = { view: 'timeline-month' }
    const shift = input('shift', `${DAY}T09:00`, `${DAY}T17:00`, { resourceId: 'a' })

    it('draws every day of the month and no other', async () => {
        const { container } = await open(monthly, 1800)
        const days = [
            ...container.querySelectorAll<HTMLElement>('[data-sch-timeline-axis] > [data-sch-day]')
        ].map((node) => node.dataset.schDay)
        expect(days).toHaveLength(30)
        expect([days[0], days[29]]).toEqual(['2026-09-01', '2026-09-30'])
    })

    it('moves by whole days and keeps the clock time', async () => {
        const { event, at, saved } = await open({ ...monthly, events: [shift] }, 1800)
        await drag(event('shift'), centre(event('shift')), at('c', '03:00', '2026-09-15'))
        expect(saved().map(summary)).toEqual([
            ['move', 'c', '2026-09-15T09:00', '2026-09-15T17:00']
        ])
    })

    it('creates whole days', async () => {
        const { container, at, saved } = await open({ ...monthly, events: [] }, 1800)
        await drag(body(container), at('b', '12:00'), at('b', '12:00', '2026-09-11'))
        expect(saved()[0].after).toMatchObject({ allDay: true, resourceId: 'b' })
        expect(summary(saved()[0]).slice(2)).toEqual([`${DAY}T00:00`, '2026-09-12T00:00'])
    })

    it('keeps very short events readable without covering their neighbours', async () => {
        const events = ['09:00', '10:00', '11:00', '12:00'].map((time, i) =>
            input(`e${i}`, `${DAY}T${time}`, `${DAY}T${time.replace(':00', ':15')}`, {
                resourceId: 'a'
            })
        )
        const { event } = await open({ ...monthly, events }, 1000)
        const boxes = events.map(({ id }) => event(id).getBoundingClientRect())
        for (const box of boxes) expect(box.width).toBeGreaterThanOrEqual(19)
        for (const [i, a] of boxes.entries()) {
            for (const b of boxes.slice(i + 1)) {
                const apart = a.bottom <= b.top || b.bottom <= a.top
                expect(apart || a.right <= b.left + 1 || b.right <= a.left + 1).toBe(true)
            }
        }
    })

    it('ignores the visible hours, so no event is lost', async () => {
        const night = input('night', `${DAY}T21:00`, `${DAY}T23:00`, { resourceId: 'a' })
        const { event } = await open({
            ...monthly,
            events: [night],
            dayStartHour: 8,
            dayEndHour: 18
        })
        expect(event('night')).not.toBeNull()
    })
})

describe('hidden time and time zones', () => {
    it('leaves out hidden days and drops across the gap', async () => {
        const { container, event, at, saved } = await open(
            { ...weekly, hiddenDays: [4, 5] },
            WEEK_WIDTH
        )
        expect(container.querySelectorAll('[data-sch-timeline-axis] > *')).toHaveLength(5)
        await drag(event('review'), at('a', '10:00'), at('a', '10:00', '2026-09-12'))
        expect(summary(saved()[0]).slice(2)).toEqual(['2026-09-12T08:00', '2026-09-12T10:00'])
    })

    it('draws the visible hours of every day', async () => {
        const { container, event, saved } = await open({ dayStartHour: 8, dayEndHour: 18 })
        const to = (id: string, time: string) => point(container, id, `${DAY}T${time}`, [8, 18])
        expect(event('review').getBoundingClientRect().left).toBeCloseTo(
            to('a', '09:00').clientX - 1,
            0
        )
        await drag(event('review'), to('a', '10:00'), to('a', '16:00'))
        expect(saved().map(summary)).toEqual([['move', 'a', `${DAY}T15:00`, `${DAY}T17:00`]])
    })

    it.each([
        ['2026-03-08', 'skips an hour'],
        ['2026-11-01', 'repeats an hour']
    ])('drops on the clock time of a day that changes it: %s', async (day) => {
        const { container, event, saved } = await open({
            timeZone: 'America/New_York',
            date: parseZonedDateTime(`${day}T12:00[America/New_York]`),
            events: [input('shift', `${day}T09:00`, `${day}T10:00`, { resourceId: 'a' })]
        })
        const to = (id: string, time: string) => point(container, id, `${day}T${time}`)
        expect(event('shift').getBoundingClientRect().left).toBeCloseTo(
            to('a', '09:00').clientX - 1,
            0
        )
        await drag(event('shift'), to('a', '09:30'), to('b', '15:30'))
        expect(saved().map(summary)).toEqual([['move', 'b', `${day}T15:00`, `${day}T16:00`]])
    })
})

describe('right to left', () => {
    it('runs time from the right and drops where the pointer is', async () => {
        const { event, at, saved, row } = await open({ dir: 'rtl' })
        const label = row('a').querySelector('[role="rowheader"]')!.getBoundingClientRect()
        expect(label.right).toBeCloseTo(row('a').getBoundingClientRect().right, 0)
        expect(event('review').getBoundingClientRect().right).toBeCloseTo(
            at('a', '09:00').clientX + 1,
            0
        )
        await drag(event('review'), at('a', '10:00'), at('b', '14:00'))
        expect(saved().map(summary)).toEqual([['move', 'b', `${DAY}T13:00`, `${DAY}T15:00`]])
    })

    it('resizes the start on the right', async () => {
        const { event, at, saved } = await open({ dir: 'rtl' })
        await drag(event('review'), edgeOf(event('review'), 'right'), at('a', '07:00'))
        expect(saved().map(summary)).toEqual([['resize', 'a', `${DAY}T07:00`, `${DAY}T11:00`]])
    })

    it.each(['ltr', 'rtl'] as const)('opens at the first event: %s', async (dir) => {
        const { event, viewport } = await open({ ...later, dir }, 700)
        const box = event('review').getBoundingClientRect()
        const seen = viewport.getBoundingClientRect()
        expect(box.left).toBeGreaterThanOrEqual(seen.left)
        expect(box.right).toBeLessThanOrEqual(seen.right)
    })
})

describe('fixed parts', () => {
    it.each(['ltr', 'rtl'] as const)('stay in place while scrolling both ways: %s', async (dir) => {
        const { container, viewport } = await open({ ...weekly, resources: crew(60), dir }, 700)
        viewport.scrollTop = 900
        viewport.scrollLeft = dir === 'rtl' ? -600 : 600
        await settle()
        const seen = viewport.getBoundingClientRect()
        const head = container.querySelector('[data-sch-pinned-top]')!.getBoundingClientRect()
        const label = container.querySelector('[role="rowheader"]')!.getBoundingClientRect()
        expect(head.top).toBeCloseTo(seen.top, 0)
        if (dir === 'rtl') expect(label.right).toBeCloseTo(seen.right, 0)
        else expect(label.left).toBeCloseTo(seen.left, 0)
        const days = (part: string) =>
            [...container.querySelectorAll(`${part} [data-sch-day]`)].map((node) =>
                Math.round(node.getBoundingClientRect().left)
            )
        expect(days('[data-sch-pinned-top]')).toEqual(days('[data-sch-timeline-axis]'))
    })
})

describe('many rows', () => {
    const mounted = (container: Element) => container.querySelectorAll('[data-sch-row]').length
    const booked = [input('x', `${DAY}T09:00`, `${DAY}T11:00`, { resourceId: 'r0' })]

    it('mounts rows for the height of the view, not for the resources', async () => {
        const few = await open({ resources: crew(100), events: booked })
        const many = await open({ resources: crew(1000), events: booked })
        expect(mounted(many.container)).toBe(mounted(few.container))
        expect(mounted(many.container)).toBeLessThan(25)
        const tall = await open({ resources: crew(1000), events: booked, height: 1200 })
        expect(mounted(tall.container)).toBeGreaterThan(mounted(many.container))
        expect(body(many.container).getAttribute('aria-rowcount')).toBe('1000')
    })

    it('mounts the rows scrolled to', async () => {
        const { container, viewport, row } = await open({ resources: crew(200), events: booked })
        viewport.scrollTop = 4000
        await settle()
        expect(row('r0')).toBeNull()
        const seen = viewport.getBoundingClientRect()
        const middle = document.elementFromPoint(seen.left + 40, seen.top + seen.height / 2)!
        const index = Number(middle.closest<HTMLElement>('[data-sch-row]')!.dataset.schRow)
        expect(index).toBeGreaterThan(80)
        expect(row(`r${index}`).getAttribute('aria-rowindex')).toBe(String(index + 1))
        expect(mounted(container)).toBeLessThan(25)
    })

    it(
        'keeps a dragged event mounted and scrolls at the bottom edge',
        async () => {
            const { event, at, viewport, saved } = await open({
                resources: crew(200),
                events: booked,
                height: 500
            })
            const target = event('x')
            const seen = viewport.getBoundingClientRect()
            const edge = { clientX: at('r0', '10:00').clientX, clientY: seen.bottom - 6 }
            target.dispatchEvent(pointer('pointerdown', at('r0', '10:00')))
            target.dispatchEvent(pointer('pointermove', edge))
            await expect
                .poll(() => viewport.scrollTop, { timeout: SCROLL_TIMEOUT })
                .toBeGreaterThan(900)
            expect(target.isConnected).toBe(true)
            target.dispatchEvent(pointer('pointermove', edge))
            await frame()
            target.dispatchEvent(pointer('pointerup', edge))
            await settle()
            expect(saved()).toHaveLength(1)
            expect(Number(saved()[0].after!.resourceId!.slice(1))).toBeGreaterThan(20)
        },
        SCROLL_TEST_TIMEOUT
    )

    it(
        'scrolls sideways while an event is held at the end',
        async () => {
            const { event, viewport, saved } = await open({ ...later, resources: crew(3) }, 700)
            const target = event('review')
            const from = centre(target)
            const before = viewport.scrollLeft
            const edge = { ...from, clientX: viewport.getBoundingClientRect().right - 6 }
            target.dispatchEvent(pointer('pointerdown', from))
            target.dispatchEvent(pointer('pointermove', edge))
            await expect
                .poll(() => viewport.scrollLeft, { timeout: SCROLL_TIMEOUT })
                .toBeGreaterThan(before + 300)
            target.dispatchEvent(pointer('pointermove', edge))
            target.dispatchEvent(pointer('pointerup', edge))
            await settle()
            expect(saved()[0].after!.start.day).toBeGreaterThan(17)
        },
        SCROLL_TEST_TIMEOUT
    )

    it('keeps a focused chip while its row scrolls away', async () => {
        const { event, viewport } = await open({ resources: crew(200), events: booked })
        const chip = event('x').querySelector('button')!
        chip.focus()
        viewport.scrollTop = 5000
        await settle()
        expect(document.activeElement).toBe(chip)
    })
})

describe('keyboard', () => {
    it('moves in time and between rows, and names the resource', async () => {
        const { container, said, keys } = await open()
        body(container).focus()
        await keys('ArrowRight')
        expect(said()).toContain('10:00')
        expect(said()).toContain('Room A')
        await keys('ArrowDown')
        expect(said()).toContain('Room B')
        await keys('Home')
        expect(said()).toContain('12:00')
        await keys('ArrowLeft')
        expect(said()).toContain('September 8')
        expect(said()).toContain('11:00')
    })

    it('reaches rows that are not mounted and brings them into view', async () => {
        const { container, viewport, row, keys } = await open({ resources: crew(200) })
        body(container).focus()
        for (let i = 0; i < 60; i++) press(body(container), 'ArrowDown')
        await settle()
        const ring = container.querySelector('[data-sch-focus]')!.getBoundingClientRect()
        const seen = viewport.getBoundingClientRect()
        expect(row('r60')).not.toBeNull()
        expect(ring.top).toBeCloseTo(row('r60').getBoundingClientRect().top, 0)
        expect(ring.bottom).toBeLessThanOrEqual(seen.bottom + 1)
        for (let i = 0; i < 30; i++) press(body(container), 'ArrowUp')
        await keys('ArrowRight')
        const head = container.querySelector('[data-sch-pinned-top]')!.getBoundingClientRect()
        const back = container.querySelector('[data-sch-focus]')!.getBoundingClientRect()
        expect(back.top).toBeGreaterThanOrEqual(head.bottom - 1)
    })

    it('creates and selects in the focused row', async () => {
        const other = input('other', `${DAY}T09:00`, `${DAY}T10:00`, { resourceId: 'b' })
        const { container, said, keys, saved } = await open({ events: [review, other] })
        body(container).focus()
        await keys('ArrowDown', ' ')
        expect(said()).toContain('other')
        await keys('Escape', 'ArrowDown', 'Enter')
        expect(saved().map(summary)).toEqual([['create', 'c', `${DAY}T09:00`, `${DAY}T10:00`]])
    })

    it('moves an event in time and to another resource', async () => {
        const { event, keys, saved, said } = await open()
        press(event('review').querySelector('button')!, 'm')
        await settle()
        await keys('ArrowRight', 'ArrowDown')
        expect(said()).toContain('Room B')
        await keys('Enter')
        expect(saved().map(summary)).toEqual([['move', 'b', `${DAY}T10:00`, `${DAY}T12:00`]])
    })

    it('stays in its row while resizing', async () => {
        const { event, keys, saved } = await open()
        press(event('review').querySelector('button')!, 'r')
        await settle()
        await keys('ArrowDown', 'ArrowRight', 'Enter')
        expect(saved().map(summary)).toEqual([['resize', 'a', `${DAY}T09:00`, `${DAY}T12:00`]])
    })

    it('moves an all-day event by days and between rows', async () => {
        const { event, keys, saved } = await open({ ...weekly, events: [trip] }, WEEK_WIDTH)
        press(event('trip').querySelector('button')!, 'm')
        await settle()
        await keys('ArrowRight', 'ArrowDown', 'Enter')
        expect(saved()[0].after).toMatchObject({ allDay: true, resourceId: 'c' })
        expect(summary(saved()[0]).slice(2)).toEqual(['2026-09-10T00:00', '2026-09-11T00:00'])
    })

    it('moves by days in the month and into the next one', async () => {
        const shift = input('shift', '2026-09-30T09:00', '2026-09-30T17:00', { resourceId: 'a' })
        const { event, keys, saved } = await open({ view: 'timeline-month', events: [shift] }, 1800)
        press(event('shift').querySelector('button')!, 'm')
        await settle()
        await keys('ArrowRight', 'ArrowDown', 'Enter')
        expect(saved().map(summary)).toEqual([
            ['move', 'b', '2026-10-01T09:00', '2026-10-01T17:00']
        ])
    })

    it('goes backwards with the right arrow in a right to left layout', async () => {
        const { container, said, keys } = await open({ dir: 'rtl' })
        body(container).focus()
        await keys('ArrowRight')
        expect(said()).toContain('8:00')
    })
})

describe('screen readers', () => {
    it('get the rows, their number and their level', async () => {
        const { container, row } = await open({ resources: floors })
        const table = body(container)
        expect(table.getAttribute('role')).toBe('treegrid')
        expect(table.getAttribute('aria-label')).toBeTruthy()
        expect(table.getAttribute('aria-rowcount')).toBe('4')
        expect(row('floor').getAttribute('aria-expanded')).toBe('true')
        expect(row('a').getAttribute('aria-level')).toBe('2')
        expect(row('a').getAttribute('aria-expanded')).toBeNull()
    })

    it('hear the title, day and time of an event', async () => {
        const { event } = await open()
        const name = event('review').querySelector('button')!.getAttribute('aria-label')
        expect(name).toContain('review')
        expect(name).toContain('September 9')
        expect(name).toContain('9:00')
    })
})

describe('other ways to a row', () => {
    it.each([
        ['a timed item', undefined, [`${DAY}T10:00`, `${DAY}T12:00`]],
        ['an all-day item', true, [`${DAY}T00:00`, '2026-09-10T00:00']]
    ])('gives %s dropped from outside its resource', async (_name, allDay, times) => {
        const onMutate = vi.fn()
        const { container } = render(DragSourceScheduler, {
            item: { title: 'Visit', resourceId: 'c', allDay },
            date: anchor,
            view: 'timeline-day',
            onMutate,
            rules: { resources: rooms }
        })
        container.style.width = '1700px'
        await wait(60)
        const source = container.querySelector<HTMLElement>('[data-source]')!
        const to = point(container, 'b', `${DAY}T10:00`)
        await drag(source, centre(source), to)
        expect(summary(onMutate.mock.calls[0][0])).toEqual(['create', 'b', ...times])
    })

    it('creates from the panel in the picked row', async () => {
        const onMutate = vi.fn()
        const { container } = render(CreatePanelScheduler, {
            date: anchor,
            onMutate,
            rules: { resources: rooms, view: 'timeline-month' }
        })
        await wait(60)
        const to = (day: string) => point(container, 'b', `${day}T12:00`)
        await drag(body(container), to(DAY), to('2026-09-10'))
        await expect.poll(() => container.querySelector('[data-probe-save]')).not.toBeNull()
        container.querySelector<HTMLElement>('[data-probe-save]')!.click()
        await settle()
        expect(onMutate.mock.calls[0][0].after.resourceId).toBe('b')
    })
})

describe('the length of a day', () => {
    it('is the same for every day of the week', async () => {
        const { container } = await open(weekly, WEEK_WIDTH)
        const widths = [
            ...container.querySelectorAll('[data-sch-timeline-axis] > [data-sch-day]')
        ].map((node) => Math.round(node.getBoundingClientRect().width))
        expect(new Set(widths).size).toBeLessThanOrEqual(2)
        expect(widths[0]).toBeGreaterThanOrEqual((DAY_MINUTES / 240) * 48)
    })
})

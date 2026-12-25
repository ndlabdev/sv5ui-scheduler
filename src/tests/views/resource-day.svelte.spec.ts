import { describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-svelte'
import type { SchedulerProps } from '../../lib/components/Scheduler/scheduler.types.js'
import type { SchedulerResource } from '../../lib/types/event.types.js'
import type { Mutation } from '../../lib/types/mutation.types.js'
import { Scheduler, WeekView } from '../../lib/index.js'
import CreatePanelScheduler from '../fixtures/CreatePanelScheduler.svelte'
import DragSourceScheduler from '../fixtures/DragSourceScheduler.svelte'
import {
    SCROLL_TEST_TIMEOUT,
    SCROLL_TIMEOUT,
    ZONE,
    anchor,
    centre,
    drag,
    frame,
    grid,
    input,
    iso,
    pointAt,
    pointer,
    press,
    settle,
    wait
} from '../fixtures/dom.js'

const DAY = '2026-09-09'
const rooms: SchedulerResource[] = [
    { id: 'b', title: 'Room B', order: 2 },
    { id: 'a', title: 'Room A', order: 1 },
    { id: 'c', title: 'Room C', order: 3 }
]
const review = input('review', `${DAY}T09:00`, `${DAY}T10:00`, { resourceId: 'a' })
const lost = input('lost', `${DAY}T09:00`, `${DAY}T10:00`, { resourceId: 'gone' })
const trip = input('trip', DAY, '2026-09-10', { allDay: true, resourceId: 'b' })

async function open(props: Partial<SchedulerProps> = {}, width = 1000) {
    const onMutate = vi.fn()
    const screen = render(Scheduler, {
        props: {
            timeZone: ZONE,
            date: anchor,
            view: 'resource-day',
            resources: rooms,
            events: [review],
            height: 1400,
            onMutate,
            ...props
        }
    })
    const { container } = screen
    container.style.width = `${width}px`
    await wait(80)
    const room = (id: string | null) =>
        container.querySelector<HTMLElement>(
            `[data-sch-day-index]:not([data-sch-all-day])${id === null ? '[data-sch-unassigned]' : `[data-sch-resource="${id}"]`}`
        )!
    const cell = (id: string) =>
        container.querySelector<HTMLElement>(`[data-sch-all-day][data-sch-resource="${id}"]`)!
    return {
        container,
        room,
        cell,
        onMutate,
        at: (id: string | null, minutes: number) => pointAt(room(id), minutes),
        event: (id: string) => container.querySelector<HTMLElement>(`[data-sch-event="${id}"]`)!,
        saved: () => onMutate.mock.calls.map(([mutation]) => mutation as Mutation),
        said: () => container.querySelector('.sr-only[aria-live]')!.textContent,
        headers: () =>
            [...container.querySelectorAll('[data-sch-resource-header]')].map((node) =>
                node.textContent!.trim()
            ),
        update: async (changes: Partial<SchedulerProps>) => {
            await screen.rerender(changes)
            await settle()
        }
    }
}

const inside = (inner: Element, outer: Element) => {
    const a = inner.getBoundingClientRect()
    const b = outer.getBoundingClientRect()
    return a.left >= b.left - 1 && a.right <= b.right + 1
}
const summary = ({ kind, after }: Mutation) => [
    kind,
    after!.resourceId,
    iso(after!.start),
    iso(after!.end)
]

describe('columns', () => {
    it('draws one column per resource in order, and each event in its own', async () => {
        const { headers, event, room, cell } = await open({ events: [review, trip] })
        expect(headers()).toEqual(['Room A', 'Room B', 'Room C'])
        expect(inside(event('review'), room('a'))).toBe(true)
        expect(inside(event('trip'), cell('b'))).toBe(true)
    })

    it('adds a column for events that fit none, only while there are any', async () => {
        const { headers, event, room, update } = await open({ events: [review, lost] })
        expect(headers()).toEqual(['Room A', 'Room B', 'Room C', 'Unassigned'])
        expect(inside(event('lost'), room(null))).toBe(true)
        await update({ unassigned: false })
        expect(headers()).toHaveLength(3)
        expect(event('lost')).toBeNull()
        await update({ unassigned: true, events: [review] })
        expect(headers()).toHaveLength(3)
    })

    it('draws parents above their children', async () => {
        const { container, headers, room } = await open({
            resources: [
                { id: 'floor', title: 'Floor 1' },
                { id: 'a', title: 'Room A', parentId: 'floor' },
                { id: 'b', title: 'Room B', parentId: 'floor' },
                { id: 'van', title: 'Van' }
            ]
        })
        expect(headers()).toEqual(['Room A', 'Room B', 'Van'])
        const parent = container.querySelector('[data-sch-resource-parent="floor"]')!
        const box = parent.getBoundingClientRect()
        expect(box.left).toBeCloseTo(room('a').getBoundingClientRect().left, 0)
        expect(box.right).toBeCloseTo(room('b').getBoundingClientRect().right, 0)
    })

    it('shows a plain day while there are no resources', async () => {
        const { container, headers, onMutate } = await open({ resources: [] })
        expect(headers()).toEqual([])
        const column = container.querySelector<HTMLElement>(
            '[data-sch-day-index]:not([data-sch-all-day])'
        )!
        const from = container.querySelector<HTMLElement>('[data-sch-event="review"]')!
        await drag(from, pointAt(column, 555), pointAt(column, 615))
        expect(onMutate.mock.calls[0][0].after.resourceId).toBe('a')
    })

    it('is offered by the switcher only with resources', async () => {
        const views: string[][] = []
        const seen = async (props: Partial<SchedulerProps>) => {
            const { container } = await open({ view: 'week', ...props })
            const options = [...container.querySelectorAll('[role="radio"], [role="tab"]')]
            views.push(options.map((node) => node.textContent!.trim()))
        }
        await seen({ resources: undefined })
        await seen({})
        expect(views[0]).not.toContain('Resources')
        expect(views[1]).toContain('Resources')
    })
})

describe('dragging', () => {
    it('moves an event to another resource', async () => {
        const { event, at, saved, said, room } = await open()
        await drag(event('review'), at('a', 555), at('b', 555))
        expect(saved().map(summary)).toEqual([['move', 'b', `${DAY}T09:00`, `${DAY}T10:00`]])
        expect(inside(event('review'), room('b'))).toBe(true)
        expect(said()).toContain('Room B')
    })

    it('moves time and resource together, and out of every resource', async () => {
        const { event, at, saved } = await open({ events: [review, lost] })
        await drag(event('review'), at('a', 555), at(null, 675))
        expect(saved().map(summary)).toEqual([['move', undefined, `${DAY}T11:00`, `${DAY}T12:00`]])
    })

    it('keeps an unknown resource while the event stays in its column', async () => {
        const { event, at, saved } = await open({ events: [lost] })
        await drag(event('lost'), at(null, 555), at(null, 615))
        expect(saved()[0].after!.resourceId).toBe('gone')
    })

    it('saves nothing when dropped where it was', async () => {
        const { event, at, saved } = await open()
        await drag(event('review'), at('a', 555), at('a', 556))
        expect(saved()).toEqual([])
    })

    it('returns a rejected event to its column', async () => {
        const { event, at, room } = await open({
            onMutate: () => Promise.reject(new Error('no')),
            onError: () => undefined
        })
        await drag(event('review'), at('a', 555), at('c', 555))
        await wait(400)
        expect(inside(event('review'), room('a'))).toBe(true)
    })

    it('resizes without changing the resource', async () => {
        const { event, at, saved } = await open()
        const box = event('review').getBoundingClientRect()
        const edge = { clientX: box.left + box.width / 2, clientY: box.bottom - 2 }
        await drag(event('review'), edge, at('c', 720))
        expect(saved().map(summary)).toEqual([['resize', 'a', `${DAY}T09:00`, `${DAY}T12:00`]])
    })

    it('creates in the column where the drag started', async () => {
        const { container, at, saved } = await open({ events: [] })
        await drag(grid(container), at('b', 600), at('c', 660))
        expect(saved().map(summary)).toEqual([['create', 'b', `${DAY}T10:00`, `${DAY}T11:00`]])
    })

    it('moves all-day events between resources', async () => {
        const { event, cell, saved } = await open({ events: [trip] })
        await drag(event('trip'), centre(cell('b')), centre(cell('c')))
        expect(saved()[0].after).toMatchObject({ resourceId: 'c', allDay: true })
    })

    it('reports the resource of a picked slot', async () => {
        const onSelectSlot = vi.fn()
        const { container, at } = await open({ events: [], onSelectSlot })
        grid(container).dispatchEvent(pointer('pointerdown', at('b', 601)))
        grid(container).dispatchEvent(pointer('pointerup', at('b', 601)))
        expect(onSelectSlot.mock.calls[0][0]).toMatchObject({ resourceId: 'b' })
    })

    it('goes on when the resources change', async () => {
        const { event, at, saved, update, headers } = await open()
        const target = event('review')
        target.dispatchEvent(pointer('pointerdown', at('a', 555)))
        for (const minutes of [585, 600, 615]) {
            target.dispatchEvent(pointer('pointermove', at('b', minutes)))
            await frame()
        }
        await update({ resources: [{ id: 'new', title: 'New', order: 0 }, ...rooms] })
        expect(headers()).toHaveLength(4)
        const now = event('review')
        now.dispatchEvent(pointer('pointermove', at('b', 555)))
        now.dispatchEvent(pointer('pointerup', at('b', 555)))
        await settle()
        expect(saved().map(summary)).toEqual([['move', 'b', `${DAY}T09:00`, `${DAY}T10:00`]])
    })

    it('blocks an overlap only within a resource', async () => {
        const booked = input('booked', `${DAY}T09:00`, `${DAY}T10:00`, { resourceId: 'b' })
        const { event, at, saved } = await open({ events: [review, booked], allowOverlap: false })
        await drag(event('review'), at('a', 555), at('b', 555))
        expect(saved()).toEqual([])
        await drag(event('review'), at('a', 555), at('c', 555))
        expect(saved()).toHaveLength(1)
    })
})

describe('keyboard', () => {
    const keys = async (container: Element, ...names: string[]) => {
        for (const name of names) {
            press(grid(container), name)
            await settle()
        }
    }

    it('walks over the columns and names the resource', async () => {
        const { container, said, room } = await open()
        grid(container).focus()
        await keys(container, 'ArrowRight')
        expect(said()).toContain('Room B')
        expect(room('b').querySelector('[data-sch-focus]')).not.toBeNull()
        await keys(container, 'ArrowRight', 'ArrowRight')
        expect(said()).toContain('September 10')
        expect(said()).toContain('Room A')
        await keys(container, 'ArrowLeft')
        expect(said()).toContain('September 9')
        expect(said()).toContain('Room C')
    })

    it('creates in the focused column', async () => {
        const { container, saved } = await open({ events: [] })
        grid(container).focus()
        await keys(container, 'ArrowRight', 'Enter')
        expect(saved().map(summary)).toEqual([['create', 'b', `${DAY}T09:00`, `${DAY}T09:30`]])
    })

    it('selects only the events of the focused column', async () => {
        const other = input('other', `${DAY}T09:00`, `${DAY}T10:00`, { resourceId: 'b' })
        const { container, said } = await open({ events: [review, other] })
        grid(container).focus()
        await keys(container, 'ArrowRight', ' ')
        expect(said()).toContain('other')
    })

    it('moves an event to another resource', async () => {
        const { container, event, saved, said } = await open()
        event('review').querySelector('button')!.focus()
        press(event('review').querySelector('button')!, 'm')
        await settle()
        await keys(container, 'ArrowRight', 'ArrowDown')
        expect(said()).toContain('Room B')
        await keys(container, 'Enter')
        expect(saved().map(summary)).toEqual([['move', 'b', `${DAY}T09:30`, `${DAY}T10:30`]])
    })

    it('stays in its column while resizing', async () => {
        const { container, event, saved, room } = await open()
        press(event('review').querySelector('button')!, 'r')
        await settle()
        await keys(container, 'ArrowDown')
        expect(room('a').querySelector('[data-sch-focus]')).not.toBeNull()
        await keys(container, 'Enter')
        expect(saved().map(summary)).toEqual([['resize', 'a', `${DAY}T09:00`, `${DAY}T10:30`]])
    })
})

describe('many columns', () => {
    const many = Array.from({ length: 12 }, (_, i) => ({ id: `r${i}`, title: `Room ${i}` }))
    const parts = (container: Element) => [
        ...container.querySelectorAll<HTMLElement>('[data-sch-scroll-x]')
    ]
    const booked = [input('x', `${DAY}T09:00`, `${DAY}T10:00`, { resourceId: 'r0' })]

    it.each(['ltr', 'rtl'] as const)(
        'scrolls headers, all-day row and slots together: %s',
        async (dir) => {
            const { container, room } = await open({ resources: many, events: booked, dir }, 600)
            const scrollers = parts(container)
            expect(scrollers).toHaveLength(3)
            const distance = dir === 'rtl' ? -500 : 500
            scrollers[2].scrollLeft = distance
            await settle()
            expect(scrollers.map(({ scrollLeft }) => scrollLeft)).toEqual([
                distance,
                distance,
                distance
            ])
            const header = container.querySelector('[data-sch-resource-header="r5"]')!
            expect(header.getBoundingClientRect().left).toBeCloseTo(
                room('r5').getBoundingClientRect().left,
                0
            )
            const edge = (node: Element) => {
                const box = node.getBoundingClientRect()
                return dir === 'rtl' ? box.right : box.left
            }
            const pinned = [...container.querySelectorAll('[data-sch-pinned]')]
            expect(pinned).toHaveLength(3)
            for (const node of pinned) expect(edge(node)).toBeCloseTo(edge(scrollers[0]), 0)
            scrollers[0].scrollLeft = 0
            await settle()
            expect(scrollers[2].scrollLeft).toBe(0)
        }
    )

    it.each(['plain', 'covered by the scrollbar'])(
        'scrolls sideways while an event is held at the edge: %s',
        async (cover) => {
            const { container, event, at, saved } = await open(
                { resources: many, events: booked, height: 700 },
                600
            )
            const viewport = parts(container)[2]
            const target = event('x')
            const box = viewport.getBoundingClientRect()
            const edge = { clientX: box.right - 4, clientY: at('r0', 555).clientY }
            if (cover !== 'plain') {
                viewport.parentElement!.dispatchEvent(new PointerEvent('pointerenter'))
                const top = () => document.elementFromPoint(edge.clientX, edge.clientY)
                await expect.poll(() => viewport.contains(top())).toBe(false)
            }
            target.dispatchEvent(pointer('pointerdown', at('r0', 555)))
            target.dispatchEvent(pointer('pointermove', edge))
            await expect
                .poll(() => viewport.scrollLeft, { timeout: SCROLL_TIMEOUT })
                .toBeGreaterThan(300)
            target.dispatchEvent(pointer('pointermove', edge))
            await frame()
            target.dispatchEvent(pointer('pointerup', edge))
            await settle()
            expect(saved()).toHaveLength(1)
            const landed = Number(saved()[0].after!.resourceId!.slice(1))
            expect(landed).toBeGreaterThan(4)
        },
        SCROLL_TEST_TIMEOUT
    )

    it('keeps the focused column in view beside the pinned hours', async () => {
        const { container, room } = await open({ resources: many, events: [] }, 600)
        const hours = parts(container)[2].querySelector('[data-sch-pinned]')!
        grid(container).focus()
        for (let i = 0; i < 8; i++) press(grid(container), 'ArrowRight')
        await settle()
        for (let i = 0; i < 6; i++) press(grid(container), 'ArrowLeft')
        await settle()
        const left = room('r2').getBoundingClientRect().left
        expect(left).toBeGreaterThanOrEqual(hours.getBoundingClientRect().right - 1)
    })
})

describe('other ways to a resource', () => {
    it('gives an item dropped from outside the resource of its column', async () => {
        const onMutate = vi.fn()
        const { container } = render(DragSourceScheduler, {
            item: { title: 'Visit', resourceId: 'c' },
            date: anchor,
            view: 'resource-day',
            onMutate,
            rules: { resources: rooms }
        })
        await wait(60)
        const source = container.querySelector<HTMLElement>('[data-source]')!
        const target = container.querySelector('[data-sch-resource="b"]:not([data-sch-all-day])')!
        await drag(source, centre(source), pointAt(target, 600))
        expect(onMutate.mock.calls[0][0].after.resourceId).toBe('b')
    })

    it('creates from the panel in the picked column', async () => {
        const onMutate = vi.fn()
        const { container } = render(CreatePanelScheduler, {
            date: anchor,
            onMutate,
            rules: { resources: rooms, view: 'resource-day' }
        })
        await wait(60)
        const target = container.querySelector('[data-sch-resource="b"]:not([data-sch-all-day])')!
        await drag(grid(container), pointAt(target, 600), pointAt(target, 660))
        await expect.poll(() => container.querySelector('[data-probe-save]')).not.toBeNull()
        container.querySelector<HTMLElement>('[data-probe-save]')!.click()
        await settle()
        expect(onMutate.mock.calls[0][0].after.resourceId).toBe('b')
    })

    it('moves a whole series to another resource', async () => {
        const daily = { ...review, recurrence: { freq: 'daily' as const, count: 3 } }
        const { container, at, saved } = await open({ events: [daily], occurrenceEdit: 'series' })
        const first = container.querySelector<HTMLElement>('[data-sch-event^="review@"]')!
        await drag(first, at('a', 555), at('b', 555))
        expect(saved()[0]).toMatchObject({ eventId: 'review', after: { resourceId: 'b' } })
        expect(saved()[0].after!.recurrence).toBeDefined()
    })

    it('splits a week by resource for a view that asks for it', async () => {
        const monday = anchor.subtract({ days: 2 }).set({ hour: 0 })
        const { container, saved } = await open(
            {
                view: 'rooms-week',
                resources: rooms.slice(0, 2),
                events: [
                    review,
                    input('stay', '2026-09-08', '2026-09-11', { allDay: true, resourceId: 'b' })
                ],
                views: [
                    {
                        name: 'rooms-week',
                        layout: 'time-grid',
                        byResource: 'columns',
                        range: () => ({ start: monday, end: monday.add({ days: 7 }) }),
                        step: (date) => date,
                        component: WeekView
                    }
                ]
            },
            2000
        )
        const columnFor = (id: string, day: string) =>
            container.querySelector<HTMLElement>(
                `[data-sch-resource="${id}"][data-sch-day="${day}"]`
            )!
        const stay = container.querySelector('[data-sch-event="stay"]')!.getBoundingClientRect()
        const from = columnFor('b', '2026-09-08').getBoundingClientRect()
        const to = columnFor('b', '2026-09-10').getBoundingClientRect()
        expect(stay.left).toBeCloseTo(from.left, -1)
        expect(stay.right).toBeCloseTo(to.right, -1)

        await drag(
            container.querySelector<HTMLElement>('[data-sch-event="review"]')!,
            pointAt(columnFor('a', DAY), 555),
            pointAt(columnFor('b', '2026-09-11'), 555)
        )
        expect(saved().map(summary)).toEqual([
            ['move', 'b', '2026-09-11T09:00', '2026-09-11T10:00']
        ])
    })
})

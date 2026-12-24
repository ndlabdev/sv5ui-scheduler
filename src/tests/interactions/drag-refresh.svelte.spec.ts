import { describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-svelte'
import type { SchedulerProps } from '../../lib/components/Scheduler/scheduler.types.js'
import type { EventInput } from '../../lib/types/event.types.js'
import type { Mutation } from '../../lib/types/mutation.types.js'
import { Scheduler } from '../../lib/index.js'
import DragSourceScheduler from '../fixtures/DragSourceScheduler.svelte'
import {
    ZONE,
    anchor,
    centre,
    column,
    frame,
    grid,
    input,
    iso,
    pointAt,
    pointer,
    press,
    settle,
    wait,
    type Point
} from '../fixtures/dom.js'

const DAY = '2026-09-09'
const review = input('review', `${DAY}T09:00`, `${DAY}T10:00`)
const standup = input('standup', `${DAY}T09:30`, `${DAY}T10:30`)

async function open(props: Partial<SchedulerProps> = {}) {
    const onMutate = vi.fn()
    const screen = render(Scheduler, {
        props: { timeZone: ZONE, date: anchor, onMutate, events: [review], ...props }
    })
    const { container } = screen
    container.style.height = '1400px'
    await wait(60)
    const update = async (changes: Partial<SchedulerProps>) => {
        await screen.rerender(changes)
        await settle()
    }
    return {
        container,
        update,
        refresh: (...events: EventInput[]) => update({ events }),
        unmount: () => screen.unmount(),
        saved: () => onMutate.mock.calls.map(([mutation]) => mutation as Mutation),
        at: (minutes: number, day = DAY) => pointAt(column(container, day), minutes),
        ghost: () => container.querySelector<HTMLElement>('[data-sch-ghost]')
    }
}

const wrapper = (root: Element, id: string) =>
    root.querySelector<HTMLElement>(`[data-sch-event="${id}"]`)!

async function send(target: EventTarget, type: string, at: Point) {
    target.dispatchEvent(pointer(type, at))
    await frame()
}

async function hold(target: HTMLElement, from: Point, to: Point) {
    await send(target, 'pointerdown', from)
    await send(target, 'pointermove', { ...to, clientY: (from.clientY + to.clientY) / 2 })
    await send(target, 'pointermove', to)
}

function scrollerOf(element: HTMLElement): HTMLElement {
    let node = element.parentElement
    while (node && node.scrollHeight <= node.clientHeight + 100) node = node.parentElement
    return node ?? element
}

describe('events refreshed while one is dragged', () => {
    it.each<[string, EventInput[]]>([
        ['renamed', [{ ...review, title: 'Renamed' }]],
        ['laid out next to another one', [review, standup]],
        ['on another day', [{ ...review, start: '2026-09-11T09:00', end: '2026-09-11T10:00' }]]
    ])('keeps the drag of an event that is now %s', async (_, next) => {
        const { container, refresh, saved, at, ghost } = await open()
        const target = wrapper(container, 'review')
        await hold(target, at(555), at(615))
        await refresh(...next)
        expect(saved()).toEqual([])
        expect(ghost()).not.toBeNull()

        const now = target.isConnected ? target : document.body
        await send(now, 'pointermove', at(735))
        await send(now, 'pointerup', at(735))
        await settle()
        expect(ghost()).toBeNull()
        expect(saved()).toHaveLength(1)
        expect(iso(saved()[0].after!.start)).toBe(`${DAY}T12:00`)
        expect(saved()[0].after!.title).toBe(next[0].title)
    })

    it('keeps a resize', async () => {
        const { container, refresh, saved, at, ghost } = await open()
        const target = wrapper(container, 'review')
        const edge = { ...centre(target), clientY: target.getBoundingClientRect().bottom - 2 }
        await hold(target, edge, at(660))
        await refresh({ ...review, title: 'Renamed' })
        expect(saved()).toEqual([])
        expect(ghost()).not.toBeNull()
        await send(target, 'pointermove', at(720))
        await send(target, 'pointerup', at(720))
        await settle()
        expect(
            saved().map(({ kind, after }) => [kind, iso(after!.start), iso(after!.end)])
        ).toEqual([['resize', `${DAY}T09:00`, `${DAY}T12:00`]])
    })

    it('keeps a new event being drawn', async () => {
        const { container, refresh, saved, at, ghost } = await open({ events: [] })
        await hold(grid(container), at(540), at(600))
        await refresh(standup)
        expect(saved()).toEqual([])
        expect(ghost()).not.toBeNull()
        await send(grid(container), 'pointermove', at(715))
        await send(grid(container), 'pointerup', at(715))
        await settle()
        expect(
            saved().map(({ kind, after }) => [kind, iso(after!.start), iso(after!.end)])
        ).toEqual([['create', `${DAY}T09:00`, `${DAY}T12:00`]])
    })

    it('starts a drag that was only pressed before the refresh', async () => {
        const { container, refresh, saved, at } = await open()
        const target = wrapper(container, 'review')
        await send(target, 'pointerdown', at(555))
        await refresh({ ...review, title: 'Renamed' })
        await send(target, 'pointermove', at(735))
        await send(target, 'pointerup', at(735))
        await settle()
        expect(saved().map(({ after }) => iso(after!.start))).toEqual([`${DAY}T12:00`])
    })

    it('saves nothing when the event is gone at the drop', async () => {
        const { container, refresh, saved, at, ghost } = await open()
        await hold(wrapper(container, 'review'), at(555), at(615))
        await refresh(standup)
        expect(saved()).toEqual([])
        await send(document.body, 'pointerup', at(735))
        await settle()
        expect(ghost()).toBeNull()
        expect(saved()).toEqual([])
    })

    it('does not ask about an occurrence before it is dropped', async () => {
        const series = { ...review, recurrence: { freq: 'daily' as const, count: 3 } }
        const { container, refresh, saved, at } = await open({ events: [series] })
        const target = wrapper(container, 'review@2026-09-09T02:00:00.000Z')
        const question = () => document.querySelector('[data-sch-occurrence-question]')
        await hold(target, at(555), at(615))
        await refresh({ ...series, title: 'Renamed' })
        expect(question()).toBeNull()
        await send(target, 'pointermove', at(735))
        await send(target, 'pointerup', at(735))
        await expect.poll(question).not.toBeNull()
        expect(saved()).toEqual([])
    })

    it('stays where it was scrolled to', async () => {
        const { container, refresh } = await open()
        container.style.height = '600px'
        await wait(60)
        const viewport = scrollerOf(column(container, DAY))
        viewport.scrollTop = 40
        await settle()
        await refresh({ ...review, title: 'Renamed' })
        expect(viewport.scrollTop).toBe(40)
    })

    it('starts dragging an event by touch and keeps it', async () => {
        const { container, refresh, saved, at } = await open()
        const target = wrapper(container, 'review')
        const touch = (type: string, point: Point) =>
            target.dispatchEvent(pointer(type, point, 'touch'))
        touch('pointerdown', at(555))
        await wait(350)
        touch('pointermove', at(615))
        await frame()
        await refresh({ ...review, title: 'Renamed' })
        expect(saved()).toEqual([])
        touch('pointermove', at(735))
        touch('pointerup', at(735))
        await settle()
        expect(saved().map(({ after }) => iso(after!.start))).toEqual([`${DAY}T12:00`])
    })

    it('lands where the pointer is after the all-day row grew', async () => {
        const trips = [1, 2].map((n) => input(`trip${n}`, DAY, '2026-09-10', { allDay: true }))
        const { container, refresh, saved, at } = await open()
        const target = wrapper(container, 'review')
        await hold(target, at(555), at(615))
        await refresh(review, ...trips)
        await send(target, 'pointermove', at(735))
        await send(target, 'pointerup', at(735))
        await settle()
        expect(saved().map(({ after }) => iso(after!.start))).toEqual([`${DAY}T12:00`])
    })
})

describe('a drag that is taken away', () => {
    it.each<[string, Partial<SchedulerProps>]>([
        ['moving', {}],
        ['creating', { events: [] }]
    ])('puts everything back on pointercancel: %s', async (_, props) => {
        const { container, saved, at, ghost } = await open(props)
        const target = wrapper(container, 'review') ?? grid(container)
        await hold(target, at(555), at(675))
        expect(ghost()).not.toBeNull()
        await send(target, 'pointercancel', { clientX: 0, clientY: 0 })
        await settle()
        expect(ghost()).toBeNull()
        expect(saved()).toEqual([])
    })

    it('saves nothing when the view changes', async () => {
        const { container, update, saved, at, ghost } = await open()
        await hold(wrapper(container, 'review'), at(555), at(675))
        await update({ view: 'month' })
        expect(ghost()).toBeNull()
        await send(document.body, 'pointermove', { clientX: 300, clientY: 300 })
        await send(document.body, 'pointerup', { clientX: 300, clientY: 300 })
        await settle()
        expect(saved()).toEqual([])
    })

    it('saves nothing when the scheduler is removed', async () => {
        const { container, unmount, saved, at } = await open()
        await hold(wrapper(container, 'review'), at(555), at(675))
        await unmount()
        await settle()
        await send(document.body, 'pointerup', { clientX: 300, clientY: 300 })
        expect(saved()).toEqual([])
    })

    it('creates nothing when an item from outside is taken away, and can be dragged again', async () => {
        const onMutate = vi.fn()
        const { container } = render(DragSourceScheduler, {
            item: { title: 'Site visit' },
            initial: [],
            date: anchor,
            onMutate
        })
        await wait(60)
        const source = container.querySelector<HTMLElement>('[data-source]')!
        const to = pointAt(column(container, DAY), 600)
        await hold(source, centre(source), to)
        expect(container.querySelector('[data-sch-ghost]')).not.toBeNull()
        await send(source, 'pointercancel', { clientX: 0, clientY: 0 })
        await settle()
        expect(container.querySelector('[data-sch-ghost]')).toBeNull()
        expect(onMutate).not.toHaveBeenCalled()

        await hold(source, centre(source), to)
        await send(source, 'pointerup', to)
        await settle()
        expect(onMutate).toHaveBeenCalledOnce()
    })

    it('stays cancelled after Escape and a refresh', async () => {
        const { container, refresh, saved, at, ghost } = await open()
        const target = wrapper(container, 'review')
        await hold(target, at(555), at(675))
        press(grid(container), 'Escape')
        await refresh({ ...review, title: 'Renamed' })
        await send(target, 'pointermove', at(735))
        await send(target, 'pointerup', at(735))
        await settle()
        expect(ghost()).toBeNull()
        expect(saved()).toEqual([])
    })
})

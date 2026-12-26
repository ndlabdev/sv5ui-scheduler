import { describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-svelte'
import type { SchedulerProps } from '../../lib/components/Scheduler/scheduler.types.js'
import type { InteractionContext, InteractionPlugin } from '../../lib/types/interaction.types.js'
import type { EventInput } from '../../lib/types/event.types.js'
import type { Mutation } from '../../lib/types/mutation.types.js'
import type { Placement } from '../../lib/types/placement.types.js'
import { Scheduler } from '../../lib/index.js'
import { startOfDay } from '../../lib/core/time/zone.js'
import CreatePanelScheduler from '../fixtures/CreatePanelScheduler.svelte'
import DragSourceScheduler from '../fixtures/DragSourceScheduler.svelte'
import EventPanelScheduler from '../fixtures/EventPanelScheduler.svelte'
import {
    ZONE,
    anchor,
    centre,
    column,
    drag,
    frame,
    grid,
    input,
    iso,
    pointAt,
    pointer,
    press,
    settle,
    tap,
    wait,
    type Point
} from '../fixtures/dom.js'

const DAY = '2026-09-09'
const OVERLAP = 'another event is at this time'
const review = input('review', `${DAY}T09:00`, `${DAY}T10:00`)
const standup = input('standup', `${DAY}T12:00`, `${DAY}T13:00`)
const hours = { start: '09:00', end: '17:00', days: [1, 2, 3, 4, 5] } as const
const businessHours = { ...hours, days: [...hours.days] }

const live = (root: Element) =>
    root.querySelector('[aria-live="polite"][aria-atomic]')!.textContent!.trim()
const ghost = (root: Element) => root.querySelector<HTMLElement>('[data-sch-ghost]')
const refusedGrid = (root: Element) => root.querySelector<HTMLElement>('[data-sch-refused]')
const wrapper = (root: Element, id: string) =>
    root.querySelector<HTMLElement>(`[data-sch-event="${id}"]`)!
const chip = (root: Element, id: string) =>
    wrapper(root, id).querySelector<HTMLElement>('[data-sch-event-id]')!

async function open(props: Partial<SchedulerProps> & { events: EventInput[] }) {
    const onMutate = vi.fn()
    const screen = render(Scheduler, {
        props: { timeZone: ZONE, date: anchor, onMutate, ...props }
    })
    const { container } = screen
    container.style.height = '1400px'
    await wait(60)
    const saved = () => onMutate.mock.calls.map(([mutation]) => mutation as Mutation)
    const at = (minutes: number, day = DAY) => pointAt(column(container, day), minutes)
    const refresh = async (events: EventInput[]) => {
        await screen.rerender({ events })
        await settle()
    }
    return { container, saved, at, refresh }
}

async function hold(target: HTMLElement, from: Point, to: Point) {
    target.dispatchEvent(pointer('pointerdown', from))
    target.dispatchEvent(pointer('pointermove', to))
    await frame()
    await frame()
}

const strict = { allowOverlap: false, events: [review, standup] }

describe('dragging an event', () => {
    it('shows a refused place, sends nothing on drop and says why', async () => {
        const { container, saved, at } = await open(strict)
        const target = wrapper(container, 'review')
        await hold(target, at(555), at(735))
        expect(refusedGrid(container)).not.toBeNull()
        expect(getComputedStyle(refusedGrid(container)!).cursor).toBe('not-allowed')
        expect(getComputedStyle(target).cursor).toBe('not-allowed')
        expect(getComputedStyle(chip(container, 'review')).cursor).toBe('not-allowed')

        target.dispatchEvent(pointer('pointermove', at(675)))
        await frame()
        await frame()
        expect(ghost(container)).not.toBeNull()
        expect(refusedGrid(container)).toBeNull()

        target.dispatchEvent(pointer('pointermove', at(735)))
        await frame()
        target.dispatchEvent(pointer('pointerup', at(735)))
        await settle()
        expect(saved()).toEqual([])
        expect(ghost(container)).toBeNull()
        expect(refusedGrid(container)).toBeNull()
        expect(live(container)).toContain('review')
        expect(live(container)).toContain(OVERLAP)
        expect(chip(container, 'review').textContent).toContain('9:00')
    })

    it('saves a move that ends where another event starts', async () => {
        const { container, saved, at } = await open(strict)
        await drag(wrapper(container, 'review'), at(555), at(675))
        expect(saved().map(({ after }) => iso(after!.start))).toEqual([`${DAY}T11:00`])
    })

    it('counts an event the search hides', async () => {
        const { container, saved, at } = await open({ ...strict, search: 'review' })
        expect(wrapper(container, 'standup')).toBeNull()
        await drag(wrapper(container, 'review'), at(555), at(735))
        expect(saved()).toEqual([])
        expect(live(container)).toContain(OVERLAP)
    })

    it('stays inside the business hours', async () => {
        const { container, saved, at } = await open({
            events: [review],
            businessHours,
            withinBusinessHours: true
        })
        await drag(wrapper(container, 'review'), at(555), at(525))
        expect(saved()).toEqual([])
        expect(live(container)).toContain('outside business hours')
        await drag(wrapper(container, 'review'), at(555), at(645))
        expect(saved()).toHaveLength(1)
    })

    it('asks canPlace once per slot reached and once more on drop', async () => {
        const canPlace = vi.fn(({ start }: Placement) => start.hour !== 11)
        const { container, saved, at } = await open({ events: [review], canPlace })
        const target = wrapper(container, 'review')
        await hold(target, at(555), at(675))
        for (const minutes of [676, 678, 680]) {
            target.dispatchEvent(pointer('pointermove', at(minutes)))
            await frame()
        }
        expect(canPlace).toHaveBeenCalledTimes(1)
        expect(canPlace.mock.calls[0][0]).toMatchObject({ kind: 'move', overlapping: [] })
        target.dispatchEvent(pointer('pointerup', at(680)))
        await settle()
        expect(canPlace).toHaveBeenCalledTimes(2)
        expect(saved()).toEqual([])
        expect(live(container)).toContain('not allowed')
    })
})

describe('the other ways to place an event', () => {
    it('refuses a resize', async () => {
        const { container, saved, at } = await open(strict)
        const target = wrapper(container, 'review')
        const { bottom } = target.getBoundingClientRect()
        const edge = { ...at(555), clientY: bottom - 2 }
        await drag(target, edge, at(765))
        expect(saved()).toEqual([])
        expect(live(container)).toContain(OVERLAP)
        await drag(target, edge, at(690))
        expect(saved().map(({ kind }) => kind)).toEqual(['resize'])
    })

    it('refuses a create by dragging over empty slots', async () => {
        const { container, saved, at } = await open(strict)
        await drag(grid(container), at(660), at(780))
        expect(saved()).toEqual([])
        expect(live(container)).toContain('New event')
        await drag(grid(container), at(630), at(720))
        expect(saved().map(({ kind }) => kind)).toEqual(['create'])
    })

    it('refuses a create with Enter without reporting the slot', async () => {
        const onSelectSlot = vi.fn()
        const { container, saved } = await open({ ...strict, onSelectSlot })
        grid(container).focus()
        for (let day = 13; day > 9; day--) press(grid(container), 'ArrowLeft')
        press(grid(container), 'Enter')
        await settle()
        expect(saved()).toHaveLength(0)
        expect(onSelectSlot).not.toHaveBeenCalled()
        expect(live(container)).toContain(OVERLAP)
        press(grid(container), 'ArrowRight')
        press(grid(container), 'Enter')
        await settle()
        expect(saved()).toHaveLength(1)
    })

    it('keeps a keyboard move going until the place is free', async () => {
        const { container, saved } = await open(strict)
        const keys = async (...list: string[]) => {
            for (const key of list) press(document.activeElement!, key, { cancelable: true })
            await settle()
        }
        chip(container, 'review').focus()
        await keys('m', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown')
        expect(live(container)).toMatch(/11:30.*another event is at this time/)
        await keys('Enter')
        expect(saved()).toEqual([])
        expect(ghost(container)).not.toBeNull()
        expect(live(container)).toContain(OVERLAP)
        await keys('ArrowUp')
        expect(live(container)).not.toContain(OVERLAP)
        await keys('Enter')
        expect(saved().map(({ after }) => iso(after!.start))).toEqual([`${DAY}T11:00`])
        expect(ghost(container)).toBeNull()
    })

    it('checks again on Enter, for an event that arrived during the move', async () => {
        const { container, saved, refresh } = await open({ ...strict, events: [review] })
        const keys = (...list: string[]) =>
            list.forEach((key) => press(document.activeElement!, key, { cancelable: true }))
        chip(container, 'review').focus()
        keys('m', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown')
        await settle()
        expect(refusedGrid(container)).toBeNull()
        await refresh([review, standup])
        keys('Enter')
        await settle()
        expect(saved()).toEqual([])
        expect(live(container)).toContain(OVERLAP)
    })

    it('refuses an item dropped from outside, and shows it on its cursor', async () => {
        const onMutate = vi.fn()
        const { container } = render(DragSourceScheduler, {
            item: { title: 'Site visit' },
            initial: [review],
            date: anchor,
            onMutate,
            rules: { allowOverlap: false }
        })
        await settle()
        const cell = column(container, DAY)
        cell.closest('[data-scroll-area-viewport]')!.scrollTop = 120
        await frame()
        const handle = container.querySelector<HTMLElement>('[data-source]')!
        await hold(handle, centre(handle), pointAt(cell, 540))
        expect(refusedGrid(container)).not.toBeNull()
        expect(handle.style.cursor).toBe('not-allowed')
        handle.dispatchEvent(pointer('pointermove', pointAt(cell, 420)))
        expect(handle.style.cursor).toBe('grab')
        handle.dispatchEvent(pointer('pointermove', pointAt(cell, 540)))
        handle.dispatchEvent(pointer('pointerup', pointAt(cell, 540)))
        await settle()
        expect(handle.style.cursor).toBe('grab')
        expect(onMutate).not.toHaveBeenCalled()
        expect(live(container)).toContain('Site visit')
    })

    it('leaves the create panel open when create is refused', async () => {
        const onMutate = vi.fn()
        const start = startOfDay(anchor).set({ hour: 9 })
        const { container, component } = render(CreatePanelScheduler, {
            initial: [review],
            date: anchor,
            onMutate,
            rules: { allowOverlap: false }
        })
        component.openAt({ start, end: start.add({ hours: 1 }), allDay: false })
        await settle()
        container.querySelector<HTMLElement>('[data-probe-save]')!.click()
        await settle()
        expect(component.getCreated()).toBe(false)
        expect(component.getDraft()).not.toBeNull()
        expect(onMutate).not.toHaveBeenCalled()
        expect(live(container)).toContain(OVERLAP)

        component.openAt({
            start: start.add({ hours: 1 }),
            end: start.add({ hours: 2 }),
            allDay: false
        })
        await settle()
        container.querySelector<HTMLElement>('[data-probe-save]')!.click()
        await settle()
        expect(component.getCreated()).toBe(true)
        expect(component.getDraft()).toBeNull()
        expect(onMutate).toHaveBeenCalledTimes(1)
    })

    it.each([
        ['refuses new times', { start: `${DAY}T09:30`, end: `${DAY}T10:30` }, false],
        ['accepts a new title', { title: 'Renamed' }, true]
    ])('%s from the event panel', async (_, changes, accepted) => {
        const onMutate = vi.fn()
        const { container, component } = render(EventPanelScheduler, {
            initial: [review, standup, input('clash', `${DAY}T12:00`, `${DAY}T12:30`)],
            date: anchor,
            custom: true,
            onMutate,
            changes,
            rules: { allowOverlap: false }
        })
        await wait(60)
        tap(chip(container, 'standup'))
        await settle()
        container.querySelector<HTMLElement>('[data-probe-change]')!.click()
        await settle()
        expect(component.getChanged()).toBe(accepted)
        expect(onMutate).toHaveBeenCalledTimes(accepted ? 1 : 0)
    })

    it('answers a plugin that commits on its own', async () => {
        let context!: InteractionContext
        const plugin: InteractionPlugin = {
            name: 'probe',
            attach: (given) => () => void (context = given)
        }
        const { saved } = await open({ ...strict, interactions: [plugin] })
        const before = context.getEvent('review')!
        const start = startOfDay(anchor).set({ hour: 12 })
        const after = { ...before, start, end: start.add({ hours: 1 }) }
        const change = { kind: 'move', eventId: 'review', before, after } as const
        expect(context.checkPlacement(change)).toBe('overlap')
        expect(context.commit(change)).toBe(false)
        expect(saved()).toEqual([])
    })
})

describe('whole-day cells', () => {
    const cells = (container: Element, day: string) =>
        container.querySelector<HTMLElement>(`[data-sch-day="${day}"][data-sch-day-index]`)!

    it('refuses an all-day event dropped on another in the all-day row', async () => {
        const { container, saved } = await open({
            allowOverlap: false,
            events: [
                input('trip', '2026-09-08', '2026-09-09', { allDay: true }),
                input('fair', '2026-09-10', '2026-09-11', { allDay: true }),
                review
            ]
        })
        const row = (day: number) =>
            centre(container.querySelector(`[data-sch-day-index="${day}"][data-sch-all-day]`)!)
        const target = wrapper(container, 'trip')
        await hold(target, centre(target), row(3))
        expect(refusedGrid(container)).not.toBeNull()
        target.dispatchEvent(pointer('pointerup', row(3)))
        await settle()
        expect(saved()).toEqual([])
        await drag(target, centre(target), row(2))
        expect(saved()).toHaveLength(1)
    })

    it('refuses a move in the month view', async () => {
        const { container, saved } = await open({
            view: 'month',
            allowOverlap: false,
            events: [review, input('other', '2026-09-10T09:30', '2026-09-10T10:30')]
        })
        const target = wrapper(container, 'review')
        const to = centre(cells(container, '2026-09-10'))
        await hold(target, centre(target), to)
        expect(refusedGrid(container)?.hasAttribute('data-sch-month-grid')).toBe(true)
        target.dispatchEvent(pointer('pointerup', to))
        await settle()
        expect(saved()).toEqual([])
        await drag(target, centre(target), centre(cells(container, '2026-09-11')))
        expect(saved()).toHaveLength(1)
    })
})

it('places events anywhere without the rules', async () => {
    const { container, saved, at } = await open({ events: [review, standup], businessHours })
    await drag(wrapper(container, 'review'), at(555), at(735))
    expect(saved()).toHaveLength(1)
    await drag(grid(container), at(60), at(120))
    expect(saved()).toHaveLength(2)
})

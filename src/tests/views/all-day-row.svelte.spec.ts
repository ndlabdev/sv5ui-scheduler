import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { render } from 'vitest-browser-svelte'
import { Scheduler } from '../../lib/index.js'
import type { EventInput } from '../../lib/types/event.types.js'
import type { Mutation } from '../../lib/types/mutation.types.js'
import DragSourceScheduler from '../fixtures/DragSourceScheduler.svelte'
import {
    ZONE,
    anchor,
    animationsDone,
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
    wait
} from '../fixtures/dom.js'

const review = input('review', '2026-09-09T09:00', '2026-09-09T10:00')
const wholeDay = (count: number, day = 9): EventInput[] =>
    Array.from({ length: count }, (_, i) =>
        input(`all${i}`, `2026-09-0${day}`, `2026-09-${day + 1}`, { allDay: true })
    )

async function open(props: Record<string, unknown> = {}) {
    const onMutate = vi.fn()
    const onSelectSlot = vi.fn()
    const screen = render(Scheduler, {
        props: { timeZone: ZONE, date: anchor, events: [], onMutate, onSelectSlot, ...props }
    })
    screen.container.style.height = '700px'
    await wait(60)
    const { container } = screen
    return {
        container,
        onSelectSlot,
        row: () => container.querySelector<HTMLElement>('[data-sch-all-day-row]'),
        cell: (index: number) =>
            container.querySelector<HTMLElement>(
                `[data-sch-day-index="${index}"][data-sch-all-day]`
            )!,
        event: (id: string) => container.querySelector<HTMLElement>(`[data-sch-event="${id}"]`)!,
        ghost: () => container.querySelector<HTMLElement>('[data-sch-ghost]'),
        saved: () => onMutate.mock.calls.map(([mutation]) => mutation as Mutation)
    }
}

const times = (mutation: Mutation) => [iso(mutation.after!.start), iso(mutation.after!.end)]

describe('when the all-day row is drawn', () => {
    it('always, unless told otherwise', async () => {
        for (const view of ['week', 'day']) {
            const { row } = await open({ view })
            expect(row()).not.toBeNull()
        }
    })

    it('only while it holds something with auto', async () => {
        expect((await open({ allDayRow: 'auto' })).row()).toBeNull()
        const held = await open({ allDayRow: 'auto', events: wholeDay(1) })
        expect(held.row()).not.toBeNull()
    })

    it('never with false', async () => {
        const { row, event } = await open({ allDayRow: false, events: [...wholeDay(1), review] })
        expect(row()).toBeNull()
        expect(event('all0')).toBeNull()
        expect(event('review')).not.toBeNull()
    })
})

describe('dropping and creating in the all-day row', () => {
    it('turns a timed event dropped on the empty row all-day', async () => {
        const { event, cell, saved } = await open({ events: [review] })
        await drag(event('review'), centre(event('review')), centre(cell(3)))
        expect(saved()).toHaveLength(1)
        expect(saved()[0].after!.allDay).toBe(true)
        expect(times(saved()[0])).toEqual(['2026-09-10T00:00', '2026-09-11T00:00'])
    })

    it('creates an all-day event by dragging across the row', async () => {
        const { cell, saved } = await open()
        await drag(cell(1), centre(cell(1)), centre(cell(3)))
        expect(saved().map((mutation) => mutation.kind)).toEqual(['create'])
        expect(saved()[0].after!.allDay).toBe(true)
        expect(times(saved()[0])).toEqual(['2026-09-08T00:00', '2026-09-11T00:00'])
    })

    it('reports a click on an empty cell and creates nothing', async () => {
        const { cell, saved, onSelectSlot } = await open()
        tap(cell(2))
        await settle()
        expect(onSelectSlot).toHaveBeenCalledTimes(1)
        expect(onSelectSlot.mock.calls[0][0].allDay).toBe(true)
        expect(iso(onSelectSlot.mock.calls[0][0].start)).toBe('2026-09-09T00:00')
        expect(saved()).toEqual([])
    })

    it('keeps the row but creates nothing when creatable is off', async () => {
        const { cell, row, saved, ghost } = await open({ creatable: false })
        await drag(cell(1), centre(cell(1)), centre(cell(3)))
        expect(row()).not.toBeNull()
        expect(ghost()).toBeNull()
        expect(saved()).toEqual([])
    })

    it('takes an outside item on the empty row', async () => {
        const onMutate = vi.fn()
        const { container } = render(DragSourceScheduler, {
            item: { title: 'Outside' },
            onMutate,
            date: anchor,
            initial: []
        })
        await wait(60)
        const cell = container.querySelector('[data-sch-day-index="3"][data-sch-all-day]')!
        const handle = container.querySelector<HTMLElement>('[data-source]')!
        await drag(handle, centre(handle), centre(cell))
        expect(onMutate.mock.calls[0][0].after.allDay).toBe(true)
    })

    it('does not start creating from the scrollbar', async () => {
        const { container, ghost, saved } = await open()
        const area = container.querySelector<HTMLElement>('[data-scroll-area-root]')!
        area.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
        await wait(60)
        const bar = container.querySelector<HTMLElement>('[data-scroll-area-scrollbar]')!
        bar.setPointerCapture = () => {}
        const from = centre(bar)
        bar.dispatchEvent(pointer('pointerdown', from))
        bar.dispatchEvent(pointer('pointermove', { ...from, clientY: from.clientY + 80 }))
        await frame()
        expect(ghost()).toBeNull()
        bar.dispatchEvent(pointer('pointerup', from))
        await settle()
        expect(saved()).toEqual([])
    })
})

describe('the grid while the row changes height', () => {
    it.each([
        ['auto', []],
        ['always', wholeDay(1)]
    ])('stays under the pointer with %s', async (allDayRow, events) => {
        const { container, event, saved, row } = await open({
            allDayRow,
            events: [review, ...events]
        })
        const chip = event('review')
        const from = centre(chip)
        const top = () => column(container, '2026-09-10').getBoundingClientRect().top
        const before = top()
        chip.dispatchEvent(pointer('pointerdown', from))
        chip.dispatchEvent(pointer('pointermove', { ...from, clientY: from.clientY + 5 }))
        await settle()
        expect(row()).not.toBeNull()
        expect(top()).toBeCloseTo(before, 0)
        const target = {
            clientX: centre(column(container, '2026-09-10')).clientX,
            clientY: from.clientY
        }
        chip.dispatchEvent(pointer('pointermove', target))
        await settle()
        chip.dispatchEvent(pointer('pointerup', target))
        await settle()
        expect(times(saved()[0])).toEqual(['2026-09-10T09:00', '2026-09-10T10:00'])
        expect(top()).toBeCloseTo(before, 0)
    })

    it('reads the slots again when there is no room to scroll', async () => {
        const { container, event, saved } = await open({
            allDayRow: 'auto',
            events: [review],
            height: 1600
        })
        container.style.height = '1600px'
        await settle()
        const chip = event('review')
        const from = centre(chip)
        const slot = (minutes: number) => pointAt(column(container, '2026-09-10'), minutes)
        chip.dispatchEvent(pointer('pointerdown', { ...from, clientY: from.clientY - 16 }))
        chip.dispatchEvent(pointer('pointermove', slot(600)))
        await settle()
        chip.dispatchEvent(pointer('pointermove', slot(720)))
        await settle()
        chip.dispatchEvent(pointer('pointerup', slot(720)))
        await settle()
        expect(iso(saved()[0].after!.start)).toBe('2026-09-10T12:00')
    })

    it('finds the cells of a row that appeared during the drag', async () => {
        const { event, cell, saved, row } = await open({ allDayRow: 'auto', events: [review] })
        const chip = event('review')
        const from = centre(chip)
        chip.dispatchEvent(pointer('pointerdown', from))
        chip.dispatchEvent(pointer('pointermove', { ...from, clientY: from.clientY + 5 }))
        await settle()
        const target = centre(cell(4))
        chip.dispatchEvent(pointer('pointermove', target))
        await settle()
        chip.dispatchEvent(pointer('pointerup', target))
        await settle()
        expect(saved()[0].after!.allDay).toBe(true)
        expect(iso(saved()[0].after!.start)).toBe('2026-09-11T00:00')
        expect(row()).not.toBeNull()
    })
})

describe('more events than the row shows', () => {
    const shown = (root: Element) =>
        root.querySelectorAll('[data-sch-all-day-row] [data-sch-event]')

    it('collapses the rest behind a link that opens event details', async () => {
        const { container, row } = await open({ events: wholeDay(15) })
        expect(shown(container)).toHaveLength(3)
        expect(row()!.offsetHeight).toBeLessThan(130)
        const more = container.querySelector<HTMLElement>('[data-sch-more="2026-09-09"]')!
        expect(more.textContent?.trim()).toBe('+12')
        const box = more.getBoundingClientRect()
        const chips = [...shown(container)].map((chip) => chip.getBoundingClientRect().bottom)
        expect(box.top).toBeGreaterThanOrEqual(Math.max(...chips))
        expect(box.bottom).toBeLessThanOrEqual(row()!.getBoundingClientRect().bottom)
        more.click()
        await settle()
        const list = document.querySelector('[data-sch-more-list="2026-09-09"]')!
        expect(list.querySelectorAll('[data-sch-event-id]')).toHaveLength(15)
        list.querySelector<HTMLElement>('[data-sch-event-id="all14"]')!.click()
        await settle()
        expect(document.querySelector('[data-sch-detail="all14"]')).not.toBeNull()
        await animationsDone()
    })

    it.each([
        [5, {}, 5],
        [null, {}, 15],
        [3, { compactBreakpoint: 5000 }, 2],
        [1, { compactBreakpoint: 5000 }, 1]
    ])('with allDayMaxRows %s and %j shows %i', async (allDayMaxRows, extra, count) => {
        const { container } = await open({ events: wholeDay(15), allDayMaxRows, ...extra })
        expect(shown(container)).toHaveLength(count)
    })

    it('keeps the ghost visible when every lane is taken', async () => {
        const { event, cell, ghost, row } = await open({ events: [review, ...wholeDay(6)] })
        const chip = event('review')
        const from = centre(chip)
        const target = centre(cell(2))
        chip.dispatchEvent(pointer('pointerdown', from))
        chip.dispatchEvent(pointer('pointermove', target))
        await settle()
        const box = ghost()!.getBoundingClientRect()
        const bounds = row()!.getBoundingClientRect()
        expect(box.top).toBeGreaterThanOrEqual(bounds.top)
        expect(box.bottom).toBeLessThanOrEqual(bounds.bottom)
        chip.dispatchEvent(pointer('pointerup', target))
        await settle()
    })
})

describe('the all-day row from the keyboard', () => {
    it('is entered from the first slot, creates on Enter and is left downwards', async () => {
        const { container, saved, row } = await open({ dayStartHour: 8 })
        const target = grid(container)
        target.focus()
        await settle()
        for (const key of ['Home', 'ArrowUp', 'ArrowRight']) press(target, key)
        await settle()
        expect(row()!.querySelector('[data-sch-focus]')).not.toBeNull()
        press(target, 'Enter')
        await settle()
        expect(saved()[0]).toMatchObject({ kind: 'create', after: { allDay: true } })
        press(target, 'ArrowDown')
        await settle()
        expect(row()!.querySelector('[data-sch-focus]')).toBeNull()
        expect(container.querySelector('[data-sch-focus]')).not.toBeNull()
    })

    it('selects only whole-day events with Space', async () => {
        const events = [input('today', '2026-09-13T09:00', '2026-09-13T10:00')]
        const { container } = await open({ events })
        const target = grid(container)
        target.focus()
        for (const key of ['Home', 'ArrowUp', ' ']) press(target, key)
        await settle()
        expect(container.querySelector('[aria-pressed="true"]')).toBeNull()
    })

    it('is part of a single tab stop', async () => {
        const { container } = await open({ events: [...wholeDay(1), review] })
        expect(container.querySelectorAll('[role="application"]')).toHaveLength(1)
        expect(container.querySelectorAll('[tabindex="0"][role="application"]')).toHaveLength(1)
        expect(container.querySelectorAll('[data-sch-drop-target]')).toHaveLength(1)
    })

    it('shows the ring in the row and gives it the keys after a click there', async () => {
        const { container, cell, row } = await open()
        await userEvent.click(cell(1))
        expect(document.activeElement).toBe(grid(container))
        await userEvent.keyboard('{ArrowRight}')
        await settle()
        const ring = row()!.querySelector<HTMLElement>('[data-sch-focus]')!
        expect(ring.closest('[data-sch-day-index]')).toBe(cell(2))
        expect(getComputedStyle(ring).visibility).toBe('visible')
    })
})

import { parseZonedDateTime } from '@internationalized/date'
import { describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-svelte'
import { createRawSnippet } from 'svelte'
import type { EventInput } from '../../lib/types/event.types.js'
import type { InteractionPlugin } from '../../lib/types/interaction.types.js'
import type { Mutation } from '../../lib/types/mutation.types.js'
import { Scheduler } from '../../lib/index.js'
import { ZONE, anchor, grid, input, iso, pointer, press, settle, wait } from '../fixtures/dom.js'

type Setup = Record<string, unknown> & { events: EventInput[] }

async function open(props: Setup) {
    const onMutate = vi.fn()
    const screen = render(Scheduler, {
        props: { timeZone: ZONE, date: anchor, onMutate, ...props }
    })
    screen.container.style.height = '700px'
    await wait(60)
    const { container } = screen
    const chip = (id: string) =>
        container.querySelector<HTMLElement>(`[data-sch-event="${id}"] [data-sch-event-id]`)!
    const live = () =>
        container.querySelector('[aria-live="polite"][aria-atomic]')!.textContent!.trim()
    const ghost = () => container.querySelector<HTMLElement>('[data-sch-ghost]')
    const keys = async (...list: (string | [string, KeyboardEventInit])[]) => {
        for (const entry of list) {
            const [key, init] = typeof entry === 'string' ? [entry, {}] : entry
            press(document.activeElement!, key, { cancelable: true, ...init })
        }
        await settle()
    }
    const saved = () => onMutate.mock.calls.map(([mutation]) => mutation as Mutation)
    const update = async (next: Record<string, unknown>) => {
        await screen.rerender(next)
        await settle()
    }
    return {
        container,
        update,
        onMutate,
        chip,
        live,
        ghost,
        keys,
        saved,
        grid: () => grid(container)
    }
}

const review = input('review', '2026-09-09T09:00', '2026-09-09T10:00')
const span = (mutation: Mutation) => [iso(mutation.after!.start), iso(mutation.after!.end)]

describe('moving an event from the keyboard', () => {
    it('sends one move after any number of steps', async () => {
        const { chip, keys, saved, ghost, grid } = await open({ events: [review] })
        chip('review').focus()
        await keys('m')
        expect(ghost()).not.toBeNull()
        expect(document.activeElement).toBe(grid())
        await keys('ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowRight')
        expect(saved()).toEqual([])
        await keys('Enter')
        expect(saved().map((mutation) => mutation.kind)).toEqual(['move'])
        expect(span(saved()[0])).toEqual(['2026-09-10T10:30', '2026-09-10T11:30'])
        expect(ghost()).toBeNull()
    })

    it('starts from the event selected with Space, whichever slot of it has the focus', async () => {
        const { grid, keys, saved } = await open({
            events: [input('long', '2026-09-09T08:00', '2026-09-09T12:00')],
            view: 'day'
        })
        grid().focus()
        await keys('ArrowDown', ' ', 'm', 'ArrowUp', 'Enter')
        expect(span(saved()[0])).toEqual(['2026-09-09T07:30', '2026-09-09T11:30'])
    })

    it('leaves the event alone and sends nothing on Escape', async () => {
        const { chip, keys, saved, ghost, live, container } = await open({ events: [review] })
        const top = () =>
            container.querySelector<HTMLElement>('[data-sch-event="review"]')!.style.top
        const before = top()
        chip('review').focus()
        await keys('m', 'ArrowDown', 'ArrowRight', 'Escape')
        expect(ghost()).toBeNull()
        expect(top()).toBe(before)
        expect(live()).toBe('Cancelled')
        expect(saved()).toEqual([])
    })

    it('comes back to the event when a cancelled move had left the week', async () => {
        const { chip, keys, container } = await open({ events: [review] })
        chip('review').focus()
        await keys('m', 'PageDown')
        expect(container.querySelector('[data-sch-event="review"]')).toBeNull()
        await keys('Escape')
        expect(container.querySelector('[data-sch-event="review"]')).not.toBeNull()
    })

    it('carries the draft over the edge of the week and a whole period', async () => {
        const { chip, keys, saved } = await open({
            events: [input('sunday', '2026-09-13T09:00', '2026-09-13T10:00')]
        })
        chip('sunday').focus()
        await keys('m', 'ArrowRight', 'PageDown', 'Enter')
        expect(iso(saved()[0].after!.start)).toBe('2026-09-21T09:00')
    })

    it('skips hidden days', async () => {
        const { chip, keys, saved } = await open({
            events: [input('friday', '2026-09-11T09:00', '2026-09-11T10:00')],
            hiddenDays: [0, 6]
        })
        chip('friday').focus()
        await keys('m', 'ArrowRight', 'Enter')
        expect(iso(saved()[0].after!.start)).toBe('2026-09-14T09:00')
    })

    it('stops at the visible hours', async () => {
        const { chip, keys, saved } = await open({
            events: [review],
            dayStartHour: 8,
            dayEndHour: 18
        })
        chip('review').focus()
        await keys('m', 'ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowUp', 'Enter')
        expect(iso(saved()[0].after!.start)).toBe('2026-09-09T08:00')
    })

    it('moves by days and weeks in the month view and keeps the time', async () => {
        const { chip, keys, saved } = await open({
            events: [input('late', '2026-09-30T09:15', '2026-09-30T10:00')],
            view: 'month'
        })
        chip('late').focus()
        await keys('m', 'ArrowDown', 'ArrowRight', 'Enter')
        expect(saved()[0].kind).toBe('move')
        expect(saved()[0].after!.allDay).toBeFalsy()
        expect(span(saved()[0])).toEqual(['2026-10-08T09:15', '2026-10-08T10:00'])
    })

    it('moves an event in the all-day row by days', async () => {
        const { chip, keys, saved } = await open({
            events: [
                input('trip', '2026-09-08', '2026-09-10', { allDay: true }),
                input('conf', '2026-09-08T09:00', '2026-09-10T09:00')
            ]
        })
        chip('trip').focus()
        await keys('m', 'ArrowRight', 'Enter')
        chip('conf').focus()
        await keys('m', 'ArrowDown', 'ArrowLeft', 'Enter')
        expect(saved().map(span)).toEqual([
            ['2026-09-09T00:00', '2026-09-11T00:00'],
            ['2026-09-07T09:00', '2026-09-09T09:00']
        ])
        expect(saved()[1].after!.allDay).toBeFalsy()
    })

    it('follows the reading direction', async () => {
        const { chip, keys, saved } = await open({ events: [review], dir: 'rtl' })
        chip('review').focus()
        await keys('m', 'ArrowLeft', 'Enter')
        expect(iso(saved()[0].after!.start)).toBe('2026-09-10T09:00')
    })

    it('steps over the hour the clocks skip', async () => {
        const zone = 'America/New_York'
        const { chip, keys, saved } = await open({
            events: [input('early', '2026-03-08T01:00', '2026-03-08T01:30')],
            timeZone: zone,
            date: parseZonedDateTime(`2026-03-08T12:00[${zone}]`),
            view: 'day'
        })
        chip('early').focus()
        await keys('m', 'ArrowDown', 'ArrowDown', 'Enter')
        expect(span(saved()[0])).toEqual(['2026-03-08T03:00', '2026-03-08T03:30'])
    })

    it('keeps the focused slot in view', async () => {
        const { chip, keys, container } = await open({ events: [review] })
        chip('review').focus()
        await keys('m', ...Array.from({ length: 24 }, () => 'ArrowDown'))
        const ring = container.querySelector('[data-sch-focus]')!.getBoundingClientRect()
        const area = container.querySelector('[data-sch-scheduler]')!.getBoundingClientRect()
        expect(ring.bottom).toBeLessThanOrEqual(area.bottom + 1)
        expect(ring.top).toBeGreaterThan(area.top)
    })
})

describe('resizing an event from the keyboard', () => {
    it('moves the end with R and the start with Shift and R', async () => {
        const { chip, keys, saved, live } = await open({ events: [review] })
        chip('review').focus()
        await keys('r', 'ArrowDown', 'ArrowDown', 'Enter')
        expect(live()).toBe('review now ends at 11:00 AM')
        chip('review').focus()
        await keys(['R', { shiftKey: true }], 'ArrowUp', 'Enter')
        expect(live()).toBe('review now starts at 8:30 AM')
        expect(saved().map((mutation) => mutation.kind)).toEqual(['resize', 'resize'])
        expect(saved().map(span)).toEqual([
            ['2026-09-09T09:00', '2026-09-09T11:00'],
            ['2026-09-09T08:30', '2026-09-09T11:00']
        ])
    })

    it('reaches midnight and never goes past the start', async () => {
        const { chip, keys, saved } = await open({
            events: [input('late', '2026-09-09T22:00', '2026-09-09T23:00')]
        })
        chip('late').focus()
        await keys('r', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'Enter')
        chip('late').focus()
        await keys('r', ...Array.from({ length: 8 }, () => 'ArrowUp'), 'Enter')
        expect(saved().map(span)).toEqual([
            ['2026-09-09T22:00', '2026-09-10T00:00'],
            ['2026-09-09T22:00', '2026-09-09T22:30']
        ])
    })

    it('changes the last day in the month view', async () => {
        const { chip, keys, saved } = await open({
            events: [
                input('night', '2026-09-08T22:00', '2026-09-09T00:00'),
                input('trip', '2026-09-15', '2026-09-16', { allDay: true })
            ],
            view: 'month'
        })
        chip('trip').focus()
        await keys('r', 'ArrowRight', 'ArrowRight', 'Enter')
        chip('night').focus()
        await keys('r', 'ArrowRight', 'Enter')
        expect(saved().map(span)).toEqual([
            ['2026-09-15T00:00', '2026-09-18T00:00'],
            ['2026-09-08T22:00', '2026-09-10T00:00']
        ])
    })
})

describe('the keyboard mode', () => {
    it('says what is moving, where it is and that it was saved', async () => {
        const { chip, keys, live } = await open({ events: [review] })
        chip('review').focus()
        await keys('m')
        expect(live()).toBe('Moving review. Arrow keys to change, Enter to save, Escape to cancel')
        await keys('ArrowRight')
        expect(live()).toMatch(/Thursday, September 10, 2026, 9:00.*10:00/)
        await keys('Enter')
        expect(live()).toBe('Moved review to Thursday, September 10, 2026, 9:00 AM')
    })

    it('refuses a locked event and a read only occurrence, and says so', async () => {
        const { container, keys, live, ghost, saved } = await open({
            occurrenceEdit: false,
            events: [
                input('locked', '2026-09-09T09:00', '2026-09-09T10:00', { editable: false }),
                input('daily', '2026-09-10T09:00', '2026-09-10T10:00', {
                    recurrence: { freq: 'daily', count: 1 }
                })
            ]
        })
        for (const button of container.querySelectorAll<HTMLElement>('button[data-sch-event-id]')) {
            button.focus()
            for (const key of ['m', 'r']) {
                await keys(key)
                expect(live()).toContain('cannot be edited')
                expect(ghost()).toBeNull()
            }
        }
        expect(saved()).toEqual([])
    })

    it('ends when the pointer or Tab takes over', async () => {
        const { chip, keys, ghost, saved, container } = await open({ events: [review] })
        chip('review').focus()
        await keys('m', 'ArrowDown')
        const toolbar = container.querySelector<HTMLElement>('button[aria-label="Next"]')!
        toolbar.dispatchEvent(pointer('pointerdown', { clientX: 5, clientY: 5 }))
        await settle()
        expect(ghost()).toBeNull()

        chip('review').focus()
        await keys('m', 'ArrowDown')
        toolbar.focus()
        await settle()
        expect(ghost()).toBeNull()
        expect(saved()).toEqual([])
    })

    it('leaves shortcuts with a modifier and other scripts alone', async () => {
        const { chip, keys, ghost } = await open({ events: [review] })
        chip('review').focus()
        await keys(['r', { metaKey: true }], ['m', { ctrlKey: true }], ['m', { altKey: true }])
        expect(ghost()).toBeNull()
        await keys(['ь', { code: 'KeyM' }])
        expect(ghost()).not.toBeNull()
    })

    it('puts the event back when the save is refused', async () => {
        const onMutate = vi.fn().mockRejectedValue(new Error('no'))
        const { chip, keys, container } = await open({ events: [review], onMutate })
        const top = () =>
            container.querySelector<HTMLElement>('[data-sch-event="review"]')!.style.top
        const before = top()
        chip('review').focus()
        await keys('m', 'ArrowDown', 'Enter')
        await settle()
        expect(onMutate).toHaveBeenCalledTimes(1)
        expect(top()).toBe(before)
    })
})

describe('when the data changes during the keyboard mode', () => {
    it('saves over the version that arrived meanwhile', async () => {
        const { chip, keys, saved, update } = await open({ events: [review] })
        chip('review').focus()
        await keys('m', 'ArrowDown')
        await update({ events: [{ ...review, title: 'renamed', data: { version: 2 } }] })
        await keys('Enter')
        expect(saved()).toHaveLength(1)
        expect(saved()[0].after).toMatchObject({ title: 'renamed', data: { version: 2 } })
        expect(iso(saved()[0].after!.start)).toBe('2026-09-09T09:30')
    })

    it.each([
        ['was deleted', []],
        ['was locked', [{ ...review, editable: false }]]
    ])('saves nothing when the event %s', async (_, events) => {
        const { chip, keys, saved, update, ghost, live } = await open({ events: [review] })
        chip('review').focus()
        await keys('m', 'ArrowDown')
        await update({ events })
        await keys('Enter')
        expect(saved()).toEqual([])
        expect(ghost()).toBeNull()
        expect(live()).toBe('Cancelled')
    })

    it('saves in a week whose source does not hold the event', async () => {
        const source = vi.fn(async ({ range }: { range: { start: { toString(): string } } }) =>
            iso(range.start) === '2026-09-07T00:00' ? [review] : []
        )
        const { chip, keys, saved } = await open({ events: [], source })
        chip('review').focus()
        await keys('m', 'PageDown')
        await wait(60)
        await keys('Enter')
        expect(source).toHaveBeenCalledTimes(2)
        expect(span(saved()[0])).toEqual(['2026-09-16T09:00', '2026-09-16T10:00'])
        expect(chip('review')).not.toBeNull()
    })

    it('follows an event whose id the server replaces', async () => {
        const answers: ((value: EventInput) => void)[] = []
        const onMutate = vi.fn(
            (mutation: Mutation) =>
                new Promise<EventInput>((resolve) => {
                    answers.push((value) => resolve({ ...mutation.after!, ...value }))
                })
        )
        const { grid, keys, container } = await open({ events: [], onMutate, view: 'day' })
        grid().focus()
        await keys('Enter', ' ', 'm', 'ArrowDown')
        answers[0]({ id: 'server' } as EventInput)
        await settle()
        expect(container.querySelector('[data-sch-event="server"]')).not.toBeNull()
        await keys('Enter')
        expect(onMutate.mock.calls.map(([mutation]) => [mutation.kind, mutation.eventId])).toEqual([
            ['create', expect.stringMatching(/^event-/)],
            ['move', 'server']
        ])
        expect(container.querySelectorAll('[data-sch-event]')).toHaveLength(1)
    })

    it('survives new interactions from the application', async () => {
        const plugin = (): InteractionPlugin => ({ name: 'extra', attach: () => () => undefined })
        const { chip, keys, saved, update, ghost } = await open({
            events: [review],
            interactions: [plugin()]
        })
        chip('review').focus()
        await keys('m', 'ArrowDown')
        await update({ interactions: [plugin()] })
        expect(ghost()).not.toBeNull()
        await keys('ArrowDown', 'Enter')
        expect(iso(saved()[0].after!.start)).toBe('2026-09-09T10:00')
    })

    it('ends when the view goes away', async () => {
        const { chip, keys, saved, update, ghost, grid } = await open({ events: [review] })
        chip('review').focus()
        await keys('m', 'ArrowDown')
        await update({ view: 'month' })
        expect(ghost()).toBeNull()
        grid().focus()
        await keys('Enter')
        expect(saved().map((mutation) => mutation.kind)).toEqual(['create'])
    })
})

describe('the edges of the keyboard mode', () => {
    it('leaves M and R to a text field inside a custom event', async () => {
        const event = createRawSnippet(() => ({ render: () => '<input data-probe />' }))
        const { container, keys, ghost } = await open({ events: [review], event })
        container.querySelector<HTMLInputElement>('[data-probe]')!.focus()
        await keys('m', 'r')
        expect(ghost()).toBeNull()
        expect(document.activeElement).toBe(container.querySelector('[data-probe]'))
    })

    it('does nothing without a selected event', async () => {
        const { grid, keys, ghost, saved } = await open({ events: [review] })
        grid().focus()
        await keys('m', 'r')
        expect(ghost()).toBeNull()
        expect(saved()).toEqual([])
    })

    it('goes to the end of an event that ends in another week', async () => {
        const { chip, keys, saved, container } = await open({
            events: [input('long', '2026-09-12', '2026-09-17', { allDay: true })]
        })
        chip('long').focus()
        await keys('r')
        expect(container.querySelector('[data-sch-day="2026-09-16"]')).not.toBeNull()
        await keys('ArrowRight', 'Enter')
        expect(span(saved()[0])).toEqual(['2026-09-12T00:00', '2026-09-18T00:00'])
    })

    it('stays in the week when a page would pull the end before the start', async () => {
        const { chip, keys, saved, container } = await open({ events: [review] })
        chip('review').focus()
        await keys('r', 'PageUp')
        expect(container.querySelector('[data-sch-day="2026-09-09"]')).not.toBeNull()
        await keys('ArrowDown', 'Enter')
        expect(span(saved()[0])).toEqual(['2026-09-09T09:00', '2026-09-09T10:30'])
    })

    it('keeps the day of the month when paging the month view', async () => {
        const { chip, keys, saved } = await open({ events: [review], view: 'month' })
        chip('review').focus()
        await keys('m', 'PageDown', 'Enter')
        expect(iso(saved()[0].after!.start)).toBe('2026-10-09T09:00')
    })

    it('stays in the all-day row after an all-day event was moved', async () => {
        const { chip, keys, live } = await open({
            events: [input('trip', '2026-09-08', '2026-09-10', { allDay: true })]
        })
        chip('trip').focus()
        await keys('m', 'ArrowRight', 'Enter')
        expect(live()).toBe('Moved trip to Wednesday, September 9, 2026')
        await keys('Escape', 'ArrowRight')
        expect(live()).toBe('Thursday, September 10, 2026, All day')
        await keys('ArrowDown')
        expect(live()).toBe('Thursday, September 10, 2026, 12:00 AM')
    })

    it('leaves the keys of the browser alone', async () => {
        const { chip, keys, ghost } = await open({ events: [review] })
        chip('review').focus()
        await keys('m')
        const reload = new KeyboardEvent('keydown', { key: 'F5', bubbles: true, cancelable: true })
        document.activeElement!.dispatchEvent(reload)
        expect(reload.defaultPrevented).toBe(false)
        expect(ghost()).not.toBeNull()
    })

    it('ignores an all-day event while the row is hidden', async () => {
        const { keys, saved, ghost, update, chip } = await open({
            events: [input('trip', '2026-09-08', '2026-09-10', { allDay: true })],
            view: 'month'
        })
        chip('trip').click()
        await update({ view: 'week', allDayRow: false })
        document.querySelector<HTMLElement>('[role="application"]')!.focus()
        await keys('m', 'ArrowRight')
        expect(ghost()).toBeNull()
        expect(saved()).toEqual([])
    })

    it('does not save when nothing changed', async () => {
        const { chip, keys, saved, live } = await open({ events: [review] })
        chip('review').focus()
        await keys('m', 'ArrowDown', 'ArrowUp', 'Enter')
        expect(saved()).toEqual([])
        expect(live()).toBe('Cancelled')
    })
})

import { describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-svelte'
import type { SchedulerProps } from '../../lib/components/Scheduler/scheduler.types.js'
import type { EventInput } from '../../lib/types/event.types.js'
import type { Mutation } from '../../lib/types/mutation.types.js'
import type { OccurrenceChange } from '../../lib/types/occurrence.types.js'
import { Scheduler } from '../../lib/index.js'
import EventPanelScheduler from '../fixtures/EventPanelScheduler.svelte'
import {
    ZONE,
    anchor,
    column,
    drag,
    grid,
    input,
    iso,
    pointAt,
    press,
    settle,
    tap,
    wait
} from '../fixtures/dom.js'

const standup = input('standup', '2026-09-07T09:00', '2026-09-07T10:00', {
    recurrence: { freq: 'daily', count: 5 }
})
const WEDNESDAY = 'standup@2026-09-09T02:00:00.000Z'

const live = (root: Element) =>
    root.querySelector('[aria-live="polite"][aria-atomic]')!.textContent!.trim()
const wrapper = (root: Element, id: string) =>
    root.querySelector<HTMLElement>(`[data-sch-event="${id}"]`)!
const chip = (root: Element, id: string) =>
    wrapper(root, id).querySelector<HTMLElement>('[data-sch-event-id]')!
const question = () =>
    document
        .querySelector<HTMLElement>('[data-sch-occurrence-question]')
        ?.closest<HTMLElement>('[role="dialog"][data-state="open"]') ?? null
const choices = () => [...question()!.querySelectorAll<HTMLElement>('[role="radio"]')]
const button = (name: string) =>
    [...question()!.querySelectorAll('button')].find((item) => item.textContent?.trim() === name)!

async function asked() {
    await expect.poll(() => question()).not.toBeNull()
}

async function answer(choice: number, confirm = 'Save') {
    await asked()
    choices()[choice].click()
    await settle()
    button(confirm).click()
    await expect.poll(() => document.querySelector('[data-sch-occurrence-question]')).toBeNull()
}

const shown = (root: Element) =>
    [...root.querySelectorAll<HTMLElement>('[data-sch-event]')]
        .map((item) => item.closest<HTMLElement>('[data-sch-day]')!.dataset.schDay!.slice(8))
        .sort()

async function open(props: Partial<SchedulerProps> = {}) {
    const onMutate = vi.fn()
    const screen = render(Scheduler, {
        props: { timeZone: ZONE, date: anchor, onMutate, events: [standup], ...props }
    })
    const { container } = screen
    container.style.height = '1400px'
    await wait(60)
    const saved = () => onMutate.mock.calls.map(([mutation]) => mutation as Mutation)
    const at = (minutes: number, day = '2026-09-09') => pointAt(column(container, day), minutes)
    const dragLater = () => drag(wrapper(container, WEDNESDAY), at(555), at(675))
    return { container, saved, at, dragLater }
}

describe('dragging an occurrence', () => {
    it('asks, keeps the ghost meanwhile and saves only that one by default', async () => {
        const { container, saved, dragLater } = await open()
        await dragLater()
        await asked()
        expect(choices().map((item) => item.getAttribute('aria-checked'))).toEqual([
            'true',
            'false',
            'false'
        ])
        expect(container.querySelector('[data-sch-ghost]')).not.toBeNull()
        expect(saved()).toEqual([])
        expect(live(container)).toBe('')
        await answer(0)
        expect(container.querySelector('[data-sch-ghost]')).toBeNull()
        expect(saved()).toHaveLength(1)
        const [{ kind, after }] = saved()
        expect(kind).toBe('create')
        expect(after).toMatchObject({ id: WEDNESDAY, seriesId: 'standup' })
        expect([iso(after!.start), iso(after!.originalStart!)]).toEqual([
            '2026-09-09T11:00',
            '2026-09-09T09:00'
        ])
        expect(shown(container)).toEqual(['07', '08', '09', '10', '11'])
        expect(live(container)).toContain('Moved standup')

        await drag(
            wrapper(container, WEDNESDAY),
            pointAt(column(container, '2026-09-09'), 675),
            pointAt(column(container, '2026-09-09'), 795)
        )
        expect(question()).toBeNull()
        expect(saved()[1]).toMatchObject({ kind: 'move', eventId: WEDNESDAY })
    })

    it('splits the series for this and following', async () => {
        const { container, saved, dragLater } = await open()
        await dragLater()
        await answer(1)
        const [{ kind, after, related }] = saved()
        expect(kind).toBe('create')
        expect(after!.recurrence?.count).toBe(3)
        expect(iso(after!.start)).toBe('2026-09-09T11:00')
        expect(related).toHaveLength(1)
        expect(related![0]).toMatchObject({ kind: 'update', eventId: 'standup' })
        expect(related![0].after!.recurrence?.count).toBe(2)
        expect(shown(container)).toEqual(['07', '08', '09', '10', '11'])
    })

    it('moves every occurrence for all events', async () => {
        const { container, saved, dragLater } = await open()
        await dragLater()
        await answer(2)
        expect(saved()).toHaveLength(1)
        expect(saved()[0]).toMatchObject({ kind: 'move', eventId: 'standup' })
        expect(iso(saved()[0].after!.start)).toBe('2026-09-07T11:00')
        expect(shown(container)).toHaveLength(5)
    })

    it('puts everything back when the question is cancelled', async () => {
        const { container, saved, dragLater } = await open()
        for (const cancel of [
            () => button('Cancel').click(),
            () => press(document.activeElement!, 'Escape')
        ]) {
            await dragLater()
            await asked()
            cancel()
            await expect.poll(() => question()).toBeNull()
            expect(container.querySelector('[data-sch-ghost]')).toBeNull()
            expect(live(container)).toBe('Cancelled')
            expect(chip(container, WEDNESDAY).textContent).toContain('9:00')
        }
        expect(saved()).toEqual([])
    })

    it('restores the series when saving fails', async () => {
        const { container, dragLater } = await open({
            onMutate: () => Promise.reject(new Error('offline'))
        })
        for (const choice of [0, 1, 2]) {
            await dragLater()
            await answer(choice)
            await settle()
            expect(shown(container)).toEqual(['07', '08', '09', '10', '11'])
            expect(chip(container, WEDNESDAY).textContent).toContain('9:00')
            expect(live(container)).toContain('Could not save')
        }
    })

    it('does not ask about a move the rule cannot follow', async () => {
        const secondWednesday = input('review', '2026-09-09T09:00', '2026-09-09T10:00', {
            recurrence: { freq: 'monthly', byDay: [{ day: 3, ordinal: 2 }] }
        })
        const { container, saved, at } = await open({ events: [secondWednesday] })
        const id = 'review@2026-09-09T02:00:00.000Z'
        await drag(wrapper(container, id), at(555), at(555, '2026-09-10'))
        expect(question()).toBeNull()
        expect(saved()).toHaveLength(1)
        expect(saved()[0].after).toMatchObject({ seriesId: 'review' })
    })
})

describe('occurrenceEdit', () => {
    it('keeps occurrences read only when it is false', async () => {
        const { container, saved, dragLater } = await open({ occurrenceEdit: false })
        await dragLater()
        expect(question()).toBeNull()
        expect(saved()).toEqual([])
        tap(chip(container, WEDNESDAY))
        await settle()
        expect(document.querySelector('[data-sch-detail]')).not.toBeNull()
        expect(document.querySelector('[data-sch-detail] [aria-label="Delete event"]')).toBeNull()
    })

    it.each([
        ['occurrence', 'create'],
        ['following', 'create'],
        ['series', 'move']
    ] as const)('applies %s without asking', async (occurrenceEdit, kind) => {
        const { saved, dragLater } = await open({ occurrenceEdit })
        await dragLater()
        expect(question()).toBeNull()
        expect(saved().map((mutation) => mutation.kind)).toEqual([kind])
    })

    it('lets a function decide, with everything it needs to know', async () => {
        const decide = vi.fn<(change: OccurrenceChange) => false>(() => false)
        const { container, saved, dragLater } = await open({ occurrenceEdit: decide })
        await dragLater()
        expect(saved()).toEqual([])
        expect(live(container)).toContain('cannot be edited')
        expect(decide).toHaveBeenCalledTimes(1)
        const [change] = decide.mock.calls[0]
        expect(change.scopes).toEqual(['occurrence', 'following', 'series'])
        expect(change.series.id).toBe('standup')
        expect(change.occurrence.id).toBe(WEDNESDAY)
        expect(iso(change.after!.start)).toBe('2026-09-09T11:00')
    })

    it('does not claim a deletion that the function refused', async () => {
        const { container, saved } = await open({ detail: false, occurrenceEdit: () => false })
        tap(chip(container, WEDNESDAY))
        await settle()
        press(grid(container), 'Delete')
        await settle()
        expect(saved()).toEqual([])
        expect(live(container)).toBe('standup cannot be edited')
    })

    it('refuses a change the fixed choice cannot express', async () => {
        const monthly = input('review', '2026-09-09T09:00', '2026-09-09T10:00', {
            recurrence: { freq: 'monthly', byMonthDay: [9] }
        })
        const { container, saved, at } = await open({
            events: [monthly],
            occurrenceEdit: 'series'
        })
        const id = 'review@2026-09-09T02:00:00.000Z'
        await drag(wrapper(container, id), at(555), at(555, '2026-09-10'))
        expect(saved()).toEqual([])
        expect(live(container)).toContain('cannot be edited')
    })
})

describe('placement rules', () => {
    const busy = input('busy', '2026-09-10T11:00', '2026-09-10T12:00')

    it('are asked again for every occurrence the choice moves', async () => {
        const { container, saved, dragLater } = await open({
            events: [standup, busy],
            allowOverlap: false
        })
        await dragLater()
        await answer(2)
        expect(saved()).toEqual([])
        expect(live(container)).toContain('another event is at this time')
        await dragLater()
        await answer(0)
        expect(saved()).toHaveLength(1)
    })
})

describe('the keyboard', () => {
    it('moves an occurrence, answers the question and returns to the grid', async () => {
        const { container, saved } = await open()
        chip(container, WEDNESDAY).focus()
        press(chip(container, WEDNESDAY), 'm')
        await settle()
        press(grid(container), 'ArrowDown')
        press(grid(container), 'Enter')
        await asked()
        await expect.poll(() => question()!.contains(document.activeElement)).toBe(true)
        button('Save').click()
        await expect.poll(() => question()).toBeNull()
        await expect.poll(() => document.activeElement).toBe(grid(container))
        expect(saved()).toHaveLength(1)
        expect(iso(saved()[0].after!.start)).toBe('2026-09-09T09:30')
    })
})

describe('deleting an occurrence', () => {
    it('asks for the Delete key too, and cancelling gives the focus back', async () => {
        const { container, saved } = await open({ detail: false })
        tap(chip(container, WEDNESDAY))
        await settle()
        grid(container).focus()
        press(grid(container), 'Delete')
        await asked()
        button('Cancel').click()
        await expect.poll(() => question()).toBeNull()
        await expect.poll(() => document.activeElement).toBe(grid(container))
        expect(saved()).toEqual([])
        expect(shown(container)).toHaveLength(5)
    })

    it('returns to the event when a question from its card is cancelled', async () => {
        const { container } = await open()
        await askToDelete(container)
        press(document.activeElement!, 'Escape')
        await expect.poll(() => question()).toBeNull()
        await expect.poll(() => container.contains(document.activeElement)).toBe(true)
        await expect.poll(() => document.activeElement).toBe(chip(container, WEDNESDAY))
    })

    async function askToDelete(container: HTMLElement) {
        tap(chip(container, WEDNESDAY))
        await settle()
        document
            .querySelector<HTMLElement>('[data-sch-detail] [aria-label="Delete event"]')!
            .click()
        await asked()
    }

    it.each([
        [0, ['07', '08', '10', '11']],
        [1, ['07', '08']],
        [2, []]
    ])('removes what choice %i says', async (choice, days) => {
        const { container, saved } = await open()
        await askToDelete(container)
        expect(question()!.textContent).toContain('Delete recurring event')
        await answer(choice, 'Delete')
        expect(saved()).toHaveLength(1)
        expect(shown(container)).toEqual(days)
        expect(live(container)).toContain('Deleted standup')
    })

    it('deletes a replaced occurrence without bringing the original back', async () => {
        const replaced = input(WEDNESDAY, '2026-09-09T11:00', '2026-09-09T12:00', {
            seriesId: 'standup',
            originalStart: '2026-09-09T09:00'
        })
        const { container, saved } = await open({ events: [standup, replaced] })
        expect(shown(container)).toHaveLength(5)
        tap(chip(container, WEDNESDAY))
        await settle()
        document
            .querySelector<HTMLElement>('[data-sch-detail] [aria-label="Delete event"]')!
            .click()
        await settle()
        expect(question()).toBeNull()
        expect(saved()).toHaveLength(1)
        expect(saved()[0]).toMatchObject({ kind: 'delete', related: [{ eventId: 'standup' }] })
        expect(shown(container)).toEqual(['07', '08', '10', '11'])
    })
})

describe('eventPanel', () => {
    it('updates an occurrence through the question', async () => {
        const onMutate = vi.fn()
        const { container, component } = render(EventPanelScheduler, {
            initial: [standup],
            date: anchor,
            custom: true,
            changes: { title: 'Retro' },
            onMutate
        })
        await wait(60)
        tap(chip(container, WEDNESDAY))
        await settle()
        document.querySelector<HTMLElement>('[data-probe-change]')!.click()
        await answer(0)
        expect(component.getChanged()).toBe(true)
        expect(onMutate).toHaveBeenCalledTimes(1)
        expect(chip(container, WEDNESDAY).textContent).toContain('Retro')
        expect(component.getEvents()).toHaveLength(2)
    })
})

describe('with a source', () => {
    it('does not bring the original back after moving away and returning', async () => {
        const source = vi.fn(async (): Promise<EventInput[]> => [standup])
        const { container, at } = await open({
            events: undefined,
            source,
            occurrenceEdit: 'occurrence'
        })
        await expect.poll(() => shown(container)).toHaveLength(5)
        await drag(wrapper(container, WEDNESDAY), at(555), at(675, '2026-09-13'))
        expect(shown(container)).toEqual(['07', '08', '10', '11', '13'])
        const [previous, next] = [
            container.querySelector<HTMLElement>('[aria-label="Previous"]')!,
            container.querySelector<HTMLElement>('[aria-label="Next"]')!
        ]
        next.click()
        await settle()
        previous.click()
        await settle()
        expect(shown(container)).toEqual(['07', '08', '10', '11', '13'])
    })
})

import { createRawSnippet, type ComponentProps } from 'svelte'
import { describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-svelte'
import type { EventInput } from '../../lib/types/event.types.js'
import type { EventSourceFn } from '../../lib/types/source.types.js'
import type { Mutation } from '../../lib/types/mutation.types.js'
import HistoryScheduler from '../fixtures/HistoryScheduler.svelte'
import {
    ZONE,
    anchor,
    column,
    drag,
    grid,
    input,
    pointAt,
    press,
    settle,
    tap,
    wait
} from '../fixtures/dom.js'

const review = input('review', '2026-09-09T09:00', '2026-09-09T10:00')
const other = input('other', '2026-09-10T09:00', '2026-09-10T10:00')
const standup = input('standup', '2026-09-07T09:00', '2026-09-07T10:00', {
    recurrence: { freq: 'daily', count: 5 }
})
const WEDNESDAY = 'standup@2026-09-09T02:00:00.000Z'

async function open(props: Partial<ComponentProps<typeof HistoryScheduler>> = {}) {
    const onMutate = vi.fn<(mutation: Mutation) => Promise<void> | void>()
    const screen = render(HistoryScheduler, {
        props: {
            timeZone: ZONE,
            date: anchor,
            ...(props.source ? {} : { initial: [review, other] }),
            onMutate,
            ...props
        }
    })
    await wait(60)
    const { container, component } = screen
    const event = (id: string) => container.querySelector<HTMLElement>(`[data-sch-event="${id}"]`)
    const chip = (id: string) => event(id)!.querySelector<HTMLElement>('[data-sch-event-id]')!
    const place = (id: string) => {
        const element = event(id)
        const day = element?.closest<HTMLElement>('[data-sch-day]')?.dataset.schDay?.slice(8)
        return element ? `${day} ${element.style.top}` : null
    }
    const live = () =>
        container.querySelector('[aria-live="polite"][aria-atomic]')!.textContent!.trim()
    const at = (minutes: number, day = '2026-09-09') => pointAt(column(container, day), minutes)
    const move = (id = 'review', day = '2026-09-11') =>
        drag(event(id)!, at(555), pointAt(column(container, day), 675))
    const shortcut = async (init: KeyboardEventInit = {}, target = document.activeElement!) => {
        press(target, 'z', { code: 'KeyZ', ctrlKey: true, cancelable: true, ...init })
        await settle()
    }
    const saved = () =>
        onMutate.mock.calls.map(([{ kind, origin, eventId }]) => `${origin} ${kind} ${eventId}`)
    const button = (name: 'undo' | 'redo') =>
        container.querySelector<HTMLButtonElement>(`[data-probe-${name}]`)!
    return {
        ...{ screen, container, component, onMutate, event, chip, place, live, at, move },
        ...{ shortcut, saved, button, focusGrid: () => grid(container).focus() }
    }
}

describe('from the keyboard', () => {
    it('takes a drag back and makes it again, and says so', async () => {
        const { move, place, shortcut, saved, live, focusGrid } = await open()
        const before = place('review')
        await move()
        const after = place('review')
        expect(after).not.toBe(before)
        focusGrid()
        await shortcut()
        expect(place('review')).toBe(before)
        expect(live()).toBe('Undid the change to review')
        await shortcut({ shiftKey: true, key: 'Z' })
        expect(place('review')).toBe(after)
        expect(live()).toBe('Redid the change to review')
        expect(saved()).toEqual(['user move review', 'undo move review', 'redo move review'])
    })

    it('works with Cmd and on a keyboard layout without Latin letters', async () => {
        const { move, place, shortcut, focusGrid } = await open()
        const before = place('review')
        await move()
        const after = place('review')
        focusGrid()
        await shortcut({ ctrlKey: false, metaKey: true, key: 'я' })
        expect(place('review')).toBe(before)
        await shortcut({ ctrlKey: false, metaKey: true, shiftKey: true, key: 'Я' })
        expect(place('review')).toBe(after)
        await shortcut({ altKey: true })
        await shortcut({ ctrlKey: false })
        expect(place('review')).toBe(after)
    })

    it('works straight after a drag', async () => {
        const { move, place, shortcut } = await open()
        const before = place('review')
        await move()
        await shortcut()
        expect(place('review')).toBe(before)
    })

    it('brings back an event right after Delete, and again after a redo', async () => {
        const { chip, event, shortcut } = await open()
        tap(chip('review'))
        chip('review').focus()
        await settle()
        press(chip('review'), 'Delete', { cancelable: true })
        await settle()
        expect(event('review')).toBeNull()
        await shortcut()
        expect(event('review')).not.toBeNull()
        await shortcut({ shiftKey: true })
        expect(event('review')).toBeNull()
        await shortcut()
        expect(event('review')).not.toBeNull()
    })

    it('brings back an event deleted from its popover', async () => {
        const { chip, event, shortcut } = await open()
        chip('review').focus()
        tap(chip('review'))
        await expect
            .poll(() => document.querySelector<HTMLElement>('[aria-label="Delete event"]'))
            .not.toBeNull()
        document.querySelector<HTMLElement>('[aria-label="Delete event"]')!.click()
        await expect.poll(() => event('review')).toBeNull()
        await wait(300)
        await shortcut()
        expect(event('review')).not.toBeNull()
    })

    it('brings back an event deleted from its panel', async () => {
        const { chip, event, shortcut } = await open({ detail: 'slideover' })
        const panel = () => document.querySelector<HTMLElement>('[data-sch-event-panel]')
        chip('review').focus()
        tap(chip('review'))
        await expect.poll(panel).not.toBeNull()
        const remove = [...document.querySelectorAll('button')].find(
            ({ textContent }) => textContent?.trim() === 'Delete event'
        )!
        remove.focus()
        remove.click()
        await expect.poll(panel).toBeNull()
        await settle()
        await shortcut()
        expect(event('review')).not.toBeNull()
    })

    it('brings back an occurrence deleted after the question', async () => {
        const { chip, event, shortcut } = await open({ initial: [standup] })
        const save = () =>
            [
                ...(document
                    .querySelector('[data-sch-occurrence-question]')
                    ?.closest('[role="dialog"]')
                    ?.querySelectorAll('button') ?? [])
            ].find(({ textContent }) => textContent?.trim() === 'Delete')
        chip(WEDNESDAY).focus()
        tap(chip(WEDNESDAY))
        await settle()
        press(chip(WEDNESDAY), 'Delete', { cancelable: true })
        await expect.poll(save).toBeDefined()
        save()!.click()
        await expect.poll(() => document.querySelector('[data-sch-occurrence-question]')).toBeNull()
        await settle()
        expect(event(WEDNESDAY)).toBeNull()
        await shortcut()
        expect(event(WEDNESDAY)).not.toBeNull()
    })

    it('leaves the shortcut to a text field in an event', async () => {
        const { move, place, shortcut, container } = await open({
            event: createRawSnippet(() => ({
                render: () => '<div><input data-note /></div>'
            }))
        })
        await move()
        const after = place('review')
        await shortcut({}, container.querySelector('[data-note]')!)
        expect(place('review')).toBe(after)
    })

    it('leaves the key alone when there is nothing to undo', async () => {
        const { container } = await open({ historyLimit: 0 })
        const pressed = new KeyboardEvent('keydown', {
            key: 'z',
            ctrlKey: true,
            bubbles: true,
            cancelable: true
        })
        grid(container).dispatchEvent(pressed)
        expect(pressed.defaultPrevented).toBe(false)
    })

    it('does nothing while an event is being moved with the keyboard', async () => {
        const { move, chip, shortcut, saved, container } = await open()
        await move()
        chip('other').focus()
        press(chip('other'), 'm', { cancelable: true })
        await settle()
        await shortcut()
        expect(container.querySelector('[data-sch-ghost]')).not.toBeNull()
        expect(saved()).toEqual(['user move review'])
    })
})

describe('from the application', () => {
    it('undoes and redoes through the component and the toolbar', async () => {
        const { component, move, place, button } = await open()
        const before = place('review')
        expect([button('undo').disabled, button('redo').disabled]).toEqual([true, true])
        expect(component.undo()).toBe(false)
        await move()
        const after = place('review')
        expect([button('undo').disabled, button('redo').disabled]).toEqual([false, true])
        expect(component.undo()).toBe(true)
        await settle()
        expect(place('review')).toBe(before)
        expect([button('undo').disabled, button('redo').disabled]).toEqual([true, false])
        button('redo').click()
        await settle()
        expect(place('review')).toBe(after)
        button('undo').click()
        await settle()
        expect(place('review')).toBe(before)
    })

    it('is off by default and while the scheduler is read only', async () => {
        const off = await open({ historyLimit: undefined })
        await off.move()
        expect(off.component.undo()).toBe(false)
        off.screen.unmount()
        const { move, component, screen, button } = await open()
        await move()
        await screen.rerender({ editable: false })
        await settle()
        expect(button('undo').disabled).toBe(true)
        expect(component.undo()).toBe(false)
    })

    it('does not record what the application changes', async () => {
        const { component, button, event } = await open()
        component.setEvents([review])
        await settle()
        expect(event('other')).toBeNull()
        expect(button('undo').disabled).toBe(true)
    })

    it('leaves an undo out when the application changed the same event since', async () => {
        const { component, move, place, live, saved, button } = await open()
        await move()
        component.setEvents([input('review', '2026-09-08T09:00', '2026-09-08T10:00'), other])
        await settle()
        const elsewhere = place('review')
        expect(component.undo()).toBe(false)
        await settle()
        expect(place('review')).toBe(elsewhere)
        expect(live()).toBe('review has changed since, so nothing was restored')
        expect(saved()).toEqual(['user move review'])
        expect(button('undo').disabled).toBe(true)
    })
})

describe('a refused undo', () => {
    it('puts the event and the history back when saving fails', async () => {
        const { component, move, place, onMutate, button, live } = await open()
        await move()
        const after = place('review')
        onMutate.mockRejectedValueOnce(new Error('offline'))
        component.undo()
        await expect.poll(() => live()).toContain('Could not save review')
        await expect.poll(() => place('review')).toBe(after)
        expect([button('undo').disabled, button('redo').disabled]).toEqual([false, true])
    })

    it('says why when the earlier place was taken', async () => {
        const { component, move, place, live } = await open({ allowOverlap: false })
        await move()
        const after = place('review')
        component.setEvents([
            input('review', '2026-09-11T11:00', '2026-09-11T12:00'),
            input('taken', '2026-09-09T09:30', '2026-09-09T10:30')
        ])
        await settle()
        expect(component.undo()).toBe(false)
        await settle()
        expect(live()).toContain('review cannot be placed here')
        expect(place('review')).toBe(after)
    })

    it('does not hold an event to business hours it was already outside of', async () => {
        const early = input('review', '2026-09-09T06:00', '2026-09-09T07:00')
        const { component, event, at, place } = await open({
            initial: [early],
            withinBusinessHours: true,
            businessHours: { days: [3], start: '08:00', end: '17:00' }
        })
        const before = place('review')
        await drag(event('review')!, at(375), at(615))
        expect(place('review')).not.toBe(before)
        expect(component.undo()).toBe(true)
        await settle()
        expect(place('review')).toBe(before)
    })
})

describe('a change outside the visible range', () => {
    it('is shown when it is undone', async () => {
        const { component, move, place, event } = await open()
        const before = place('review')
        await move()
        component.addDays(21)
        await settle()
        expect(event('review')).toBeNull()
        expect(component.undo()).toBe(true)
        await settle()
        expect(place('review')).toBe(before)
    })

    it('is undone in a source that only holds the visible range', async () => {
        let stored: EventInput = review
        const source: EventSourceFn = async () => [stored]
        const { component, move, place, event, onMutate, saved } = await open({ source })
        onMutate.mockImplementation(({ after }) => {
            if (after) stored = after
        })
        const before = place('review')
        await move()
        component.addDays(21)
        await expect.poll(() => event('review')).toBeNull()
        await settle()
        expect(component.undo()).toBe(true)
        await expect.poll(() => place('review')).toBe(before)
        expect(saved()).toEqual(['user move review', 'undo move review'])
    })

    it('stays, like its undo, when an array source is read again', async () => {
        const source = JSON.parse(JSON.stringify([review, other]))
        const { component, move, place, event } = await open({ source })
        const before = place('review')
        await move()
        const after = place('review')
        expect(after).not.toBe(before)

        const leaveAndReturn = async () => {
            component.addDays(21)
            await expect.poll(() => event('review')).toBeNull()
            component.addDays(-21)
            await expect.poll(() => event('review')).not.toBeNull()
            await settle()
        }
        await leaveAndReturn()
        expect(place('review')).toBe(after)
        expect(component.undo()).toBe(true)
        await settle()
        await leaveAndReturn()
        expect(place('review')).toBe(before)
    })

    it('is forgotten with the source it was made in', async () => {
        const load = () => async () => [review]
        const { move, button, screen } = await open({ source: load() })
        await move()
        expect(button('undo').disabled).toBe(false)
        await screen.rerender({ source: load() })
        await settle()
        expect(button('undo').disabled).toBe(true)
    })
})

describe('occurrences', () => {
    const later = async ({ event, at }: Awaited<ReturnType<typeof open>>) =>
        drag(event(WEDNESDAY)!, at(555), at(675))

    it('go back into the series when a change to one is undone', async () => {
        const opened = await open({ initial: [standup], occurrenceEdit: 'occurrence' })
        const { component, place, saved, live } = opened
        const before = place(WEDNESDAY)
        await later(opened)
        expect(place(WEDNESDAY)).not.toBe(before)
        expect(component.undo()).toBe(true)
        await settle()
        expect(place(WEDNESDAY)).toBe(before)
        expect(live()).toBe('Undid the change to standup')
        expect(saved()).toEqual([`user create ${WEDNESDAY}`, `undo delete ${WEDNESDAY}`])
    })

    it('are one series again when a split is undone', async () => {
        const opened = await open({ initial: [standup], occurrenceEdit: 'following' })
        const { component, container, onMutate } = opened
        const tops = () =>
            [...container.querySelectorAll<HTMLElement>('[data-sch-event]')].map(
                ({ style }) => style.top
            )
        const before = tops()
        await later(opened)
        expect(new Set(tops()).size).toBe(2)
        component.undo()
        await settle()
        expect(tops()).toEqual(before)
        const [undo] = onMutate.mock.calls[1]
        expect([undo.kind, undo.related?.map(({ kind }) => kind)]).toEqual(['delete', ['update']])
    })
})

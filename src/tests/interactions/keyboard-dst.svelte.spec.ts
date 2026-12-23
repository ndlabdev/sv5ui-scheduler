import { parseZonedDateTime } from '@internationalized/date'
import { describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-svelte'
import { Scheduler } from '../../lib/index.js'
import type { Mutation } from '../../lib/types/mutation.types.js'
import { SLOT_HEIGHT, grid, input, iso, press, settle } from '../fixtures/dom.js'

const NEW_YORK = 'America/New_York'
const NINE = 18

async function focusNine(day: string, props: Record<string, unknown> = {}) {
    const onMutate = vi.fn()
    const screen = render(Scheduler, {
        props: {
            timeZone: NEW_YORK,
            date: parseZonedDateTime(`${day}T12:00[${NEW_YORK}]`),
            view: 'day',
            onMutate,
            ...props
        }
    })
    screen.container.style.height = '900px'
    const target = grid(screen.container)
    target.focus()
    await settle()
    press(target, 'Home')
    for (let slot = 0; slot < NINE; slot++) press(target, 'ArrowDown')
    await settle()
    return { container: screen.container, target, onMutate }
}

describe.each(['2026-03-08', '2026-11-01'])('the keyboard on %s, when the clocks change', (day) => {
    it('creates at the clock time of the focused slot', async () => {
        const { container, target, onMutate } = await focusNine(day)
        const ring = container.querySelector<HTMLElement>('[data-sch-focus]')!
        expect(ring.style.top).toBe(`${NINE * SLOT_HEIGHT}px`)
        press(target, 'Enter')
        await settle()
        const mutation: Mutation = onMutate.mock.calls[0][0]
        expect(iso(mutation.after!.start)).toBe(`${day}T09:00`)
    })

    it('selects the event drawn at the focused slot', async () => {
        const events = [
            input('nine', `${day}T09:00`, `${day}T09:30`),
            input('ten', `${day}T10:00`, `${day}T10:30`),
            input('eight', `${day}T08:00`, `${day}T08:30`)
        ]
        const { container, target } = await focusNine(day, { events })
        press(target, ' ')
        await settle()
        const pressed = container.querySelector<HTMLElement>('[aria-pressed="true"]')
        expect(pressed?.dataset.schEventId).toBe('nine')
    })
})

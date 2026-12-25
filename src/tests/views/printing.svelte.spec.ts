import { createRawSnippet } from 'svelte'
import { afterEach, describe, expect, it, onTestFinished } from 'vitest'
import { commands } from 'vitest/browser'
import { render } from 'vitest-browser-svelte'
import { Scheduler } from '../../lib/index.js'
import type { SchedulerProps } from '../../lib/components/Scheduler/scheduler.types.js'
import {
    ZONE,
    anchor,
    centre,
    frame,
    grid,
    input,
    pointer,
    press,
    settle,
    tap,
    wait
} from '../fixtures/dom.js'

const DAY = '2026-09-09'
const hour = (value: number) => `${DAY}T${String(value).padStart(2, '0')}:00`
const crowd = Array.from({ length: 12 }, (_, i) => input(`busy-${i}`, hour(8 + i), hour(9 + i)))
const allDay = Array.from({ length: 6 }, (_, i) =>
    input(`trip-${i}`, DAY, '2026-09-10', { allDay: true })
)
const crew = Array.from({ length: 80 }, (_, i) => ({ id: `r${i}`, title: `Person ${i}` }))
const visits = crew.map(({ id }) =>
    input(`visit-${id}`, `${DAY}T09:00`, `${DAY}T11:00`, { resourceId: id })
)
const events = [...crowd, ...allDay]

async function media(value: 'print' | null) {
    const query = window.matchMedia('print')
    const changed =
        query.matches === (value === 'print')
            ? Promise.resolve()
            : new Promise((resolve) => query.addEventListener('change', resolve, { once: true }))
    await commands.emulateMedia(value)
    await changed
    await settle()
}

async function startPrinting() {
    window.dispatchEvent(new Event('beforeprint'))
    await media('print')
}

async function stopPrinting() {
    await media(null)
    window.dispatchEvent(new Event('afterprint'))
    await settle()
}

function mount(props: SchedulerProps, width = 1000) {
    const screen = render(Scheduler, {
        props: { timeZone: ZONE, date: anchor, creatable: false, events, ...props }
    })
    screen.container.style.width = `${width}px`
    screen.container.style.height = '500px'
    return screen.container as HTMLElement
}

const all = (root: Element, selector: string) => [...root.querySelectorAll<HTMLElement>(selector)]
const visible = (element: Element) => element.getClientRects().length > 0
const shownEvents = (root: Element) =>
    new Set(
        all(root, '[data-sch-event]')
            .filter(visible)
            .map((element) => element.dataset.schEvent)
    )
const schedulerOf = (root: Element) => root.querySelector<HTMLElement>('[data-sch-scheduler]')!
const printTitle = (root: Element) => root.querySelector<HTMLElement>('[data-sch-print-title]')!

const hidesContent = (element: HTMLElement) => {
    const { overflowX, overflowY } = getComputedStyle(element)
    const clips = (overflow: string) => overflow !== 'visible'
    return (
        (clips(overflowY) && element.scrollHeight > element.clientHeight + 1) ||
        (clips(overflowX) && element.scrollWidth > element.clientWidth + 1)
    )
}

const scrollable = (root: Element) =>
    all(root, '[data-scroll-area-viewport], [data-sch-month-grid] [role="application"]').filter(
        hidesContent
    )

const outside = (root: Element) => {
    const { right, bottom } = schedulerOf(root).getBoundingClientRect()
    return all(root, '[data-sch-event], [data-sch-day], [data-sch-row]')
        .filter(visible)
        .map((element) => element.getBoundingClientRect())
        .filter((box) => box.right > right + 1 || box.bottom > bottom + 1)
}

function look(root: Element) {
    return all(root, '*').map((element) => {
        const { x, y, width, height } = element.getBoundingClientRect()
        const { scrollTop, scrollLeft } = element
        return [x, y, width, height, scrollTop, scrollLeft]
    })
}

function largestShift(root: Element, before: number[][]) {
    const now = look(root)
    if (now.length !== before.length) return Infinity
    const shifts = now.flatMap((box, i) =>
        box.map((value, side) => Math.abs(value - before[i][side]))
    )
    return Math.max(...shifts)
}

afterEach(stopPrinting)

describe('printing', () => {
    const views: [string, SchedulerProps][] = [
        ['month', {}],
        ['week', {}],
        ['day', {}],
        ['resource-day', { resources: crew.slice(0, 20), events: visits.slice(0, 20) }],
        ['year', {}],
        ['agenda', {}],
        ['timeline-day', { resources: crew, events: visits }],
        ['timeline-week', { resources: crew, events: visits }],
        ['timeline-month', { resources: crew, events: visits }]
    ]

    it.each(views)('shows the whole %s view, then the screen as it was', async (view, props) => {
        const root = mount({ view, ...props })
        await wait(100)
        for (const area of all(root, '[data-scroll-area-viewport]')) {
            area.scrollTop = 600
            area.scrollLeft = 30
        }
        await settle()
        const before = look(root)

        await startPrinting()
        expect(scrollable(root)).toEqual([])
        expect(outside(root)).toEqual([])
        expect(schedulerOf(root).scrollWidth).toBeLessThanOrEqual(1000)
        expect(visible(printTitle(root))).toBe(true)
        expect(
            all(root, '[data-sch-toolbar], [data-sch-now], [data-sch-focus]').filter(visible)
        ).toEqual([])

        await stopPrinting()
        await expect.poll(() => largestShift(root, before)).toBeLessThan(0.5)
    })

    it('lifts the limits on events per day', async () => {
        const root = mount({ view: 'month' })
        await wait(100)
        expect(shownEvents(root).size).toBeLessThan(events.length)
        await startPrinting()
        expect(shownEvents(root).size).toBe(events.length)
        expect(all(root, '[data-sch-more]')).toEqual([])
        const cell = root.querySelector(`[data-sch-day="${DAY}"]`)!.getBoundingClientRect()
        const last = Math.max(
            ...all(root, '[data-sch-event]').map((event) => event.getBoundingClientRect().bottom)
        )
        expect(last).toBeLessThanOrEqual(cell.bottom)
    })

    it('shows every row of all-day events', async () => {
        const root = mount({ view: 'week', allDayMaxRows: 2 })
        await wait(100)
        const row = () => all(root, '[data-sch-all-day-row] [data-sch-event]').length
        expect(row()).toBeLessThan(allDay.length)
        await startPrinting()
        expect(row()).toBe(allDay.length)
    })

    it('prints every resource of a timeline, not only the mounted rows', async () => {
        const root = mount({ view: 'timeline-day', resources: crew, events: visits })
        await wait(100)
        expect(all(root, '[data-sch-row]').length).toBeLessThan(crew.length)
        await startPrinting()
        expect(all(root, '[data-sch-row]')).toHaveLength(crew.length)
        expect(shownEvents(root).size).toBe(visits.length)
        await stopPrinting()
        expect(all(root, '[data-sch-row]').length).toBeLessThan(crew.length)
    })

    it('shrinks a long day so that it fits one sheet, and leaves a short one alone', async () => {
        const height = (root: Element) =>
            root.querySelector('[data-sch-time-grid] [data-sch-focus-target]')!.clientHeight
        const long = mount({ view: 'week' })
        const short = mount({ view: 'week', dayStartHour: 9, dayEndHour: 17 })
        await wait(100)
        const before = height(short)
        await startPrinting()
        expect(height(long)).toBeLessThanOrEqual(500)
        expect(height(short)).toBe(before)
    })

    it('prints the title whatever the toolbar is, and leaves out the toolbar', async () => {
        const custom = createRawSnippet(() => ({ render: () => '<p data-custom>Mine</p>' }))
        const roots = [true, false, custom].map((toolbar) => mount({ view: 'week', toolbar }))
        await wait(100)
        expect(roots.map((root) => visible(printTitle(root)))).toEqual([false, false, false])
        expect(visible(roots[2].querySelector('[data-custom]')!)).toBe(true)
        await startPrinting()
        expect(roots.map((root) => printTitle(root).innerText)).toEqual(
            Array(3).fill('Sep 7 – 13, 2026')
        )
        expect(visible(roots[2].querySelector('[data-custom]')!)).toBe(false)
    })

    it('leaves out the sidebar, the open panel and the selection', async () => {
        const root = mount({ view: 'week', sidebar: true, detail: 'slideover' }, 1200)
        await wait(100)
        tap(
            root.querySelector(
                '[data-sch-event="busy-1"] [data-sch-chip], [data-sch-event="busy-1"] button'
            )!
        )
        await wait(400)
        const aside = root.querySelector('aside')!
        const panel = root.querySelector('[role="dialog"]')!
        expect([visible(aside), visible(panel)]).toEqual([true, true])
        await startPrinting()
        expect([visible(aside), visible(panel)]).toEqual([false, false])
        const grid = root.querySelector('[data-sch-time-grid]')!
        expect(grid.getBoundingClientRect().width).toBeCloseTo(1200, 0)
        await stopPrinting()
        expect([visible(aside), visible(panel)]).toEqual([true, true])
    })

    it('prints a dark calendar in the light colours of the theme', async () => {
        const light = mount({ view: 'month' })
        await wait(100)
        const colours = (root: Element) =>
            ['[data-sch-scheduler]', '[data-sch-day]', '[data-sch-event] *'].map((selector) => {
                const style = getComputedStyle(root.querySelector(selector)!)
                return [style.color, style.backgroundColor]
            })
        const expected = colours(light)

        document.documentElement.classList.add('dark')
        onTestFinished(() => document.documentElement.classList.remove('dark'))
        await wait(300)
        const dark = colours(light)
        expect(dark).not.toEqual(expected)

        await startPrinting()
        expect(colours(light)).toEqual(expected)
        expect(getComputedStyle(schedulerOf(light)).printColorAdjust).toBe('exact')
        await stopPrinting()
        await wait(300)
        expect(colours(light)).toEqual(dark)
        expect(schedulerOf(light).style.getPropertyValue('--color-surface')).toBe('')
    })

    it('keeps the wide layout on narrow paper', async () => {
        const root = mount({ view: 'month', weekNumbers: true }, 1000)
        await wait(100)
        expect(root.textContent).toContain('W37')
        await startPrinting()
        root.style.width = '600px'
        await wait(100)
        expect(root.textContent).toContain('W37')
        expect(root.querySelector('[data-sch-toolbar]')!.hasAttribute('data-sch-compact')).toBe(
            false
        )
    })

    it('keeps the compact layout of a phone', async () => {
        const root = mount({ view: 'week' }, 400)
        await wait(100)
        await startPrinting()
        root.style.width = '1000px'
        await wait(100)
        expect(root.querySelector('[data-sch-toolbar]')!.hasAttribute('data-sch-compact')).toBe(
            true
        )
    })

    it('leaves the ghost of a drag out and lets the drag go on afterwards', async () => {
        const root = mount({ view: 'week', events: [input('a', `${DAY}T09:00`, `${DAY}T10:00`)] })
        await wait(100)
        root.style.height = '1400px'
        await wait(100)
        const event = root.querySelector<HTMLElement>('[data-sch-event="a"]')!
        const from = centre(event)
        event.dispatchEvent(pointer('pointerdown', from))
        await frame()
        for (const step of [24, 48]) {
            event.dispatchEvent(pointer('pointermove', { ...from, clientY: from.clientY + step }))
            await frame()
        }
        await settle()
        expect(all(root, '[data-sch-ghost]')).toHaveLength(1)

        await startPrinting()
        expect(all(root, '[data-sch-ghost]')).toEqual([])
        expect(shownEvents(root)).toEqual(new Set(['a']))
        await stopPrinting()
        expect(all(root, '[data-sch-ghost]')).toHaveLength(1)
        press(grid(root), 'Escape')
        await settle()
        expect(all(root, '[data-sch-ghost]')).toEqual([])
    })

    it('starts at once on beforeprint, and ends once on afterprint', async () => {
        const seen: boolean[] = []
        const root = mount({ view: 'timeline-day', resources: crew, events: visits })
        await wait(100)
        const rows = () => all(root, '[data-sch-row]').length === crew.length
        seen.push(rows())
        window.dispatchEvent(new Event('beforeprint'))
        seen.push(rows())
        window.dispatchEvent(new Event('beforeprint'))
        window.dispatchEvent(new Event('afterprint'))
        seen.push(rows())
        window.dispatchEvent(new Event('afterprint'))
        expect(seen).toEqual([false, true, false])
    })

    it('follows print media that comes without the events', async () => {
        const root = mount({ view: 'month' })
        await wait(100)
        const before = shownEvents(root).size
        await media('print')
        expect(shownEvents(root).size).toBe(events.length)
        await media(null)
        expect(shownEvents(root).size).toBe(before)
    })
})

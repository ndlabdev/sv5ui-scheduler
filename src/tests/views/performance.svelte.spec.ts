import { describe, expect, inject, it } from 'vitest'
import { render } from 'vitest-browser-svelte'
import { Scheduler } from '../../lib/index.js'
import type { EventInput } from '../../lib/types/event.types.js'
import type { InteractionContext, InteractionPlugin } from '../../lib/types/interaction.types.js'
import BoundScheduler from '../fixtures/BoundScheduler.svelte'
import SearchScheduler from '../fixtures/SearchScheduler.svelte'
import { ZONE, anchor, frame, settle } from '../fixtures/dom.js'

const EVENTS = 500
const RESOURCES = 20
const MOUNT_BUDGET_MS = 1500
const NAVIGATE_BUDGET_MS = 400
const SERIES = 200
const YEAR_BUDGET_MS = 600
const CHECK_BUDGET_MS = 8
const scale = inject('performanceScale')
const pad = (value: number) => String(value).padStart(2, '0')

function week(count: number): EventInput[] {
    return Array.from({ length: count }, (_, i) => {
        const day = 7 + (i % 7)
        const startMinutes = (i * 37) % (22 * 60)
        const length = 30 + ((i * 13) % 150)
        const endMinutes = Math.min(startMinutes + length, 24 * 60 - 1)
        const at = (minutes: number) =>
            `2026-09-${pad(day)}T${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`
        return { id: `e${i}`, title: `Event ${i}`, start: at(startMinutes), end: at(endMinutes) }
    })
}

function dailySeries(count: number): EventInput[] {
    return Array.from({ length: count }, (_, i) => ({
        id: `s${i}`,
        title: `Series ${i}`,
        start: `2021-01-04T${pad(i % 22)}:00`,
        end: `2021-01-04T${pad((i % 22) + 1)}:00`,
        recurrence: { freq: 'daily' }
    }))
}

const ATTEMPTS = 3

async function timed(action: () => void | Promise<void>): Promise<number> {
    const start = performance.now()
    await action()
    await frame()
    return performance.now() - start
}

async function best(run: () => Promise<number>): Promise<number> {
    let fastest = Infinity
    for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) fastest = Math.min(fastest, await run())
    return fastest
}

describe(`a day of ${EVENTS} events in ${RESOURCES} resources`, () => {
    const resources = Array.from({ length: RESOURCES }, (_, i) => ({ id: `r${i}`, title: `R${i}` }))
    const events = week(EVENTS).map((event, i) => ({
        ...event,
        start: `2026-09-09${String(event.start).slice(10)}`,
        end: `2026-09-09${String(event.end).slice(10)}`,
        resourceId: `r${i % RESOURCES}`
    }))

    it(`mounts within ${MOUNT_BUDGET_MS}ms and renders every event`, async () => {
        const elapsed = await best(async () => {
            let screen: ReturnType<typeof render> | undefined
            const took = await timed(() => {
                screen = render(Scheduler, {
                    props: { timeZone: ZONE, date: anchor, view: 'resource-day', resources, events }
                })
                screen.container.style.height = '720px'
            })
            expect(screen!.container.querySelectorAll('[data-sch-event]')).toHaveLength(EVENTS)
            screen!.unmount()
            return took
        })
        expect(elapsed).toBeLessThan(MOUNT_BUDGET_MS * scale)
    })
})

describe(`a week of ${EVENTS} events`, () => {
    it(`mounts within ${MOUNT_BUDGET_MS}ms and renders every event`, async () => {
        const elapsed = await best(async () => {
            let container: HTMLElement | undefined
            let unmount = () => {}
            const took = await timed(() => {
                const screen = render(Scheduler, {
                    props: { timeZone: ZONE, date: anchor, events: week(EVENTS) }
                })
                container = screen.container
                unmount = screen.unmount
                container.style.height = '720px'
            })
            expect(container!.querySelectorAll('[data-sch-event]')).toHaveLength(EVENTS)
            unmount()
            return took
        })
        expect(elapsed).toBeLessThan(MOUNT_BUDGET_MS * scale)
    })

    it(`navigates away and back within ${NAVIGATE_BUDGET_MS}ms each`, async () => {
        const { container } = render(Scheduler, {
            props: { timeZone: ZONE, date: anchor, events: week(EVENTS) }
        })
        container.style.height = '720px'
        await frame()
        const next = container.querySelector<HTMLElement>('button[aria-label="Next"]')!
        const previous = container.querySelector<HTMLElement>('button[aria-label="Previous"]')!

        const away = await best(async () => {
            const took = await timed(() => next.click())
            expect(container.querySelectorAll('[data-sch-event]')).toHaveLength(0)
            await timed(() => previous.click())
            return took
        })
        const back = await best(async () => {
            await timed(() => next.click())
            const took = await timed(() => previous.click())
            expect(container.querySelectorAll('[data-sch-event]')).toHaveLength(EVENTS)
            return took
        })

        expect(away).toBeLessThan(NAVIGATE_BUDGET_MS * scale)
        expect(back).toBeLessThan(NAVIGATE_BUDGET_MS * scale)
    })
})

describe(`${SERIES} daily series`, () => {
    it(`fill the year view within ${YEAR_BUDGET_MS}ms the first time`, async () => {
        const elapsed = await best(async () => {
            const { container, unmount } = render(Scheduler, {
                props: { timeZone: ZONE, date: anchor, events: dailySeries(SERIES), view: 'day' }
            })
            await frame()
            const year = [...container.querySelectorAll<HTMLElement>('[role="tab"]')].find(
                (option) => option.textContent?.trim() === 'Year'
            )!
            const took = await timed(() => year.click())
            expect(container.querySelectorAll('[data-sch-busy]')).toHaveLength(365)
            unmount()
            return took
        })
        expect(elapsed).toBeLessThan(YEAR_BUDGET_MS * scale)
    })
})

describe('placement rules', () => {
    it(`answer within ${CHECK_BUDGET_MS}ms for each slot a drag reaches`, async () => {
        let context!: InteractionContext
        const plugin: InteractionPlugin = {
            name: 'probe',
            attach: (given) => () => void (context = given)
        }
        render(Scheduler, {
            props: {
                timeZone: ZONE,
                date: anchor,
                events: [...week(EVENTS), ...dailySeries(SERIES)],
                interactions: [plugin],
                canPlace: () => false
            }
        })
        await settle()
        const before = context.getEvent('e7')!
        const slots = Array.from({ length: 40 }, (_, i) => (i + 1) * 30)
        const elapsed = await best(async () => {
            const start = performance.now()
            const refusals = slots.map((minutes) =>
                context.checkPlacement({
                    kind: 'move',
                    eventId: before.id,
                    before,
                    after: {
                        ...before,
                        start: before.start.add({ minutes }),
                        end: before.end.add({ minutes })
                    }
                })
            )
            expect(refusals.every((refusal) => refusal === 'rule')).toBe(true)
            return (performance.now() - start) / slots.length
        })
        expect(elapsed).toBeLessThan(CHECK_BUDGET_MS * scale)
    })
})

describe('changing one event of a full week', () => {
    function counting() {
        const counter = {
            calls: 0,
            days: [] as number[],
            context: null as InteractionContext | null
        }
        const plugin: InteractionPlugin = {
            name: 'attach-counter',
            attach: (context) => {
                counter.context = context
                return () => {}
            },
            attachEvent: (_context, position) => {
                counter.calls += 1
                counter.days.push(position.event.start.day)
                return () => {}
            }
        }
        return { counter, plugin }
    }

    function watch(root: Element) {
        const writes: MutationRecord[] = []
        const observer = new MutationObserver((records) => writes.push(...records))
        observer.observe(root, {
            subtree: true,
            childList: true,
            attributes: true,
            characterData: true
        })
        return () => {
            writes.push(...observer.takeRecords())
            observer.disconnect()
            return new Set(
                writes.map((record) => {
                    const node =
                        record.target instanceof Element
                            ? record.target
                            : record.target.parentElement
                    return node?.closest('[data-sch-event-id]')?.getAttribute('data-sch-event-id')
                })
            )
        }
    }

    it('redraws only the renamed chip of a bound array', async () => {
        const { counter, plugin } = counting()
        const screen = render(BoundScheduler, {
            initial: week(EVENTS),
            interactions: [plugin],
            date: anchor
        })
        await settle()
        const before = counter.calls
        const touched = watch(screen.container)

        screen.component.patch('e7', { title: 'Renamed' })
        await settle()

        expect(counter.calls - before).toBe(1)
        expect([...touched()]).toEqual(['e7'])
    })

    it('leaves the occurrences of every series alone', async () => {
        const { counter, plugin } = counting()
        const screen = render(BoundScheduler, {
            initial: [...week(10), ...dailySeries(10)],
            interactions: [plugin],
            date: anchor
        })
        await settle()
        const before = counter.calls
        const touched = watch(screen.container)

        screen.component.patch('e7', { title: 'Renamed' })
        await settle()

        expect(counter.calls - before).toBe(1)
        expect([...touched()]).toEqual(['e7'])
    })

    it('redraws only the chips of the two days a move touches', async () => {
        const { counter, plugin } = counting()
        render(Scheduler, {
            props: { timeZone: ZONE, date: anchor, events: week(EVENTS), interactions: [plugin] }
        })
        await settle()
        const event = counter.context!.events.find((candidate) => candidate.id === 'e7')!
        counter.days = []

        counter.context!.commit({
            kind: 'move',
            eventId: 'e7',
            before: event,
            after: {
                ...event,
                start: event.start.add({ days: 1 }),
                end: event.end.add({ days: 1 })
            }
        })
        await settle()

        const touchedDays = new Set([event.start.day, event.start.day + 1])
        expect(counter.days.length).toBeGreaterThan(0)
        expect(counter.days.filter((day) => !touchedDays.has(day))).toEqual([])
    })

    it('redraws nothing when a search keeps every event', async () => {
        const { counter, plugin } = counting()
        const screen = render(SearchScheduler, {
            props: { events: week(EVENTS), interactions: [plugin], date: anchor }
        })
        await settle()
        const before = counter.calls

        screen.component.type('Event')
        await settle()

        expect(counter.calls - before).toBe(0)
    })
})

describe('event popovers', () => {
    it('cost nothing per chip until one is opened', async () => {
        const original = window.matchMedia
        let queries = 0
        window.matchMedia = (query: string) => {
            queries += 1
            return original.call(window, query)
        }
        try {
            const { container } = render(Scheduler, {
                props: { timeZone: ZONE, date: anchor, events: week(EVENTS) }
            })
            container.style.height = '720px'
            await frame()
            expect(container.querySelectorAll('[data-sch-event]')).toHaveLength(EVENTS)
            expect(queries).toBeLessThan(5)
        } finally {
            window.matchMedia = original
        }
    })
})

import axe from 'axe-core'
import { createRawSnippet } from 'svelte'
import { describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-svelte'
import { Scheduler } from '../../lib/index.js'
import { ZONE, anchor, animationsDone, input, tap, wait } from '../fixtures/dom.js'

const settle = () => wait(60)

const events = [
    input('standup', '2026-09-09T09:00', '2026-09-09T09:30', { color: 'secondary' }),
    input('review', '2026-09-09T09:00', '2026-09-09T11:00'),
    input('trip', '2026-09-08', '2026-09-11', { allDay: true, color: 'warning' }),
    input('late', '2026-09-10T22:00', '2026-09-11T01:00', { color: 'error' }),
    input('locked', '2026-09-11T13:00', '2026-09-11T14:00', { editable: false }),
    ...Array.from({ length: 6 }, (_, i) =>
        input(`busy-${i}`, '2026-09-15T08:00', '2026-09-15T09:00', { color: 'tertiary' })
    )
]

const actions = createRawSnippet(() => ({
    render: () => '<button type="button">Share</button>'
}))

async function audit(container: Element) {
    await settle()
    const result = await axe.run(container, {
        resultTypes: ['violations'],
        rules: { region: { enabled: false } }
    })
    return result.violations.map((violation) => ({
        id: violation.id,
        impact: violation.impact,
        nodes: violation.nodes.slice(0, 3).map((node) => ({
            html: node.html.slice(0, 200),
            why: node.failureSummary
        }))
    }))
}

function mount(props: Record<string, unknown>) {
    const screen = render(Scheduler, {
        props: {
            timeZone: ZONE,
            date: anchor,
            events,
            holidays: [{ date: '2026-09-10', title: 'Mid-Autumn' }],
            businessHours: { start: '09:00', end: '17:00', days: [1, 2, 3, 4, 5] },
            weekNumbers: true,
            toolbarActions: actions,
            onMenu: () => {},
            ...props
        }
    })
    screen.container.style.height = '720px'
    return screen
}

describe('accessibility', () => {
    it.each(['week', 'day', 'month', 'year', 'agenda'])(
        'the %s view has no axe violations',
        async (view) => {
            const { container } = mount({ view })
            expect(await audit(container)).toEqual([])
        }
    )

    it.each([4, 20])('the resource view with %i columns has no axe violations', async (count) => {
        const resources = Array.from({ length: count }, (_, i) => ({
            id: `r${i}`,
            title: `Room ${i}`,
            parentId: i < 2 ? 'floor' : undefined
        }))
        const { container } = mount({
            view: 'resource-day',
            resources: [{ id: 'floor', title: 'Floor' }, ...resources],
            events: events.map((event, i) => ({ ...event, resourceId: i % 2 ? 'r1' : undefined }))
        })
        expect(await audit(container)).toEqual([])
    })

    it.each(['timeline-day', 'timeline-week', 'timeline-month'])(
        'the %s view has no axe violations',
        async (view) => {
            const resources = Array.from({ length: 40 }, (_, i) => ({
                id: `r${i}`,
                title: `Room ${i}`,
                parentId: i < 3 ? 'open' : i < 6 ? 'closed' : undefined
            }))
            const { container } = mount({
                view,
                resources: [
                    { id: 'open', title: 'Floor 1' },
                    { id: 'closed', title: 'Floor 2' },
                    ...resources
                ],
                collapsedResources: ['closed'],
                events: events.map((event, i) => ({ ...event, resourceId: `r${i % 5}` }))
            })
            expect(await audit(container)).toEqual([])
        }
    )

    it('the empty week has no axe violations', async () => {
        const { container } = mount({ events: [], date: anchor.add({ weeks: 3 }) })
        expect(await audit(container)).toEqual([])
    })

    it('an open event popover has no axe violations', async () => {
        const { container } = mount({ view: 'week' })
        tap(container.querySelector<HTMLElement>('[data-sch-event-id="review"]')!)
        await settle()
        expect(document.querySelector('[data-sch-detail="review"]')).not.toBeNull()
        await animationsDone()
        expect(await audit(document.body)).toEqual([])
    })

    it('the question about an occurrence has no axe violations', async () => {
        const events = [
            input('weekly', '2026-09-07T09:00', '2026-09-07T10:00', {
                recurrence: { freq: 'daily' }
            })
        ]
        const { container } = mount({ events, view: 'week' })
        tap(container.querySelector<HTMLElement>('[data-sch-event-id^="weekly@2026-09-09"]')!)
        await settle()
        document.querySelector<HTMLElement>('[aria-label="Delete event"]')!.click()
        await expect
            .poll(() => document.querySelector('[data-sch-occurrence-question]'))
            .not.toBeNull()
        await animationsDone()
        expect(await audit(document.body)).toEqual([])
    })

    it('an open overflow list has no axe violations', async () => {
        const { container } = mount({ view: 'month' })
        tap(container.querySelector<HTMLElement>('[data-sch-more="2026-09-15"]')!)
        await settle()
        expect(document.querySelector('[data-sch-more-list]')).not.toBeNull()
        await animationsDone()
        expect(await audit(document.body)).toEqual([])
    })

    it('the open overflow list of the all-day row has no axe violations', async () => {
        const events = Array.from({ length: 5 }, (_, i) => ({
            id: `day${i}`,
            title: `Day ${i}`,
            start: '2026-09-09',
            end: '2026-09-10',
            allDay: true
        }))
        const { container } = mount({ events })
        expect(await audit(container)).toEqual([])
        tap(container.querySelector<HTMLElement>('[data-sch-more="2026-09-09"]')!)
        await settle()
        expect(document.querySelectorAll('[data-sch-more-list] button')).toHaveLength(5)
        await animationsDone()
        expect(await audit(document.body)).toEqual([])
    })

    it('the month view keeps contrast inside the column of today', async () => {
        vi.setSystemTime(new Date('2026-09-07T03:00:00Z'))
        const { container } = mount({ view: 'month' })
        expect(container.querySelector('[data-sch-day="2026-08-31"]')).not.toBeNull()
        expect(await audit(container)).toEqual([])
    })
})

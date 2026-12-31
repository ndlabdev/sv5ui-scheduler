import { parseZonedDateTime } from '@internationalized/date'
import { render } from 'svelte/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { schedulerIcons } from '../../lib/components/shared/scheduler.icons.js'
import { Scheduler, SearchBox } from '../../lib/index.js'

const sources = import.meta.glob<string>(
    [
        '../../lib/**/*.{svelte,ts}',
        '!../../lib/**/*.spec.ts',
        '!../../lib/**/*.types.ts',
        '!../../lib/components/shared/scheduler.icons.ts'
    ],
    { query: '?raw', import: 'default', eager: true }
)

const hardCodedNames = new Set(
    Object.values(sources).flatMap(
        (source) => source.match(/(?<=['"`])lucide:[a-z0-9-]+(?=['"`])/g) ?? []
    )
)

afterEach(() => vi.unstubAllGlobals())

describe('schedulerIcons', () => {
    it('holds exactly the icons the components name in their source', () => {
        expect(hardCodedNames).toContain('lucide:calendar-check')
        expect(Object.keys(schedulerIcons).sort()).toEqual([...hardCodedNames].sort())
    })

    it.each([
        ['week', ['lucide:chevron-left', 'lucide:chevron-right']],
        ['agenda', ['lucide:calendar-x']],
        ['timeline-week', ['lucide:chevron-down']]
    ])('draws the icons of the %s view in the server HTML, without a request', (view, names) => {
        const fetchIcons = vi.fn()
        vi.stubGlobal('fetch', fetchIcons)

        const { body } = render(Scheduler, {
            props: {
                timeZone: 'Asia/Ho_Chi_Minh',
                date: parseZonedDateTime('2026-09-09T12:00[Asia/Ho_Chi_Minh]'),
                view,
                resources: [
                    { id: 'floor', title: 'Floor' },
                    { id: 'room', title: 'Room', parentId: 'floor' }
                ]
            }
        })

        for (const name of names) expect(body).toContain(schedulerIcons[name].body)
        expect(fetchIcons).not.toHaveBeenCalled()
    })

    it('draws the icon of a SearchBox used without a Scheduler', () => {
        const { body } = render(SearchBox, { props: {} })
        expect(body).toContain(schedulerIcons['lucide:search'].body)
    })
})

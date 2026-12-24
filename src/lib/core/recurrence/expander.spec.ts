import { parseZonedDateTime } from '@internationalized/date'
import { describe, expect, it } from 'vitest'
import type { SchedulerEvent } from '../../types/event.types.js'
import type { DateRange } from '../../types/range.types.js'
import type { RecurrenceRule } from '../../types/recurrence.types.js'
import { expandSeries, type ExpandOptions } from './expand.js'
import { createExpander } from './expander.js'

const ZONE = 'America/New_York'
const at = (iso: string) => parseZonedDateTime(`${iso}[${ZONE}]`)
const base = at('2026-01-01T00:00')
const days = (from: number, to: number): DateRange => ({
    start: base.add({ days: from }),
    end: base.add({ days: to })
})
const options: ExpandOptions = { weekStartsOn: 1, timeZone: ZONE }
const series = (rule: RecurrenceRule, end = '2026-01-05T10:00'): SchedulerEvent => ({
    id: 's',
    title: 'Standup',
    start: at('2026-01-05T09:00'),
    end: at(end),
    recurrence: rule
})

function harness(rule: RecurrenceRule, end?: string) {
    const event = series(rule, end)
    const expand = createExpander()
    const held = (range: DateRange, settings = options) =>
        expand(event, range, settings).map((item) => item.event)
    const direct = (range: DateRange, settings = options) =>
        expandSeries(event, range, settings).map((item) => item.event)
    return { held, direct }
}

const RULES: [string, RecurrenceRule, string?][] = [
    ['daily', { freq: 'daily' }],
    ['daily over midnight', { freq: 'daily' }, '2026-01-06T11:00'],
    [
        'weekly with exclusions',
        { freq: 'weekly', byDay: [1, 4], exDates: [at('2026-03-09T09:00')] }
    ],
    ['monthly with a count', { freq: 'monthly', count: 7 }],
    ['the last working day', { freq: 'monthly', byDay: [1, 2, 3, 4, 5], bySetPos: [-1] }],
    [
        'the second Tuesday with extra dates',
        {
            freq: 'monthly',
            byDay: [{ day: 2, ordinal: 2 }],
            rDates: [at('2026-02-20T14:00'), at('2026-07-04T00:30')],
            exDates: [at('2026-05-12T09:00')]
        }
    ],
    ['every third day until June', { freq: 'daily', interval: 3, until: at('2026-06-01T00:00') }]
]

describe('createExpander', () => {
    it.each(RULES)('answers like a direct expansion in any order of ranges: %s', (_, rule, end) => {
        const { held, direct } = harness(rule, end)
        for (let visit = 0; visit < 60; visit += 1) {
            const from = (visit * 97) % 400
            const range = days(from, from + 1 + ((visit * 31) % 45))
            expect(held(range)).toEqual(direct(range))
        }
    })

    it('hands out the same objects for a range it has seen', () => {
        const { held } = harness({ freq: 'daily' })
        const week = held(days(10, 17))
        held(days(17, 24))
        const wider = held(days(8, 24))
        expect(week).toHaveLength(7)
        expect(week.every((occurrence) => wider.includes(occurrence))).toBe(true)
    })

    it('expands again when the zone or the first day of the week changes', () => {
        const { held, direct } = harness({ freq: 'weekly', interval: 2, byDay: [0, 1] })
        const range = days(0, 60)
        held(range)
        for (const settings of [
            { ...options, timeZone: 'Asia/Tokyo' },
            { ...options, weekStartsOn: 0 as const }
        ]) {
            expect(held(range, settings)).toEqual(direct(range, settings))
        }
    })

    it('applies the limit to each request and not to what it holds', () => {
        const { held, direct } = harness({ freq: 'daily' })
        const limited = { ...options, limit: 10 }
        expect(held(days(5, 60), limited)).toHaveLength(10)
        expect(held(days(30, 35), limited)).toEqual(direct(days(30, 35)))
        expect(held(days(5, 60))).toEqual(direct(days(5, 60)))
        expect(held(days(5, 60), limited)).toHaveLength(10)
    })

    it('keeps the visible occurrences when it lets go of older ones', () => {
        const { held, direct } = harness({ freq: 'daily' })
        held(days(0, 600))
        const shown = held(days(600, 1000))
        const again = held(days(500, 1100))
        expect(again).toEqual(direct(days(500, 1100)))
        expect(held(days(600, 1000)).every((item, i) => item === shown[i])).toBe(true)
    })
})

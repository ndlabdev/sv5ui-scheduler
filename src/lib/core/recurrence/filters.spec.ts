import { parseZonedDateTime } from '@internationalized/date'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { RecurrenceRule } from '../../types/recurrence.types.js'
import { resetWarnings } from '../utils/dev.js'
import { expandSeries } from './expand.js'
import { unsupportedFields } from './filters.js'

const at = (iso: string, zone = 'UTC') => parseZonedDateTime(`${iso}[${zone}]`)

interface Setup {
    readonly from?: string
    readonly to: string
    readonly weekStartsOn?: 0 | 1
    readonly zone?: string
}

function expand(rule: RecurrenceRule, first: string, setup: Setup) {
    const { from = '1990-01-01', to, weekStartsOn = 1, zone } = setup
    const start = at(first.includes('T') ? first : `${first}T09:00`, zone)
    const series = { id: 's', title: 's', start, end: start.add({ hours: 1 }), recurrence: rule }
    const range = { start: at(`${from}T00:00`, zone), end: at(`${to}T00:00`, zone) }
    return expandSeries(series, range, { weekStartsOn }).map(({ event }) => event)
}

const days = (...input: Parameters<typeof expand>) =>
    expand(...input).map(({ start }) => start.toString().slice(0, 10))

afterEach(() => {
    resetWarnings()
    vi.restoreAllMocks()
})

describe('month days', () => {
    it('skips the days a month does not have', () => {
        expect(
            days({ freq: 'monthly', byMonthDay: [29, 30, 31] }, '2026-01-29', { to: '2026-04-01' })
        ).toEqual([
            '2026-01-29',
            '2026-01-30',
            '2026-01-31',
            '2026-03-29',
            '2026-03-30',
            '2026-03-31'
        ])
    })

    it('finds the last day of every month', () => {
        expect(
            days({ freq: 'monthly', byMonthDay: [-1] }, '2027-12-31', { to: '2028-05-01' })
        ).toEqual(['2027-12-31', '2028-01-31', '2028-02-29', '2028-03-31', '2028-04-30'])
    })

    it('names a date only once', () => {
        expect(
            days({ freq: 'monthly', byMonthDay: [31, -1, 31] }, '2026-01-01', { to: '2026-03-01' })
        ).toEqual(['2026-01-31', '2026-02-28'])
    })

    it('limits a daily rule and spreads a yearly rule over every month', () => {
        const rule = { byMonthDay: [1] }
        const daily = days({ freq: 'daily', ...rule }, '2026-01-01', { to: '2026-04-01' })
        expect(daily).toEqual(['2026-01-01', '2026-02-01', '2026-03-01'])
        expect(days({ freq: 'yearly', ...rule }, '2026-01-01', { to: '2026-04-01' })).toEqual(daily)
    })
})

describe('weekday ordinals', () => {
    it('skips a month without a fifth one', () => {
        const rule: RecurrenceRule = { freq: 'monthly', byDay: [{ day: 1, ordinal: 5 }] }
        expect(days(rule, '2026-03-30', { to: '2026-09-01' })).toEqual([
            '2026-03-30',
            '2026-06-29',
            '2026-08-31'
        ])
    })

    it('counts within the month next to byMonth and within the year without it', () => {
        const byDay = [{ day: 1 as const, ordinal: -1 }]
        expect(
            days({ freq: 'yearly', byMonth: [5], byDay }, '2026-01-01', { to: '2028-01-01' })
        ).toEqual(['2026-05-25', '2027-05-31'])
        expect(days({ freq: 'yearly', byDay }, '2026-01-01', { to: '2028-01-01' })).toEqual([
            '2026-12-28',
            '2027-12-27'
        ])
    })

    it('stands beside plain weekdays', () => {
        const rule: RecurrenceRule = { freq: 'monthly', byDay: [5, { day: 1, ordinal: 1 }] }
        expect(days(rule, '2026-09-01', { to: '2026-10-01' })).toEqual([
            '2026-09-04',
            '2026-09-07',
            '2026-09-11',
            '2026-09-18',
            '2026-09-25'
        ])
    })
})

describe('week numbers', () => {
    const monday = { freq: 'yearly' as const, byDay: [1 as const] }

    it('takes week 1 from the end of the year before', () => {
        expect(days({ ...monday, byWeekNo: [1] }, '2024-01-01', { to: '2026-12-31' })).toEqual([
            '2024-01-01',
            '2024-12-30',
            '2025-12-29'
        ])
    })

    it('finds week 53 only in the years that have one', () => {
        expect(days({ ...monday, byWeekNo: [53] }, '2020-01-01', { to: '2034-01-01' })).toEqual([
            '2020-12-28',
            '2026-12-28',
            '2032-12-27'
        ])
        expect(days({ ...monday, byWeekNo: [-1] }, '2025-01-01', { to: '2027-06-01' })).toEqual([
            '2025-12-22',
            '2026-12-28'
        ])
    })

    it('keeps the days of week 53 that fall in the new year', () => {
        const rule: RecurrenceRule = { freq: 'yearly', byWeekNo: [53], byDay: [5, 6] }
        expect(days(rule, '2027-01-02', { to: '2028-01-01' })).toEqual(['2027-01-02'])
    })

    it('repeats on the weekday of the start when no day is named', () => {
        expect(
            days({ freq: 'yearly', byWeekNo: [20] }, '2026-05-13', { to: '2028-01-01' })
        ).toEqual(['2026-05-13', '2027-05-19'])
    })

    it('follows weekStart, and not the first day the scheduler shows', () => {
        const rule: RecurrenceRule = { freq: 'yearly', byWeekNo: [1], byDay: [0] }
        const setup: Setup = { to: '2026-12-31', weekStartsOn: 0 }
        expect(days(rule, '2026-01-01', setup)).toEqual(['2026-01-04'])
        expect(days({ ...rule, weekStart: 0 }, '2025-06-01', setup)).toEqual(['2026-01-04'])
        expect(days({ ...rule, weekStart: 0 }, '2026-01-05', { to: '2027-12-31' })).toEqual([
            '2027-01-03'
        ])
    })
})

describe('year days', () => {
    it('counts from either end and through leap years', () => {
        const rule: RecurrenceRule = { freq: 'yearly', byYearDay: [60, -1, 366] }
        expect(days(rule, '2027-01-01', { to: '2029-01-01' })).toEqual([
            '2027-03-01',
            '2027-12-31',
            '2028-02-29',
            '2028-12-31'
        ])
    })
})

describe('bySetPos', () => {
    it('picks the last working day of the month', () => {
        const rule: RecurrenceRule = { freq: 'monthly', byDay: [1, 2, 3, 4, 5], bySetPos: [-1] }
        expect(days(rule, '2026-01-01', { to: '2026-07-01' })).toEqual([
            '2026-01-30',
            '2026-02-27',
            '2026-03-31',
            '2026-04-30',
            '2026-05-29',
            '2026-06-30'
        ])
    })

    it('counts the whole period, also the days before the start', () => {
        const rule: RecurrenceRule = { freq: 'weekly', byDay: [1, 3, 5], bySetPos: [1] }
        expect(days(rule, '2026-09-09', { to: '2026-09-22' })).toEqual(['2026-09-14', '2026-09-21'])
    })
})

describe('byMonth', () => {
    it.each<[RecurrenceRule['freq'], number]>([
        ['daily', 28],
        ['weekly', 4],
        ['monthly', 1]
    ])('limits a %s rule', (freq, count) => {
        const out = days({ freq, byMonth: [2] }, '2026-01-05', { to: '2026-12-31' })
        expect(out).toHaveLength(count)
        expect(out.every((date) => date.startsWith('2026-02'))).toBe(true)
    })
})

describe('rDates', () => {
    const rule: RecurrenceRule = {
        freq: 'weekly',
        count: 2,
        rDates: [at('2026-09-10T15:30'), at('2026-09-14T09:00')]
    }

    it('adds occurrences in order, once each, with the length of the series', () => {
        const out = expand(rule, '2026-09-07', { to: '2026-10-01' })
        expect(
            out.map(({ start, end }) => [start, end].map((d) => d.toString().slice(5, 16)))
        ).toEqual([
            ['09-07T09:00', '09-07T10:00'],
            ['09-10T15:30', '09-10T16:30'],
            ['09-14T09:00', '09-14T10:00']
        ])
        expect(new Set(out.map(({ id }) => id)).size).toBe(3)
    })

    it('gives way to exDates and stays outside count and until', () => {
        const exDates = [at('2026-09-10T15:30')]
        expect(days({ ...rule, exDates }, '2026-09-07', { to: '2026-10-01' })).toEqual([
            '2026-09-07',
            '2026-09-14'
        ])
        const until = at('2026-09-08T00:00')
        const late = { freq: 'daily' as const, until, rDates: [at('2026-09-20T09:00')] }
        expect(days(late, '2026-09-07', { to: '2026-10-01' })).toEqual(['2026-09-07', '2026-09-20'])
    })

    it('appears only in the range it overlaps', () => {
        expect(days(rule, '2026-09-07', { from: '2026-09-10', to: '2026-09-11' })).toEqual([
            '2026-09-10'
        ])
        expect(days(rule, '2026-09-07', { from: '2026-09-11', to: '2026-09-12' })).toEqual([])
    })
})

describe('a start that does not match its rule', () => {
    it('is not an occurrence', () => {
        const rule: RecurrenceRule = { freq: 'monthly', byMonthDay: [15], count: 2 }
        expect(days(rule, '2026-09-07', { to: '2027-01-01' })).toEqual(['2026-09-15', '2026-10-15'])
    })
})

describe('a rule that never matches', () => {
    it.each<[string, RecurrenceRule]>([
        ['30 February', { freq: 'yearly', byMonth: [2], byMonthDay: [30] }],
        ['31 April by month', { freq: 'monthly', interval: 12, byMonthDay: [31] }],
        ['month 13', { freq: 'daily', byMonth: [13] }],
        ['a weekday the interval misses', { freq: 'daily', interval: 7, byDay: [3] }],
        ['a sixth Monday', { freq: 'monthly', byDay: [{ day: 1, ordinal: 6 }] }],
        ['the 40th of a week', { freq: 'weekly', bySetPos: [40] }],
        ['with a count', { freq: 'yearly', count: 5, byMonth: [2], byMonthDay: [30] }]
    ])('returns nothing at once: %s', (_, rule) => {
        const from = performance.now()
        expect(days(rule, '2026-04-06', { from: '2046-04-01', to: '2046-05-01' })).toEqual([])
        expect(performance.now() - from).toBeLessThan(250)
    })
})

describe('a narrow rule with a high count', () => {
    it('is walked from its start within 250ms over a century', () => {
        const rule: RecurrenceRule = { freq: 'monthly', byDay: [5], byMonthDay: [13], count: 500 }
        const from = performance.now()
        const out = days(rule, '1926-01-01', { from: '2026-01-01', to: '2027-01-01' })
        expect(out).toEqual(['2026-02-13', '2026-03-13', '2026-11-13'])
        expect(performance.now() - from).toBeLessThan(250)
    })
})

describe('clock changes', () => {
    it.each<[string, string, RecurrenceRule, string[]]>([
        [
            'America/New_York',
            '2026-02-08',
            { freq: 'monthly', byDay: [{ day: 0, ordinal: 2 }] },
            ['2026-02-08T09:00:00-05:00', '2026-03-08T09:00:00-04:00', '2026-04-12T09:00:00-04:00']
        ],
        [
            'America/New_York',
            '2025-11-02',
            { freq: 'yearly', byMonth: [11], byDay: [{ day: 0, ordinal: 1 }] },
            ['2025-11-02T09:00:00-05:00', '2026-11-01T09:00:00-05:00']
        ],
        [
            'Europe/London',
            '2026-02-22',
            { freq: 'monthly', byDay: [{ day: 0, ordinal: -1 }] },
            ['2026-02-22T09:00:00+00:00', '2026-03-29T09:00:00+01:00', '2026-04-26T09:00:00+01:00']
        ],
        [
            'Europe/London',
            '2025-10-26',
            { freq: 'yearly', byMonth: [10], byDay: [{ day: 0, ordinal: -1 }] },
            ['2025-10-26T09:00:00+00:00', '2026-10-25T09:00:00+00:00']
        ],
        [
            'Australia/Sydney',
            '2026-03-01',
            { freq: 'monthly', byDay: [{ day: 0, ordinal: 1 }] },
            ['2026-03-01T09:00:00+11:00', '2026-04-05T09:00:00+10:00', '2026-05-03T09:00:00+10:00']
        ],
        [
            'Australia/Sydney',
            '2025-10-05',
            { freq: 'yearly', byMonth: [10], byDay: [{ day: 0, ordinal: 1 }] },
            ['2025-10-05T09:00:00+11:00', '2026-10-04T09:00:00+11:00']
        ]
    ])('keeps nine o clock in %s from %s', (zone, first, rule, expected) => {
        const out = expand({ ...rule, count: expected.length }, first, { to: '2027-01-01', zone })
        expect(out.map(({ start }) => start.toString())).toEqual(
            expected.map((instant) => `${instant}[${zone}]`)
        )
    })
})

describe('fields a frequency does not allow', () => {
    it.each<[RecurrenceRule, string[]]>([
        [
            { freq: 'daily', byWeekNo: [1], byYearDay: [1], byMonthDay: [1] },
            ['byWeekNo', 'byYearDay']
        ],
        [
            { freq: 'weekly', byMonthDay: [1], byDay: [{ day: 1, ordinal: -1 }] },
            ['byMonthDay', 'byDay ordinals']
        ],
        [{ freq: 'monthly', byWeekNo: [1], byMonthDay: [1], bySetPos: [1] }, ['byWeekNo']],
        [{ freq: 'yearly', byWeekNo: [1], byDay: [{ day: 1, ordinal: 1 }] }, ['byDay ordinals']],
        [
            {
                freq: 'yearly',
                byYearDay: [1],
                byMonth: [1],
                rDates: [],
                byDay: [{ day: 1, ordinal: 1 }]
            },
            []
        ],
        [{ freq: 'weekly', byMonthDay: [] }, []]
    ])('are listed: %o', (rule, expected) => {
        expect(unsupportedFields(rule)).toEqual(expected)
    })

    it('are warned about once per series and otherwise ignored', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
        const rule: RecurrenceRule = { freq: 'weekly', byMonthDay: [1] }
        const plain = days({ freq: 'weekly' }, '2026-09-07', { to: '2026-10-01' })
        expect(days(rule, '2026-09-07', { to: '2026-10-01' })).toEqual(plain)
        days(rule, '2026-09-07', { to: '2026-10-01' })
        expect(warn).toHaveBeenCalledTimes(1)
        expect(warn.mock.calls[0][0]).toContain('byMonthDay')
    })
})

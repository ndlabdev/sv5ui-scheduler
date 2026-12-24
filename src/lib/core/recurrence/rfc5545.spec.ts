import { parseZonedDateTime } from '@internationalized/date'
import { describe, expect, it } from 'vitest'
import type { WeekDay } from '../../types/range.types.js'
import type { RecurrenceRule } from '../../types/recurrence.types.js'
import { expandSeries } from './expand.js'

const ZONE = 'America/New_York'
const at = (iso: string) => parseZonedDateTime(`${iso}[${ZONE}]`)
const EVERY_DAY: WeekDay[] = [0, 1, 2, 3, 4, 5, 6]
const CHRISTMAS_EVE = at('1997-12-23T19:00')

function datesOf(rule: RecurrenceRule, first: string, until: string): string[] {
    const start = at(`${first}T09:00`)
    const series = { id: 's', title: 's', start, end: start.add({ hours: 1 }), recurrence: rule }
    const range = { start: at('1990-01-01T00:00'), end: at(`${until}T00:00`) }
    return expandSeries(series, range, { weekStartsOn: 1 }).map(({ event }) => {
        expect([event.start.hour, event.end.hour]).toEqual([9, 10])
        return event.start.toString().slice(0, 10)
    })
}

function dates(text: string): string[] {
    return text
        .trim()
        .split(/\s*;\s*/)
        .flatMap((group) => {
            const [month, days] = group.split(' ')
            return days.split(',').map((day) => `${month}-${day.padStart(2, '0')}`)
        })
}

type Example = [name: string, first: string, rule: RecurrenceRule, end: string, expected: string]

const EXAMPLES: Example[] = [
    [
        'daily for 10 occurrences',
        '1997-09-02',
        { freq: 'daily', count: 10 },
        '1998-01-01',
        '1997-09 2,3,4,5,6,7,8,9,10,11'
    ],
    [
        'every other day',
        '1997-09-02',
        { freq: 'daily', interval: 2 },
        '1997-09-13',
        '1997-09 2,4,6,8,10,12'
    ],
    [
        'every 10 days, 5 occurrences',
        '1997-09-02',
        { freq: 'daily', interval: 10, count: 5 },
        '1998-01-01',
        '1997-09 2,12,22; 1997-10 2,12'
    ],
    [
        'weekly for 10 occurrences',
        '1997-09-02',
        { freq: 'weekly', count: 10 },
        '1998-01-01',
        '1997-09 2,9,16,23,30; 1997-10 7,14,21,28; 1997-11 4'
    ],
    [
        'every other week',
        '1997-09-02',
        { freq: 'weekly', interval: 2, weekStart: 0 },
        '1998-02-20',
        '1997-09 2,16,30; 1997-10 14,28; 1997-11 11,25; 1997-12 9,23; 1998-01 6,20; 1998-02 3,17'
    ],
    [
        'weekly on Tuesday and Thursday for five weeks',
        '1997-09-02',
        { freq: 'weekly', count: 10, weekStart: 0, byDay: [2, 4] },
        '1998-01-01',
        '1997-09 2,4,9,11,16,18,23,25,30; 1997-10 2'
    ],
    [
        'every other week on Monday, Wednesday and Friday until December 24',
        '1997-09-01',
        { freq: 'weekly', interval: 2, until: CHRISTMAS_EVE, weekStart: 0, byDay: [1, 3, 5] },
        '1998-02-01',
        '1997-09 1,3,5,15,17,19,29; 1997-10 1,3,13,15,17,27,29,31; 1997-11 10,12,14,24,26,28; 1997-12 8,10,12,22'
    ],
    [
        'every other week on Tuesday and Thursday, 8 occurrences',
        '1997-09-02',
        { freq: 'weekly', interval: 2, count: 8, weekStart: 0, byDay: [2, 4] },
        '1998-01-01',
        '1997-09 2,4,16,18,30; 1997-10 2,14,16'
    ],
    [
        'monthly on the first Friday for 10 occurrences',
        '1997-09-05',
        { freq: 'monthly', count: 10, byDay: [{ day: 5, ordinal: 1 }] },
        '1999-01-01',
        '1997-09 5; 1997-10 3; 1997-11 7; 1997-12 5; 1998-01 2; 1998-02 6; 1998-03 6; 1998-04 3; 1998-05 1; 1998-06 5'
    ],
    [
        'monthly on the first Friday until December 24',
        '1997-09-05',
        { freq: 'monthly', until: CHRISTMAS_EVE, byDay: [{ day: 5, ordinal: 1 }] },
        '1999-01-01',
        '1997-09 5; 1997-10 3; 1997-11 7; 1997-12 5'
    ],
    [
        'every other month on the first and last Sunday',
        '1997-09-07',
        {
            freq: 'monthly',
            interval: 2,
            count: 10,
            byDay: [
                { day: 0, ordinal: 1 },
                { day: 0, ordinal: -1 }
            ]
        },
        '1999-01-01',
        '1997-09 7,28; 1997-11 2,30; 1998-01 4,25; 1998-03 1,29; 1998-05 3,31'
    ],
    [
        'monthly on the second to last Monday for 6 months',
        '1997-09-22',
        { freq: 'monthly', count: 6, byDay: [{ day: 1, ordinal: -2 }] },
        '1999-01-01',
        '1997-09 22; 1997-10 20; 1997-11 17; 1997-12 22; 1998-01 19; 1998-02 16'
    ],
    [
        'monthly on the third to last day',
        '1997-09-28',
        { freq: 'monthly', byMonthDay: [-3] },
        '1998-03-01',
        '1997-09 28; 1997-10 29; 1997-11 28; 1997-12 29; 1998-01 29; 1998-02 26'
    ],
    [
        'monthly on the 2nd and the 15th',
        '1997-09-02',
        { freq: 'monthly', count: 10, byMonthDay: [2, 15] },
        '1999-01-01',
        '1997-09 2,15; 1997-10 2,15; 1997-11 2,15; 1997-12 2,15; 1998-01 2,15'
    ],
    [
        'monthly on the first and last day',
        '1997-09-30',
        { freq: 'monthly', count: 10, byMonthDay: [1, -1] },
        '1999-01-01',
        '1997-09 30; 1997-10 1,31; 1997-11 1,30; 1997-12 1,31; 1998-01 1,31; 1998-02 1'
    ],
    [
        'every 18 months on the 10th to the 15th',
        '1997-09-10',
        { freq: 'monthly', interval: 18, count: 10, byMonthDay: [10, 11, 12, 13, 14, 15] },
        '2001-01-01',
        '1997-09 10,11,12,13,14,15; 1999-03 10,11,12,13'
    ],
    [
        'every Tuesday, every other month',
        '1997-09-02',
        { freq: 'monthly', interval: 2, byDay: [2] },
        '1998-04-01',
        '1997-09 2,9,16,23,30; 1997-11 4,11,18,25; 1998-01 6,13,20,27; 1998-03 3,10,17,24,31'
    ],
    [
        'yearly in June and July',
        '1997-06-10',
        { freq: 'yearly', count: 10, byMonth: [6, 7] },
        '2003-01-01',
        '1997-06 10; 1997-07 10; 1998-06 10; 1998-07 10; 1999-06 10; 1999-07 10; 2000-06 10; 2000-07 10; 2001-06 10; 2001-07 10'
    ],
    [
        'every other year in January, February and March',
        '1997-03-10',
        { freq: 'yearly', interval: 2, count: 10, byMonth: [1, 2, 3] },
        '2005-01-01',
        '1997-03 10; 1999-01 10; 1999-02 10; 1999-03 10; 2001-01 10; 2001-02 10; 2001-03 10; 2003-01 10; 2003-02 10; 2003-03 10'
    ],
    [
        'every third year on the 1st, 100th and 200th day',
        '1997-01-01',
        { freq: 'yearly', interval: 3, count: 10, byYearDay: [1, 100, 200] },
        '2010-01-01',
        '1997-01 1; 1997-04 10; 1997-07 19; 2000-01 1; 2000-04 9; 2000-07 18; 2003-01 1; 2003-04 10; 2003-07 19; 2006-01 1'
    ],
    [
        'every 20th Monday of the year',
        '1997-05-19',
        { freq: 'yearly', byDay: [{ day: 1, ordinal: 20 }] },
        '2000-01-01',
        '1997-05 19; 1998-05 18; 1999-05 17'
    ],
    [
        'Monday of week 20',
        '1997-05-12',
        { freq: 'yearly', byWeekNo: [20], byDay: [1] },
        '2000-01-01',
        '1997-05 12; 1998-05 11; 1999-05 17'
    ],
    [
        'every Thursday in March',
        '1997-03-13',
        { freq: 'yearly', byMonth: [3], byDay: [4] },
        '2000-01-01',
        '1997-03 13,20,27; 1998-03 5,12,19,26; 1999-03 4,11,18,25'
    ],
    [
        'every Thursday in June, July and August',
        '1997-06-05',
        { freq: 'yearly', byDay: [4], byMonth: [6, 7, 8] },
        '1998-07-01',
        '1997-06 5,12,19,26; 1997-07 3,10,17,24,31; 1997-08 7,14,21,28; 1998-06 4,11,18,25'
    ],
    [
        'every Friday the 13th',
        '1997-09-02',
        {
            freq: 'monthly',
            byDay: [5],
            byMonthDay: [13],
            exDates: [at('1997-09-02T09:00')]
        },
        '2001-01-01',
        '1998-02 13; 1998-03 13; 1998-11 13; 1999-08 13; 2000-10 13'
    ],
    [
        'the first Saturday that follows the first Sunday of the month',
        '1997-09-13',
        { freq: 'monthly', byDay: [6], byMonthDay: [7, 8, 9, 10, 11, 12, 13] },
        '1998-06-30',
        '1997-09 13; 1997-10 11; 1997-11 8; 1997-12 13; 1998-01 10; 1998-02 7; 1998-03 7; 1998-04 11; 1998-05 9; 1998-06 13'
    ],
    [
        'every 4 years, the first Tuesday after a Monday in November',
        '1996-11-05',
        {
            freq: 'yearly',
            interval: 4,
            byMonth: [11],
            byDay: [2],
            byMonthDay: [2, 3, 4, 5, 6, 7, 8]
        },
        '2005-01-01',
        '1996-11 5; 2000-11 7; 2004-11 2'
    ],
    [
        'the third of the Tuesdays, Wednesdays and Thursdays of the month',
        '1997-09-04',
        { freq: 'monthly', count: 3, byDay: [2, 3, 4], bySetPos: [3] },
        '1999-01-01',
        '1997-09 4; 1997-10 7; 1997-11 6'
    ],
    [
        'the second to last weekday of the month',
        '1997-09-29',
        { freq: 'monthly', byDay: [1, 2, 3, 4, 5], bySetPos: [-2] },
        '1998-04-01',
        '1997-09 29; 1997-10 30; 1997-11 27; 1997-12 30; 1998-01 29; 1998-02 26; 1998-03 30'
    ],
    [
        'every other week counted from Monday',
        '1997-08-05',
        { freq: 'weekly', interval: 2, count: 4, byDay: [2, 0], weekStart: 1 },
        '1998-01-01',
        '1997-08 5,10,19,24'
    ],
    [
        'the same weeks counted from Sunday',
        '1997-08-05',
        { freq: 'weekly', interval: 2, count: 4, byDay: [2, 0], weekStart: 0 },
        '1998-01-01',
        '1997-08 5,17,19,31'
    ],
    [
        'the 15th and the 30th, where February has none',
        '2007-01-15',
        { freq: 'monthly', byMonthDay: [15, 30], count: 5 },
        '2008-01-01',
        '2007-01 15,30; 2007-02 15; 2007-03 15,30'
    ]
]

describe('the examples of RFC 5545 section 3.8.5.3', () => {
    it.each(EXAMPLES)('%s', (...[, first, rule, end, expected]) => {
        expect(datesOf(rule, first, end)).toEqual(dates(expected))
    })

    it.each<[string, RecurrenceRule, number, string]>([
        ['daily until December 24', { freq: 'daily', until: CHRISTMAS_EVE }, 113, '1997-12-23'],
        ['weekly until December 24', { freq: 'weekly', until: CHRISTMAS_EVE }, 17, '1997-12-23']
    ])('%s', (_, rule, count, last) => {
        const out = datesOf(rule, '1997-09-02', '1998-06-01')
        expect(out).toHaveLength(count)
        expect(out.at(-1)).toBe(last)
    })

    it.each<[string, RecurrenceRule]>([
        ['yearly', { freq: 'yearly', byMonth: [1], byDay: EVERY_DAY }],
        ['daily', { freq: 'daily', byMonth: [1] }]
    ])('every day in January for 3 years, written as a %s rule', (_, rule) => {
        const out = datesOf({ ...rule, until: at('2000-01-31T09:00') }, '1998-01-01', '2001-01-01')
        expect(out).toHaveLength(93)
        expect(new Set(out.map((date) => date.slice(5, 7)))).toEqual(new Set(['01']))
        expect(out.at(-1)).toBe('2000-01-31')
    })
})

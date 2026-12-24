import { describe, expect, it } from 'vitest'
import { parseICalendar } from './index.js'

const OPTIONS = { timeZone: 'Europe/London', limit: Infinity }
const TOO_SLOW = 3000

const wrap = (...lines: (string | string[])[]) =>
    ['BEGIN:VCALENDAR', ...lines.flat(), 'END:VCALENDAR'].join('\n')
const event = (...lines: string[]) => ['BEGIN:VEVENT', ...lines, 'END:VEVENT']
const start = 'DTSTART:20260904T090000'
const many = (count: number, line: (index: number) => string | string[]) =>
    Array.from({ length: count }, (_, index) => line(index)).flat()
const zone = (name: string, ...rules: string[]) => [
    'BEGIN:VTIMEZONE',
    `TZID:${name}`,
    ...rules.flatMap((rule, index) => [
        'BEGIN:STANDARD',
        `DTSTART:16010101T${String(index % 24).padStart(2, '0')}0000`,
        `RRULE:FREQ=YEARLY;BYMONTH=${(index % 12) + 1};${rule}`,
        'TZOFFSETFROM:+0123',
        'TZOFFSETTO:+0123',
        'END:STANDARD'
    ]),
    'END:VTIMEZONE'
]

const FILES: [string, () => string][] = [
    ['ten thousand events', () => wrap(many(10000, (i) => event(`UID:${i}`, start)))],
    ['one line of a million quotes', () => `X;P=${'"'.repeat(1000000)}`],
    ['one line of a million separators', () => `X${';'.repeat(1000000)}:1`],
    ['a line folded two hundred thousand times', () => `A:1${'\n x'.repeat(200000)}`],
    [
        'text of a million backslashes',
        () => wrap(event('UID:a', start, `SUMMARY:${'\\'.repeat(1000000)}`))
    ],
    [
        'two hundred thousand components that are never closed',
        () => wrap(many(200000, (i) => `BEGIN:X${i}`))
    ],
    [
        'two hundred thousand ends without a beginning',
        () =>
            wrap(
                'BEGIN:VEVENT',
                many(200000, (i) => `END:X${i}`)
            )
    ],
    [
        'ten thousand excluded dates',
        () =>
            wrap(
                event(
                    'UID:a',
                    start,
                    'RRULE:FREQ=DAILY',
                    ...many(10000, () => 'EXDATE:20260905T090000')
                )
            )
    ],
    [
        'ten thousand cancelled occurrences of one series',
        () =>
            wrap(
                event('UID:a', start, 'RRULE:FREQ=DAILY'),
                many(10000, (i) =>
                    event(
                        'UID:a',
                        'STATUS:CANCELLED',
                        `RECURRENCE-ID:${2000 + (i % 1000)}0101T${String(i % 24).padStart(2, '0')}0000`
                    )
                )
            )
    ],
    [
        'rules that never match',
        () =>
            wrap(
                many(2000, (i) =>
                    event(
                        `UID:${i}`,
                        start,
                        'RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=31;COUNT=99999'
                    )
                )
            )
    ],
    [
        'two thousand zones of their own',
        () =>
            wrap(
                many(2000, (i) => zone(`Z${i}`, 'BYDAY=1SU', 'BYDAY=-1SU')),
                many(2000, (i) => event(`UID:${i}`, `DTSTART;TZID=Z${i}:20260904T090000`))
            )
    ],
    [
        'a zone of five hundred rules used in a thousand years',
        () =>
            wrap(
                zone('Z', ...many(500, () => 'BYDAY=1SU')),
                many(1000, (i) => event(`UID:${i}`, `DTSTART;TZID=Z:${2000 + i}0904T090000`))
            )
    ]
]

describe('files made to be slow', () => {
    it.each(FILES)('%s', (_, file) => {
        const text = file()
        const before = performance.now()
        parseICalendar(text, OPTIONS)
        expect(performance.now() - before).toBeLessThan(TOO_SLOW)
    })
})

import { describe, expect, it } from 'vitest'
import type { EventInput } from '../types/event.types.js'
import type { RecurrenceRuleInput } from '../types/recurrence.types.js'
import { EventStore } from '../core/store/event-store.svelte.js'
import { isSameEvent, readEvents } from '../core/store/normalize.js'
import { toZoned } from '../core/time/zone.js'
import { parseICalendar, toICalendar } from './index.js'
import type { ToICalendarOptions } from './ical.types.js'

const LONDON = 'Europe/London'
const STAMP = '2026-01-01T00:00:00Z'

function write(events: EventInput[], options: Partial<ToICalendarOptions> = {}): string {
    return toICalendar(events, { timeZone: LONDON, stamp: STAMP, ...options })
}

function again(events: EventInput[], options: Partial<ToICalendarOptions> = {}) {
    const timeZone = options.timeZone ?? LONDON
    return parseICalendar(write(events, options), { timeZone })
}

function eventLines(file: string, name: string): string[] {
    const events = file.slice(file.indexOf('BEGIN:VEVENT')).replaceAll('\r\n ', '')
    return events.split('\r\n').filter((line) => line.startsWith(name))
}

function shown(events: EventInput[], from: string, to: string, timeZone = LONDON): string[] {
    const store = new EventStore([], () => ({ weekStartsOn: 1, timeZone }))
    for (const event of readEvents(events, timeZone).events) store.apply({ type: 'upsert', event })
    return store
        .query({ start: toZoned(from, timeZone), end: toZoned(to, timeZone) })
        .map(({ start, title }) => `${start.toString().slice(0, 16)} ${title}`)
        .sort()
}

const event = (fields: Partial<EventInput> = {}): EventInput => ({
    id: 'a',
    title: 'Meeting',
    start: '2026-09-04T09:00',
    end: '2026-09-04T10:00',
    ...fields
})
const series = (recurrence: RecurrenceRuleInput, fields: Partial<EventInput> = {}) =>
    event({ recurrence, ...fields })

function expectSame(events: EventInput[], timeZone = LONDON): void {
    const expected = readEvents(events, timeZone).events
    const { events: actual, skipped, adjusted } = again(events, { timeZone })
    expect([skipped, adjusted]).toEqual([[], []])
    expect(actual.map(({ id }) => id)).toEqual(expected.map(({ id }) => id))
    const differing = actual.filter((item, index) => !isSameEvent(item, expected[index]))
    expect(differing).toEqual([])
}

describe('a round trip', () => {
    it.each<[string, EventInput]>([
        ['a timed event', event()],
        ['an event over midnight', event({ end: '2026-09-05T02:00' })],
        ['an all-day event', event({ start: '2026-09-04', end: '2026-09-07', allDay: true })],
        ['text with every special character', event({ title: 'a, b; c\\n "d": ü\n🍲' })],
        ['an empty title', event({ title: '' })],
        ['a zone of its own', event({ start: toZoned('2026-09-04T09:00', 'Asia/Tokyo') })],
        [
            'a start and an end in two zones',
            event({
                start: toZoned('2026-09-04T09:00', 'Asia/Tokyo'),
                end: toZoned('2026-09-04T09:00', 'Europe/Paris')
            })
        ],
        ['UTC', event({ start: toZoned('2026-09-04T09:00', 'UTC') })]
    ])('keeps %s', (_, input) => expectSame([input]))

    it.each<[string, RecurrenceRuleInput]>([
        ['a daily rule', { freq: 'daily', interval: 3, count: 9 }],
        ['week days', { freq: 'weekly', byDay: [1, 5] }],
        ['a week start', { freq: 'weekly', interval: 2, byDay: [0, 5], weekStart: 0 }],
        ['an ordinal', { freq: 'monthly', byDay: [{ day: 5, ordinal: 1 }] }],
        [
            'the fourth and the last working day',
            { freq: 'monthly', byDay: [1, 2, 3, 4, 5], bySetPos: [4, -1] }
        ],
        ['days of the month', { freq: 'monthly', byMonthDay: [4, -1] }],
        ['months', { freq: 'yearly', byMonth: [3, 9], byDay: [{ day: 5, ordinal: 1 }] }],
        ['days of the year', { freq: 'yearly', byYearDay: [247, -1] }],
        ['week numbers', { freq: 'yearly', byWeekNo: [36], byDay: [5] }],
        ['an end', { freq: 'weekly', until: '2026-12-04T09:00' }],
        [
            'excluded and extra dates',
            {
                freq: 'weekly',
                exDates: ['2026-09-11T09:00', '2026-11-06T09:00'],
                rDates: ['2026-09-08T14:30']
            }
        ]
    ])('keeps %s', (_, rule) => expectSame([series(rule)]))

    it('keeps an all-day series with its end and exceptions', () => {
        const recurrence: RecurrenceRuleInput = {
            freq: 'weekly',
            until: '2026-12-04',
            exDates: ['2026-09-11'],
            rDates: ['2026-09-08']
        }
        const input = series(recurrence, { start: '2026-09-04', end: '2026-09-05', allDay: true })
        expectSame([input])
        expect(eventLines(write([input]), 'EXDATE')).toEqual(['EXDATE;VALUE=DATE:20260911'])
        expect(eventLines(write([input]), 'RRULE')).toEqual(['RRULE:FREQ=WEEKLY;UNTIL=20261204'])
    })

    it('keeps an event in the hour that happens twice', () => {
        const start = toZoned('2026-10-25T01:30:00Z', LONDON)
        const { events } = again([event({ start, end: start.add({ hours: 1 }) })])
        expect(events[0].start.compare(start)).toBe(0)
    })

    it.each(['Europe/London', 'America/New_York', 'Australia/Sydney'])(
        'keeps the clock time of a weekly event in %s when the clocks change',
        (timeZone) => {
            const input = [
                series({ freq: 'weekly' }, { start: '2026-01-02T09:00', end: '2026-01-02T10:00' })
            ]
            const { events } = again(input, { timeZone })
            const year = ['2026-01-01', '2027-01-01'] as const
            const starts = shown(events, ...year, timeZone)
            expect(starts).toHaveLength(52)
            expect(starts.every((start) => start.includes('T09:00'))).toBe(true)
            expect(starts).toEqual(shown(input, ...year, timeZone))
        }
    )

    it('keeps the clock time where the series lives when it is shown elsewhere', () => {
        const start = toZoned('2026-03-06T09:00', 'America/New_York')
        const input = [series({ freq: 'weekly' }, { start, end: start.add({ hours: 1 }) })]
        const range = ['2026-03-01', '2026-04-15'] as const
        const expected = ['06T14:00', '13T13:00', '20T13:00', '27T13:00', '03T14:00', '10T14:00']
        const starts = shown(again(input).events, ...range)
        expect(starts.map((text) => text.slice(8, 16))).toEqual(expected)
        expect(starts).toEqual(shown(input, ...range))
    })
})

describe('changed occurrences', () => {
    const friday = series({ freq: 'weekly', byDay: [5] })
    const thursday = event({
        id: 'moved',
        title: 'Moved',
        seriesId: 'a',
        originalStart: '2026-09-18T09:00',
        start: '2026-09-17T14:00',
        end: '2026-09-17T15:00'
    })

    it('shows a Friday meeting moved to Thursday once', () => {
        const file = write([friday, thursday])
        expect(eventLines(file, 'UID')).toEqual(['UID:a', 'UID:a'])
        expect(eventLines(file, 'RECURRENCE-ID')).toEqual([
            'RECURRENCE-ID;TZID=Europe/London:20260918T090000'
        ])
        const { events } = parseICalendar(file, { timeZone: LONDON })
        expect(shown(events, '2026-09-07', '2026-09-28')).toEqual([
            '2026-09-11T09:00 Meeting',
            '2026-09-17T14:00 Moved',
            '2026-09-25T09:00 Meeting'
        ])
    })

    it('does so across a change of the clocks', () => {
        const moved = {
            ...thursday,
            originalStart: '2026-10-30T09:00',
            start: '2026-10-22T09:00',
            end: '2026-10-22T10:00'
        }
        expect(shown(again([friday, moved]).events, '2026-10-19', '2026-11-07')).toEqual([
            '2026-10-22T09:00 Moved',
            '2026-10-23T09:00 Meeting',
            '2026-11-06T09:00 Meeting'
        ])
    })

    it('names the day for an all-day series and the clock of the series otherwise', () => {
        const allDay = { ...friday, start: '2026-09-04', end: '2026-09-05', allDay: true }
        const timed = { ...thursday, originalStart: '2026-09-18' }
        expect(eventLines(write([allDay, timed]), 'RECURRENCE-ID')).toEqual([
            'RECURRENCE-ID;VALUE=DATE:20260918'
        ])
        const start = toZoned('2026-09-04T09:00', 'Asia/Tokyo')
        const elsewhere = { ...friday, start, end: start.add({ hours: 1 }) }
        const replaced = { ...thursday, originalStart: '2026-09-18T01:00' }
        expect(eventLines(write([elsewhere, replaced]), 'RECURRENCE-ID')).toEqual([
            'RECURRENCE-ID;TZID=Asia/Tokyo:20260918T090000'
        ])
    })

    it('gives the same file again after a round trip', () => {
        const file = write([friday, thursday])
        const { events } = parseICalendar(file, { timeZone: LONDON })
        expect(write(events)).toBe(file)
    })
})

describe('toICalendar', () => {
    it('ends every line with CRLF and keeps it within 75 octets', () => {
        const file = write([event({ title: 'Ünï 🍲 '.repeat(40) })])
        expect(file.endsWith('END:VCALENDAR\r\n')).toBe(true)
        expect(file.replaceAll('\r\n', '')).not.toMatch(/[\r\n]/)
        const sizes = file.split('\r\n').map((line) => new TextEncoder().encode(line).length)
        expect(Math.max(...sizes)).toBeLessThanOrEqual(75)
    })

    it('describes every zone it names, once', () => {
        const start = toZoned('2026-09-04T09:00', 'Asia/Tokyo')
        const file = write([
            event(),
            event({ id: 'b' }),
            event({ id: 'c', start, end: start.add({ hours: 1 }) })
        ])
        const zones = file.split('\r\n').filter((line) => line.startsWith('TZID:'))
        expect(zones).toEqual(['TZID:Europe/London', 'TZID:Asia/Tokyo'])
    })

    it('writes UTC and whole days without a zone', () => {
        const start = toZoned('2026-09-04T09:00', 'UTC')
        const file = write([
            event({ start, end: start.add({ hours: 1 }) }),
            event({ id: 'b', start: '2026-09-04', end: '2026-09-05', allDay: true })
        ])
        expect(file).not.toContain('VTIMEZONE')
        expect(eventLines(file, 'DTSTART')).toEqual([
            'DTSTART:20260904T090000Z',
            'DTSTART;VALUE=DATE:20260904'
        ])
    })

    it('names the calendar and the time it was made', () => {
        const file = write([event()], { name: 'Team; one' })
        expect(file).toContain('\r\nX-WR-CALNAME:Team\\; one\r\n')
        expect(eventLines(file, 'DTSTAMP')).toEqual(['DTSTAMP:20260101T000000Z'])
        const now = toICalendar([event()], { timeZone: LONDON })
        expect(eventLines(now, 'DTSTAMP')[0]).toMatch(/^DTSTAMP:\d{8}T\d{6}Z$/)
    })

    it('writes the week start the scheduler uses where it matters', () => {
        const rule = (recurrence: RecurrenceRuleInput) =>
            eventLines(write([series(recurrence)], { weekStartsOn: 0 }), 'RRULE')[0]
        expect(rule({ freq: 'weekly', interval: 2 })).toContain(';WKST=SU')
        expect(rule({ freq: 'weekly' })).toBe('RRULE:FREQ=WEEKLY')
    })

    it('leaves out fields the frequency does not allow, as the scheduler does', () => {
        const recurrence: RecurrenceRuleInput = {
            freq: 'weekly',
            byMonthDay: [4],
            byDay: [5, { day: 1, ordinal: 2 }]
        }
        expect(eventLines(write([series(recurrence)]), 'RRULE')).toEqual([
            'RRULE:FREQ=WEEKLY;BYDAY=FR'
        ])
    })

    it('excludes a start that does not match its rule, which the scheduler does not show', () => {
        const input = [series({ freq: 'weekly', byDay: [1] })]
        expect(eventLines(write(input), 'EXDATE')).toHaveLength(1)
        const range = ['2026-09-01', '2026-09-20'] as const
        expect(shown(again(input).events, ...range)).toEqual(shown(input, ...range))
    })

    it('writes the details map supplies, which cannot break out of their line', () => {
        const map = () => ({
            description: 'One\nTwo, three',
            location: 'Room\r\nEND:VEVENT',
            url: 'https://example.com/\r\nX:1',
            categories: ['a,b', 'c']
        })
        const file = write([event()], { map })
        expect(eventLines(file, 'DESCRIPTION')).toEqual(['DESCRIPTION:One\\nTwo\\, three'])
        expect(eventLines(file, 'END:VEVENT')).toHaveLength(1)
        expect(eventLines(file, 'X:1')).toEqual([])
        const { events } = parseICalendar(file, {
            timeZone: LONDON,
            map: (source) => ({ data: source })
        })
        expect(events[0].data).toMatchObject({
            description: 'One\nTwo, three',
            location: 'Room\nEND:VEVENT',
            categories: ['a,b', 'c']
        })
    })

    it('leaves out what the scheduler cannot show and keeps the last of one id', () => {
        const file = write([
            event({ id: 'bad', end: '2026-09-04T09:00' }),
            event({ title: 'First' }),
            event({ title: 'Last' })
        ])
        expect(eventLines(file, 'SUMMARY')).toEqual(['SUMMARY:Last'])
    })

    it('writes no events as an empty calendar', () => {
        expect(write([])).toBe(
            [
                'BEGIN:VCALENDAR',
                'VERSION:2.0',
                'PRODID:-//sv5ui//scheduler//EN',
                'CALSCALE:GREGORIAN',
                'END:VCALENDAR',
                ''
            ].join('\r\n')
        )
    })
})

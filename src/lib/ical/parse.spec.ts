import { describe, expect, it } from 'vitest'
import type { SchedulerEvent } from '../types/event.types.js'
import { parseICalendar } from './index.js'
import type { ParseICalendarOptions } from './ical.types.js'

const LONDON = { timeZone: 'Europe/London' }

function file(...events: string[][]): string {
    const lines = events.flatMap((lines) => ['BEGIN:VEVENT', ...lines, 'END:VEVENT'])
    return ['BEGIN:VCALENDAR', ...lines, 'END:VCALENDAR'].join('\r\n')
}

const event = (...lines: string[]) => ['UID:a', 'SUMMARY:A', ...lines]
const timed = (...lines: string[]) =>
    event('DTSTART:20260904T090000', 'DTEND:20260904T100000', ...lines)

function read(events: string[][], options: Partial<ParseICalendarOptions> = {}) {
    return parseICalendar(file(...events), { ...LONDON, ...options })
}

const times = ({ start, end }: SchedulerEvent) => [start.toString(), end.toString()]
const local = (dates: { toString(): string }[] = []) => dates.map((date) => date.toString())

describe('times', () => {
    const start = '2026-09-04T09:00:00+01:00[Europe/London]'

    it('reads a time without a zone in the given zone', () => {
        const { events } = read([timed()])
        expect(times(events[0])).toEqual([start, '2026-09-04T10:00:00+01:00[Europe/London]'])
    })

    it('keeps the zone and the clock time of the file', () => {
        const { events } = read([
            event('DTSTART;TZID=Asia/Tokyo:20260904T090000', 'DTEND:20260904T013000Z')
        ])
        expect(times(events[0])).toEqual([
            '2026-09-04T09:00:00+09:00[Asia/Tokyo]',
            '2026-09-04T01:30:00+00:00[UTC]'
        ])
    })

    it.each([
        ['DURATION:PT1H30M', '2026-09-04T10:30'],
        ['DURATION:P1DT15M', '2026-09-05T09:15'],
        ['DURATION:P1W', '2026-09-11T09:00'],
        ['DTEND;VALUE=DATE:20260906', '2026-09-06T00:00']
    ])('reads the end from %s', (line, end) => {
        const { events, adjusted } = read([event('DTSTART:20260904T090000', line)])
        expect(events[0].end.toString()).toContain(end)
        expect(adjusted).toEqual([])
    })

    it('keeps the clock time of a day long duration when the clocks change', () => {
        const { events } = read([event('DTSTART:20261024T090000', 'DURATION:P1D')])
        expect(events[0].end.toString()).toBe('2026-10-25T09:00:00+00:00[Europe/London]')
    })

    it.each([[[]], [['DTEND:20260904T090000']], [['DTEND:20260904T080000']]])(
        'gives a timed event with the end %j the default length and says so',
        (lines) => {
            const events = [event('DTSTART:20260904T090000', ...lines)]
            expect(read(events).events[0].end.toString()).toContain('T09:30')
            expect(read(events, { defaultDurationMinutes: 60 }).events[0].end.toString()).toContain(
                'T10:00'
            )
            expect(read(events).adjusted).toEqual([
                { reason: 'end', line: 2, uid: 'a', title: 'A' }
            ])
        }
    )

    it.each([
        [['DTSTART;VALUE=DATE:20260904'], '2026-09-05', 0],
        [['DTSTART;VALUE=DATE:20260904', 'DTEND;VALUE=DATE:20260907'], '2026-09-07', 0],
        [['DTSTART;VALUE=DATE:20260904', 'DURATION:P2D'], '2026-09-06', 0],
        [['DTSTART;VALUE=DATE:20260904', 'DTEND;VALUE=DATE:20260904'], '2026-09-05', 1]
    ])('reads %j as whole days', (lines, end, adjusted) => {
        const result = read([event(...lines)])
        expect(result.events[0].allDay).toBe(true)
        expect(times(result.events[0])).toEqual([
            '2026-09-04T00:00:00+01:00[Europe/London]',
            `${end}T00:00:00+01:00[Europe/London]`
        ])
        expect(result.adjusted).toHaveLength(adjusted)
    })
})

describe('time zones', () => {
    const custom = (offset: string, ...rule: string[]) => [
        'BEGIN:VTIMEZONE',
        'TZID:Custom',
        'BEGIN:STANDARD',
        'DTSTART:20200101T000000',
        ...rule,
        `TZOFFSETFROM:${offset}`,
        `TZOFFSETTO:${offset}`,
        'END:STANDARD',
        'END:VTIMEZONE'
    ]
    const calendar = (zone: string[], ...lines: string[]) =>
        ['BEGIN:VCALENDAR', ...zone, 'BEGIN:VEVENT', ...lines, 'END:VEVENT', 'END:VCALENDAR'].join(
            '\n'
        )
    const lines = event('DTSTART;TZID=Custom:20260904T090000', 'DURATION:PT1H')

    it('recognises a zone by its offsets when the name says nothing', () => {
        const { events, adjusted } = parseICalendar(calendar(custom('+0545'), ...lines), LONDON)
        expect(events[0].start.toString()).toBe('2026-09-04T09:00:00+05:45[Asia/Kathmandu]')
        expect(adjusted).toEqual([])
    })

    it('uses the offsets of a zone that exists nowhere, and says so for a series', () => {
        const text = (...more: string[]) => calendar(custom('+0123'), ...lines, ...more)
        const single = parseICalendar(text(), LONDON)
        expect(single.events[0].start.toAbsoluteString()).toBe('2026-09-04T07:37:00.000Z')
        expect(single.adjusted).toEqual([])
        const series = parseICalendar(text('RRULE:FREQ=DAILY'), LONDON)
        expect(series.adjusted).toMatchObject([{ reason: 'time-zone', detail: 'Custom' }])
    })

    it.each([
        ['Asia/Tokyo', '2026-09-04T09:00:00+09:00[Asia/Tokyo]'],
        ['Eastern Standard Time', '2026-09-04T09:00:00-04:00[America/New_York]'],
        ['Nowhere', '2026-09-04T09:00:00+01:00[Europe/London]'],
        ['', '2026-09-04T09:00:00+01:00[Europe/London]']
    ])('reads times without a zone in the one of the calendar, %j', (zone, start) => {
        const text = calendar([`X-WR-TIMEZONE:${zone}`], ...timed())
        const { events, adjusted } = parseICalendar(text, LONDON)
        expect(events[0].start.toString()).toBe(start)
        expect(adjusted).toEqual([])
    })

    it('keeps all-day events in the given zone', () => {
        const text = calendar(['X-WR-TIMEZONE:Asia/Tokyo'], ...event('DTSTART:20260904'))
        const { events } = parseICalendar(text, LONDON)
        expect(events[0].start.toString()).toBe('2026-09-04T00:00:00+01:00[Europe/London]')
    })

    it('says when a zone is neither known nor described', () => {
        const { events, adjusted } = read([lines])
        expect(events[0].start.toString()).toBe('2026-09-04T09:00:00+01:00[Europe/London]')
        expect(adjusted).toMatchObject([{ reason: 'time-zone', detail: 'Custom' }])
    })

    it('keeps zones of the same name in two calendars apart', () => {
        const text = [custom('+0545'), custom('+0900')]
            .map((zone, index) => calendar(zone, `UID:${index}`, ...lines.slice(1)))
            .join('\n')
        const { events } = parseICalendar(text, LONDON)
        expect(events.map(({ start }) => start.offset / 60000)).toEqual([345, 540])
    })
})

describe('rules', () => {
    const rule = (value: string, ...lines: string[]) =>
        read([timed(`RRULE:${value}`, ...lines)]).events[0]?.recurrence

    it('reads every part the scheduler has a field for', () => {
        expect(rule('FREQ=MONTHLY;INTERVAL=2;COUNT=5;BYDAY=1FR,-1MO,TU;WKST=SU')).toEqual({
            freq: 'monthly',
            interval: 2,
            count: 5,
            byDay: [{ day: 5, ordinal: 1 }, { day: 1, ordinal: -1 }, 2],
            weekStart: 0
        })
        expect(
            rule('freq=yearly;BYMONTH=9;BYMONTHDAY=4,-1;BYYEARDAY=247,-1;BYWEEKNO=36;BYSETPOS=1')
        ).toMatchObject({
            freq: 'yearly',
            byMonth: [9],
            byMonthDay: [4, -1],
            byYearDay: [247, -1],
            byWeekNo: [36],
            bySetPos: [1]
        })
    })

    it('names Monday as the week start where the scheduler would use its own', () => {
        expect(rule('FREQ=WEEKLY;INTERVAL=2')?.weekStart).toBe(1)
        expect(rule('FREQ=WEEKLY')).toEqual({ freq: 'weekly' })
    })

    it.each([
        ['20261002T080000Z', '2026-10-02T08:00:00.000Z'],
        ['20261002T090000', '2026-10-02T08:00:00.000Z'],
        ['20261002', '2026-10-02T22:59:59.000Z']
    ])('reads UNTIL=%s', (until, instant) => {
        expect(rule(`FREQ=WEEKLY;UNTIL=${until}`)?.until?.toAbsoluteString()).toBe(instant)
    })

    it('reads the last day of an all-day series, also when it is written as a time', () => {
        for (const until of ['20261002', '20261002T235959Z']) {
            const { events } = read([
                event('DTSTART;VALUE=DATE:20260904', `RRULE:FREQ=WEEKLY;UNTIL=${until}`)
            ])
            expect(events[0].recurrence?.until?.toString()).toBe(
                '2026-10-02T00:00:00+01:00[Europe/London]'
            )
        }
    })

    it('reads a count of -1 as none', () => {
        expect(rule('FREQ=DAILY;COUNT=-1')).toEqual({ freq: 'daily' })
        const limited = rule('FREQ=DAILY;UNTIL=20260910T080000Z;COUNT=-1')
        expect(limited?.until?.toAbsoluteString()).toBe('2026-09-10T08:00:00.000Z')
        expect(limited).not.toHaveProperty('count')
    })

    it('accepts parts that repeat what the start says', () => {
        expect(rule('FREQ=DAILY;BYHOUR=9;BYMINUTE=0;BYSECOND=0')).toEqual({ freq: 'daily' })
    })

    it.each([
        'FREQ=HOURLY',
        'FREQ=MINUTELY;INTERVAL=5',
        'FREQ=DAILY;BYHOUR=9,17',
        'FREQ=YEARLY;RSCALE=CHINESE',
        'FREQ=DAILY\r\nRRULE:FREQ=WEEKLY',
        'FREQ=DAILY\r\nEXRULE:FREQ=WEEKLY'
    ])('reports %j as unsupported', (value) => {
        const { events, skipped } = read([timed(`RRULE:${value}`)])
        expect(events).toEqual([])
        expect(skipped).toMatchObject([{ reason: 'unsupported', line: 2, uid: 'a' }])
    })

    it.each([
        'FREQ=SOMETIMES',
        '',
        'FREQ=DAILY;INTERVAL=0',
        'FREQ=DAILY;COUNT=0',
        'FREQ=DAILY;COUNT=-2',
        'FREQ=DAILY;UNTIL=soon',
        'FREQ=YEARLY;BYMONTH=13',
        'FREQ=MONTHLY;BYDAY=0MO',
        'FREQ=MONTHLY;BYMONTHDAY=x'
    ])('reports %j as invalid', (value) => {
        expect(read([timed(`RRULE:${value}`)]).skipped).toMatchObject([{ reason: 'invalid' }])
    })

    it('reads excluded and extra dates in the zone of the series', () => {
        const recurrence = rule(
            'FREQ=WEEKLY',
            'EXDATE:20260911T080000Z,20260918T090000',
            'EXDATE;VALUE=DATE:20260925',
            'RDATE;TZID=Europe/Paris:20260908T150000'
        )
        expect(local(recurrence?.exDates)).toEqual([
            '2026-09-11T09:00:00+01:00[Europe/London]',
            '2026-09-18T09:00:00+01:00[Europe/London]',
            '2026-09-25T09:00:00+01:00[Europe/London]'
        ])
        expect(local(recurrence?.rDates)).toEqual(['2026-09-08T14:00:00+01:00[Europe/London]'])
    })

    it('reads a list of dates without a rule', () => {
        const { events } = read([timed('RDATE:20260908T090000')])
        expect(events[0].recurrence).toMatchObject({ freq: 'daily', count: 1 })
        expect(events[0].recurrence?.rDates).toHaveLength(1)
    })

    it('says when an extra date has a length of its own', () => {
        const same = read([timed('RDATE;VALUE=PERIOD:20260908T090000/PT1H')])
        const other = read([timed('RDATE;VALUE=PERIOD:20260908T090000/20260908T120000')])
        expect(same.adjusted).toEqual([])
        expect(other.adjusted).toMatchObject([{ reason: 'occurrence-length' }])
        expect(other.events[0].recurrence?.rDates).toHaveLength(1)
    })

    it('keeps a start that does not match the rule', () => {
        const recurrence = rule('FREQ=WEEKLY;BYDAY=MO')
        expect(local(recurrence?.rDates)).toEqual(['2026-09-04T09:00:00+01:00[Europe/London]'])
    })
})

describe('changed occurrences', () => {
    const series = timed('RRULE:FREQ=WEEKLY')
    const moved = (...lines: string[]) =>
        event('DTSTART:20260910T140000', 'DTEND:20260910T150000', ...lines)

    it('links an occurrence to the start it replaces', () => {
        const { events } = read([series, moved('RECURRENCE-ID:20260911T080000Z')])
        expect(events[1]).toMatchObject({ id: 'a@2026-09-11T08:00:00.000Z', seriesId: 'a' })
        expect(events[1].originalStart?.toString()).toBe('2026-09-11T09:00:00+01:00[Europe/London]')
    })

    it('does so when it comes before its series, or names only the day', () => {
        const { events } = read([moved('RECURRENCE-ID;VALUE=DATE:20260911'), series])
        expect(events[0].originalStart?.toAbsoluteString()).toBe('2026-09-11T08:00:00.000Z')
    })

    it('excludes a cancelled occurrence', () => {
        const { events, skipped } = read([
            series,
            ['UID:a', 'RECURRENCE-ID:20260911T090000', 'STATUS:CANCELLED']
        ])
        expect(events).toHaveLength(1)
        expect(local(events[0].recurrence?.exDates)).toEqual([
            '2026-09-11T09:00:00+01:00[Europe/London]'
        ])
        expect(skipped).toEqual([])
    })

    it('leaves out a cancelled event with everything that belongs to it', () => {
        const { events, skipped } = read([
            timed('RRULE:FREQ=WEEKLY', 'STATUS:CANCELLED'),
            moved('RECURRENCE-ID:20260911T090000')
        ])
        expect(events).toEqual([])
        expect(skipped.map(({ reason }) => reason)).toEqual(['cancelled', 'cancelled'])
    })

    it.each([
        ['excludes it', 'RRULE:FREQ=WEEKLY', 'EXDATE:20260911T090000'],
        ['ends before it', 'RRULE:FREQ=WEEKLY;UNTIL=20260910T000000Z']
    ])('drops a changed occurrence when a later version of the series %s', (_, ...lines) => {
        const change = (sequence: number) =>
            moved('RECURRENCE-ID:20260911T090000', `SEQUENCE:${sequence}`)
        const later = timed(...lines, 'SEQUENCE:2')
        const ids = (sequence: number) => read([change(sequence), later]).events.map(({ id }) => id)
        expect(ids(1)).toEqual(['a'])
        expect(ids(2)).toEqual(['a@2026-09-11T08:00:00.000Z', 'a'])
    })

    it('keeps an older change to an occurrence the series still has', () => {
        const { events } = read([
            timed('RRULE:FREQ=WEEKLY', 'SEQUENCE:5'),
            moved('RECURRENCE-ID:20260911T090000', 'SEQUENCE:1')
        ])
        expect(events).toHaveLength(2)
    })

    it('reports a change to all following occurrences', () => {
        const { events, skipped } = read([
            series,
            moved('RECURRENCE-ID;RANGE=THISANDFUTURE:20260911T090000')
        ])
        expect(events).toHaveLength(1)
        expect(skipped).toMatchObject([{ reason: 'unsupported', detail: 'RANGE=THISANDFUTURE' }])
    })
})

describe('versions of one event', () => {
    const version = (title: string, ...lines: string[]) => [
        'UID:a',
        `SUMMARY:${title}`,
        'DTSTART:20260904T090000',
        'DTEND:20260904T100000',
        ...lines
    ]

    it.each([
        [['SEQUENCE:2'], ['SEQUENCE:1'], 'first'],
        [['SEQUENCE:1'], ['SEQUENCE:10'], 'second'],
        [['DTSTAMP:20260902T000000Z'], ['DTSTAMP:20260901T000000Z'], 'first'],
        [[], [], 'second']
    ])('keeps the latest of %j and %j', (first, second, kept) => {
        const { events, skipped } = read([version('first', ...first), version('second', ...second)])
        expect(events.map(({ title }) => title)).toEqual([kept])
        expect(skipped).toEqual([])
    })

    it('lists assumptions in the order of the file', () => {
        const open = (uid: string, sequence: number) => [
            `UID:${uid}`,
            'DTSTART:20260904T090000',
            `SEQUENCE:${sequence}`
        ]
        const { adjusted } = read([open('a', 0), open('b', 0), open('a', 1)])
        expect(adjusted.map(({ uid }) => uid)).toEqual(['b', 'a'])
    })

    it('follows a later cancellation', () => {
        const { events } = read([
            version('first', 'SEQUENCE:0'),
            version('second', 'SEQUENCE:1', 'STATUS:CANCELLED')
        ])
        expect(events).toEqual([])
    })
})

describe('broken files', () => {
    const good = ['UID:good', 'SUMMARY:Good', 'DTSTART:20260904T090000', 'DURATION:PT1H']

    it.each([
        ['no start', ['UID:bad', 'SUMMARY:Bad']],
        ['a day that does not exist', ['UID:bad', 'SUMMARY:Bad', 'DTSTART:20260230T090000']],
        ['a start that is no date', ['UID:bad', 'SUMMARY:Bad', 'DTSTART:tomorrow']],
        ['a broken end', ['UID:bad', 'SUMMARY:Bad', 'DTSTART:20260904T090000', 'DTEND:x']],
        ['a broken length', ['UID:bad', 'SUMMARY:Bad', 'DTSTART:20260904T090000', 'DURATION:1h']]
    ])('reports an event with %s and reads the others', (_, bad) => {
        const { events, skipped } = read([good, bad, [...good.slice(1), 'UID:other']])
        expect(events.map(({ id }) => id)).toEqual(['good', 'other'])
        expect(skipped).toMatchObject([{ reason: 'invalid', line: 8, uid: 'bad', title: 'Bad' }])
    })

    it('reports an event that is not closed and reads the next one', () => {
        const text = ['BEGIN:VEVENT', 'UID:open', 'BEGIN:VEVENT', ...good, 'END:VEVENT']
        const { events, skipped } = parseICalendar(text.join('\n'), LONDON)
        expect(events.map(({ id }) => id)).toEqual(['good'])
        expect(skipped).toMatchObject([{ reason: 'invalid', line: 1, uid: 'open' }])
    })

    it('ignores other components, also inside an event', () => {
        const text = [
            'BEGIN:VCALENDAR',
            'BEGIN:VTODO',
            'UID:task',
            'SUMMARY:Task',
            'END:VTODO',
            'BEGIN:VEVENT',
            ...good,
            'BEGIN:VALARM',
            'SUMMARY:Alarm',
            'UID:alarm',
            'END:VALARM',
            'END:VEVENT',
            'END:VCALENDAR'
        ]
        const { events } = parseICalendar(text.join('\n'), LONDON)
        expect(events.map(({ id, title }) => [id, title])).toEqual([['good', 'Good']])
    })

    it('makes an id for an event without one, the same every time', () => {
        const text = file(['SUMMARY:Nameless', 'DTSTART:20260904T090000', 'DURATION:PT1H'])
        const { events, adjusted } = parseICalendar(text, LONDON)
        expect(events[0].id).toBe('20260904T090000-Nameless')
        expect(adjusted).toMatchObject([{ reason: 'id', title: 'Nameless' }])
    })

    it.each(['', 'not a calendar', 'BEGIN:VEVENT', 'END:VEVENT\nEND:VCALENDAR', '\u0000:\u0000'])(
        'does not throw on %j',
        (text) => {
            expect(parseICalendar(text, LONDON).events).toEqual([])
        }
    )

    it('stops at the limit and says so', () => {
        const events = Array.from({ length: 5 }, (_, index) => [`UID:${index}`, ...good.slice(1)])
        expect(read(events, { limit: 3 })).toMatchObject({ truncated: true })
        expect(read(events, { limit: 3 }).events).toHaveLength(3)
        expect(read(events, { limit: 5 }).truncated).toBe(false)
    })
})

describe('map', () => {
    it('receives the text of the event and fills fields of the scheduler', () => {
        const text = [
            'BEGIN:VCALENDAR',
            'X-WR-CALNAME:Work\\, private',
            'BEGIN:VEVENT',
            ...timed(
                'DESCRIPTION:<b>Bold</b>\\nline',
                'LOCATION:Room 1\\, left',
                'URL:https://example.com/?a=1;b=2',
                'CATEGORIES:One,Two',
                'CATEGORIES:Three'
            ),
            'END:VEVENT',
            'END:VCALENDAR'
        ].join('\n')
        const { events } = parseICalendar(text, {
            ...LONDON,
            map: (source) => ({ calendarId: source.categories[0], data: source })
        })
        expect(events[0].calendarId).toBe('One')
        expect(events[0].data).toEqual({
            uid: 'a',
            title: 'A',
            description: '<b>Bold</b>\nline',
            location: 'Room 1, left',
            url: 'https://example.com/?a=1;b=2',
            categories: ['One', 'Two', 'Three'],
            calendar: 'Work, private'
        })
    })
})

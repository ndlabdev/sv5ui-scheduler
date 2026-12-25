import { fromAbsolute, parseDateTime } from '@internationalized/date'
import { describe, expect, it } from 'vitest'
import { DAY_MS } from '../core/time/offsets.js'
import { firstOf, readComponents, type ZoneComponent } from './components.js'
import { matchZone, readDefinition } from './zone-definition.js'
import { isZone, KNOWN_ZONES, zoneFromName } from './zone-names.js'
import { wallMs } from './values.js'
import { writeZone } from './write-zone.js'

function component(lines: string[]): ZoneComponent {
    const text = ['BEGIN:VCALENDAR', ...lines, 'BEGIN:VEVENT', 'END:VEVENT', 'END:VCALENDAR']
    const [zone] = readComponents(text.join('\n'), 1).events[0].calendar.zones.values()
    return zone
}

function definition(lines: string[]) {
    const read = readDefinition(component(lines))
    if (!read) throw new Error('unreadable definition')
    return read
}

const at = (time: string) => wallMs(parseDateTime(time))
const utc = (time: string) => Date.parse(`${time}Z`)
const HOUR = 3600000

describe('zone names', () => {
    it('lists only zones the platform knows', () => {
        expect(KNOWN_ZONES.filter((zone) => !isZone(zone))).toEqual([])
        expect(KNOWN_ZONES.length).toBeGreaterThan(130)
    })

    it.each([
        ['Europe/London', 'Europe/London'],
        ['America/Argentina/Buenos_Aires', 'America/Argentina/Buenos_Aires'],
        ['/example.org/20260101_1/Europe/Berlin', 'Europe/Berlin'],
        ['W. Europe Standard Time', 'Europe/Berlin'],
        ['eastern standard time', 'America/New_York'],
        ['UTC', 'UTC'],
        ['Customized Time Zone', null],
        ['(UTC+01:00) Amsterdam, Berlin', null],
        ['CST', null],
        ['', null]
    ])('reads %j as %j', (name, zone) => {
        expect(zoneFromName(name)).toBe(zone)
    })
})

const ZONES = [
    'Europe/London',
    'Europe/Dublin',
    'America/New_York',
    'America/St_Johns',
    'America/Nuuk',
    'America/Sao_Paulo',
    'Australia/Lord_Howe',
    'Australia/Sydney',
    'Asia/Jerusalem',
    'Asia/Kolkata',
    'Asia/Tokyo',
    'Africa/Casablanca',
    'Europe/Istanbul',
    'Pacific/Apia'
]

describe('writeZone', () => {
    it.each(ZONES)('describes %s as the platform does', (zone) => {
        const from = utc('2005-06-01T00:00:00')
        const to = utc('2027-01-01T00:00:00')
        const { offsetAt } = definition(writeZone(zone, { from, to, repeats: true }))
        const wrong: string[] = []
        for (let instant = from; instant < utc('2039-12-01T00:00:00'); instant += DAY_MS + HOUR) {
            const actual = fromAbsolute(instant, zone)
            const wall = instant + actual.offset
            const isRepeated = fromAbsolute(instant - 2 * HOUR, zone).offset !== actual.offset
            if (!isRepeated && offsetAt(wall) !== actual.offset) wrong.push(actual.toString())
        }
        expect(wrong).toEqual([])
    })

    it('covers what single events need and nothing later', () => {
        const day = utc('2026-07-01T12:00:00')
        const lines = writeZone('Europe/Paris', { from: day, to: day, repeats: false })
        expect(definition(lines).offsetAt(at('2026-07-01T14:00'))).toBe(2 * HOUR)
        expect(lines.filter((line) => line.startsWith('RRULE')).join()).toContain('UNTIL=')
    })

    it('goes on forever for a series', () => {
        const day = utc('2026-07-01T12:00:00')
        const { offsetAt } = definition(
            writeZone('America/New_York', { from: day, to: day, repeats: true })
        )
        expect(offsetAt(at('2090-07-01T12:00'))).toBe(-4 * HOUR)
        expect(offsetAt(at('2090-12-01T12:00'))).toBe(-5 * HOUR)
    })

    it('writes a zone without changes as one observance', () => {
        const day = utc('2026-07-01T12:00:00')
        expect(writeZone('Asia/Kolkata', { from: day, to: day, repeats: true })).toEqual([
            'BEGIN:VTIMEZONE',
            'TZID:Asia/Kolkata',
            'BEGIN:STANDARD',
            'DTSTART:20250101T000000',
            'TZOFFSETFROM:+0530',
            'TZOFFSETTO:+0530',
            'END:STANDARD',
            'END:VTIMEZONE'
        ])
    })
})

describe('readDefinition', () => {
    const observance = (...lines: string[]) => [
        'BEGIN:VTIMEZONE',
        'TZID:custom',
        'BEGIN:STANDARD',
        ...lines,
        'END:STANDARD',
        'END:VTIMEZONE'
    ]
    const offsets = ['TZOFFSETFROM:+0000', 'TZOFFSETTO:+0130']

    it('changes at the written clock time', () => {
        const { offsetAt } = definition(observance('DTSTART:20260301T020000', ...offsets))
        expect(offsetAt(at('2026-03-01T01:59'))).toBe(0)
        expect(offsetAt(at('2026-03-01T02:00'))).toBe(1.5 * HOUR)
    })

    it('changes at midnight when only a day is written', () => {
        const { offsetAt } = definition(observance('DTSTART;VALUE=DATE:20260301', ...offsets))
        expect(offsetAt(at('2026-02-28T23:59'))).toBe(0)
        expect(offsetAt(at('2026-03-01T00:00'))).toBe(1.5 * HOUR)
    })

    it('reads week days written with a list of month days', () => {
        const { offsetAt } = definition([
            'BEGIN:VTIMEZONE',
            'TZID:custom',
            'BEGIN:DAYLIGHT',
            'DTSTART:20200308T020000',
            'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=SU;BYMONTHDAY=8,9,10,11,12,13,14',
            'TZOFFSETFROM:-0500',
            'TZOFFSETTO:-0400',
            'END:DAYLIGHT',
            'BEGIN:STANDARD',
            'DTSTART:20201101T020000',
            'RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU',
            'TZOFFSETFROM:-0400',
            'TZOFFSETTO:-0500',
            'END:STANDARD',
            'END:VTIMEZONE'
        ])
        expect(offsetAt(at('2026-03-08T01:00'))).toBe(-5 * HOUR)
        expect(offsetAt(at('2026-03-08T03:00'))).toBe(-4 * HOUR)
    })

    it.each([
        ['no start', offsets],
        ['no offsets', ['DTSTART:20260301T020000']],
        ['a daily rule', ['DTSTART:20260301T020000', 'RRULE:FREQ=DAILY', ...offsets]],
        ['a count', ['DTSTART:20260301T020000', 'RRULE:FREQ=YEARLY;COUNT=9', ...offsets]],
        ['month 13', ['DTSTART:20260301T020000', 'RRULE:FREQ=YEARLY;BYMONTH=13', ...offsets]]
    ])('gives up on %s', (_, lines) => {
        expect(readDefinition(component(observance(...lines)))).toBeNull()
    })

    it('finds the zone with the same changes, the preferred one first', () => {
        const day = utc('2026-07-01T12:00:00')
        const read = definition(writeZone('Europe/Rome', { from: day, to: day, repeats: true }))
        const wall = at('2026-07-01T12:00')
        expect(matchZone(read, wall, ['Europe/London', 'Europe/Madrid', 'Europe/Berlin'])).toBe(
            'Europe/Madrid'
        )
        expect(matchZone(read, wall, ['Europe/London', 'America/New_York'])).toBeNull()
    })

    it('keeps the name of the zone', () => {
        const zone = component(observance('DTSTART:20260301T020000', ...offsets))
        expect(firstOf(zone.properties, 'TZID')?.value).toBe('custom')
    })
})

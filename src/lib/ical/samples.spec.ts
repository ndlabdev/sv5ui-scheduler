import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { EventStore } from '../core/store/event-store.svelte.js'
import { readEvents } from '../core/store/normalize.js'
import { toZoned } from '../core/time/zone.js'
import { parseICalendar, toICalendar, type ICalendarSource } from './index.js'

const read = (name: string) => readFileSync(`src/tests/fixtures/ical/${name}.ics`, 'utf8')

function sample(name: string, timeZone: string) {
    const result = parseICalendar(read(name), { timeZone, map: (source) => ({ data: source }) })
    const store = new EventStore<ICalendarSource>([], () => ({ weekStartsOn: 1, timeZone }))
    for (const event of readEvents(result.events, timeZone).events) {
        store.apply({ type: 'upsert', event })
    }
    const starts = (title: string, from: string, to: string) =>
        store
            .query({ start: toZoned(from, timeZone), end: toZoned(to, timeZone) })
            .filter((event) => event.title === title)
            .map(({ start }) => start.toString().slice(5, 16))
    return { ...result, starts }
}

describe('a file of a desktop mail client', () => {
    const { events, skipped, adjusted, starts } = sample('desktop-mail', 'Europe/Berlin')

    it('is read completely', () => {
        expect([skipped, adjusted]).toEqual([[], []])
        expect(events.map(({ title }) => title)).toEqual([
            'Weekly review',
            'Weekly review (moved)',
            'Offsite',
            'Call with head office'
        ])
        expect(events[0].start.timeZone).toBe('Europe/Berlin')
        expect(events[0].data).toMatchObject({
            description: 'Agenda:\n1. Budget\n2. Hiring, travel\n',
            location: 'Room 4; second floor',
            calendar: 'Calendar'
        })
    })

    it('shows the series without its exceptions and across the change of the clocks', () => {
        expect(starts('Weekly review', '2026-09-01', '2026-12-31')).toEqual([
            '09-04T09:00',
            '10-02T09:00',
            '10-09T09:00',
            '10-16T09:00',
            '10-23T09:00',
            '10-30T09:00',
            '11-06T09:00',
            '11-13T09:00',
            '11-20T09:00'
        ])
        expect(starts('Weekly review (moved)', '2026-09-01', '2026-12-31')).toEqual(['09-17T14:00'])
    })

    it('reads midnight to midnight as whole days', () => {
        const offsite = events[2]
        expect(offsite.allDay).toBe(true)
        expect(offsite.end.toString()).toContain('2026-09-07T00:00')
    })

    it('finds the zone of a name that says nothing', () => {
        expect(events[3].start.timeZone).toBe('America/New_York')
        expect(starts('Call with head office', '2026-10-01', '2026-12-31')).toEqual([
            '10-02T16:00',
            '11-06T16:00',
            '12-04T16:00'
        ])
    })
})

describe('a file of a web calendar', () => {
    const { events, skipped, adjusted, starts } = sample('web-calendar', 'America/New_York')

    it('is read without the cancelled event', () => {
        expect(events.map(({ id }) => id)).toEqual([
            '7kukuqrfedlm2f9t0vnq@example.com',
            'holiday@example.com',
            'dentist@example.com'
        ])
        expect(skipped).toMatchObject([{ reason: 'cancelled', title: 'Dropped' }])
        expect(adjusted).toEqual([])
        expect(events[1].title).toBe(
            'Thanksgiving dinner with grandparents, aunts and uncles at the old house by the lake'
        )
    })

    it('shows every second week until the last day', () => {
        expect(starts('Swimming', '2026-09-01', '2026-10-05')).toEqual([
            '09-01T18:00',
            '09-03T18:00',
            '09-17T18:00',
            '10-01T18:00'
        ])
        expect(starts('Swimming', '2026-11-20', '2026-12-31')).toEqual([
            '11-24T18:00',
            '11-26T18:00'
        ])
    })

    it('shows a time in UTC on the clock of the viewer', () => {
        expect(starts('Dentist', '2026-09-01', '2026-10-01')).toEqual(['09-04T12:00'])
    })

    it('shows a yearly day', () => {
        expect(events[1].allDay).toBe(true)
        const title = events[1].title
        expect(starts(title, '2027-01-01', '2028-12-31')).toEqual(['11-25T00:00', '11-23T00:00'])
    })
})

describe('a file of a phone calendar', () => {
    const { events, skipped, adjusted, starts } = sample('phone-calendar', 'Europe/Paris')

    it('is read completely', () => {
        expect([skipped, adjusted]).toEqual([[], []])
        expect(events[0].data).toMatchObject({
            title: 'Dîner 🍲',
            url: 'https://example.com/menu?a=1;b=2',
            categories: ['Famille', 'Amis, voisins'],
            calendar: 'Privé'
        })
        expect(events[2].end.toString()).toContain('2026-09-13T00:00')
    })

    it('shows the first Friday of the month and the one that moved', () => {
        expect(starts('Dîner 🍲', '2026-09-01', '2026-12-31')).toEqual([
            '09-04T19:00',
            '10-03T20:00',
            '11-06T19:00',
            '12-04T19:00'
        ])
    })
})

describe('every sample', () => {
    it.each([
        ['desktop-mail', 'Europe/Berlin'],
        ['web-calendar', 'America/New_York'],
        ['phone-calendar', 'Europe/Paris']
    ])('%s survives being written and read again', (name, timeZone) => {
        const { events } = parseICalendar(read(name), { timeZone })
        const file = toICalendar(events, { timeZone, stamp: '2026-01-01' })
        const back = parseICalendar(file, { timeZone })
        expect(back.events).toEqual(events)
    })
})

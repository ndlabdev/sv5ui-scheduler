import { parseZonedDateTime } from '@internationalized/date'
import { describe, expect, it, vi } from 'vitest'
import type { SchedulerEvent } from '../../types/event.types.js'
import type { BusinessHours } from '../../types/range.types.js'
import { EventStore } from './event-store.svelte.js'
import { checkPlacement, type PlacementContext, type PlacementRules } from './placement.js'

const ZONE = 'UTC'
const OPEN: BusinessHours = { start: '09:00', end: '17:00', days: [1, 2, 3, 4, 5] }
const at = (iso: string, zone = ZONE) => parseZonedDateTime(`${iso}[${zone}]`)

const event = (
    id: string,
    start: string,
    end: string,
    extra: Partial<SchedulerEvent> = {}
): SchedulerEvent => ({ id, title: id, start: at(start), end: at(end), ...extra })

const allDay = (id: string, start: string, end: string, extra: Partial<SchedulerEvent> = {}) =>
    event(id, `${start}T00:00`, `${end}T00:00`, { allDay: true, ...extra })

function setup(
    rules: Partial<PlacementRules>,
    events: SchedulerEvent[] = [],
    extra: Partial<PlacementContext> = {}
) {
    const store = new EventStore<unknown>([], () => ({ weekStartsOn: 1, timeZone: ZONE }))
    store.apply({ type: 'reset', events })
    const context: PlacementContext = {
        rules: { allowOverlap: true, withinBusinessHours: false, ...rules },
        timeZone: ZONE,
        weekStartsOn: 1,
        businessHours: OPEN,
        holidays: [],
        range: { start: at('2026-09-07T00:00'), end: at('2026-09-14T00:00') },
        query: (range) => store.query(range),
        ...extra
    }
    return {
        create: (after: SchedulerEvent) =>
            checkPlacement({ kind: 'create', eventId: after.id, before: null, after }, context),
        change: (before: SchedulerEvent, changes: Partial<SchedulerEvent>) =>
            checkPlacement(
                { kind: 'update', eventId: before.id, before, after: { ...before, ...changes } },
                context
            ),
        remove: (before: SchedulerEvent) =>
            checkPlacement({ kind: 'delete', eventId: before.id, before, after: null }, context)
    }
}

const nine = event('nine', '2026-09-09T09:00', '2026-09-09T10:00')

describe('allowOverlap={false}', () => {
    const { create, change, remove } = setup({ allowOverlap: false }, [nine])

    it('refuses an event that shares time with another', () => {
        expect(create(event('a', '2026-09-09T09:30', '2026-09-09T10:30'))).toBe('overlap')
        expect(create(event('a', '2026-09-09T08:00', '2026-09-09T12:00'))).toBe('overlap')
    })

    it('accepts events that only touch', () => {
        expect(create(event('a', '2026-09-09T08:00', '2026-09-09T09:00'))).toBeNull()
        expect(create(event('a', '2026-09-09T10:00', '2026-09-09T11:00'))).toBeNull()
    })

    it('never counts the event itself', () => {
        expect(change(nine, { end: at('2026-09-09T11:00') })).toBeNull()
    })

    it('never refuses a removal', () => {
        expect(remove(nine)).toBeNull()
    })

    it('ignores background events on either side', () => {
        const lunch = event('lunch', '2026-09-10T12:00', '2026-09-10T13:00', { background: true })
        const rules = setup({ allowOverlap: false }, [nine, lunch])
        expect(rules.create(event('a', '2026-09-10T12:00', '2026-09-10T13:00'))).toBeNull()
        expect(rules.create({ ...nine, id: 'b', background: true })).toBeNull()
    })

    it('compares all-day events with all-day events only', () => {
        const trip = allDay('trip', '2026-09-09', '2026-09-11')
        const rules = setup({ allowOverlap: false }, [nine, trip])
        expect(rules.create(allDay('a', '2026-09-10', '2026-09-11'))).toBe('overlap')
        expect(rules.create(allDay('a', '2026-09-11', '2026-09-12'))).toBeNull()
        expect(rules.create(event('a', '2026-09-10T09:00', '2026-09-10T10:00'))).toBeNull()
        const alone = setup({ allowOverlap: false }, [nine])
        expect(alone.create(allDay('a', '2026-09-09', '2026-09-10'))).toBeNull()
    })

    it('keeps resources apart', () => {
        const booked = { ...nine, resourceId: 'room-1' }
        const rules = setup({ allowOverlap: false }, [booked])
        expect(rules.create({ ...nine, id: 'a', resourceId: 'room-1' })).toBe('overlap')
        expect(rules.create({ ...nine, id: 'a', resourceId: 'room-2' })).toBeNull()
        expect(rules.create({ ...nine, id: 'a' })).toBeNull()
    })

    it('checks occurrences of a stored series', () => {
        const daily = event('daily', '2026-09-01T09:00', '2026-09-01T10:00', {
            recurrence: { freq: 'daily' }
        })
        const rules = setup({ allowOverlap: false }, [daily])
        expect(rules.create(event('a', '2026-09-11T09:30', '2026-09-11T10:00'))).toBe('overlap')
        expect(rules.create(event('a', '2026-09-11T10:00', '2026-09-11T11:00'))).toBeNull()
        expect(rules.change(daily, { end: at('2026-09-01T11:00') })).toBeNull()
    })

    it('checks a new series in the visible range only', () => {
        const friday = event('friday', '2026-09-11T09:00', '2026-09-11T10:00')
        const later = event('later', '2026-09-16T14:00', '2026-09-16T15:00')
        const rules = setup({ allowOverlap: false }, [friday, later])
        const recurrence = { freq: 'daily' as const }
        const series = (hour: string, end: string) =>
            event('a', `2026-09-07T${hour}`, `2026-09-07T${end}`, { recurrence })
        expect(rules.create(series('09:00', '10:00'))).toBe('overlap')
        expect(rules.create(series('14:00', '15:00'))).toBeNull()
    })
})

describe('an event already in a refused place', () => {
    const clash = event('clash', '2026-09-09T09:30', '2026-09-09T10:30')
    const { change } = setup({ allowOverlap: false }, [nine, clash])

    it('may change anything but its place', () => {
        expect(change(clash, { title: 'Renamed', data: { room: 2 } })).toBeNull()
        expect(change(clash, { calendarId: 'work' })).toBeNull()
        expect(change(clash, { allDay: false })).toBeNull()
    })

    it('may leave, but not move to another refused place', () => {
        const to = (start: string, end: string) => ({ start: at(start), end: at(end) })
        expect(change(clash, to('2026-09-09T10:00', '2026-09-09T11:00'))).toBeNull()
        expect(change(clash, to('2026-09-09T09:00', '2026-09-09T10:00'))).toBe('overlap')
    })
})

describe('withinBusinessHours', () => {
    const { create } = setup({ withinBusinessHours: true })

    it.each([
        ['from opening to closing', '2026-09-09T09:00', '2026-09-09T17:00', null],
        ['before opening', '2026-09-09T08:30', '2026-09-09T09:30', 'closed'],
        ['past closing', '2026-09-09T16:30', '2026-09-09T17:30', 'closed'],
        ['on a day off', '2026-09-12T10:00', '2026-09-12T11:00', 'closed'],
        ['over two business days', '2026-09-09T16:00', '2026-09-10T10:00', 'closed']
    ])('%s', (_, start, end, expected) => {
        expect(create(event('a', start, end))).toBe(expected)
    })

    it('closes on holidays', () => {
        const holidays = [{ date: '2026-09-09' }]
        expect(setup({ withinBusinessHours: true }, [], { holidays }).create(nine)).toBe('closed')
    })

    it('leaves all-day and background events alone', () => {
        expect(create(allDay('a', '2026-09-12', '2026-09-13'))).toBeNull()
        const night = event('a', '2026-09-09T01:00', '2026-09-09T02:00', { background: true })
        expect(create(night)).toBeNull()
    })

    it('restricts nothing without business hours', () => {
        const rules = setup({ withinBusinessHours: true }, [], { businessHours: undefined })
        expect(rules.create(event('a', '2026-09-12T01:00', '2026-09-12T02:00'))).toBeNull()
    })

    it('accepts an event over midnight when the days are open around the clock', () => {
        const businessHours = { start: '00:00', end: '24:00', days: OPEN.days }
        const rules = setup({ withinBusinessHours: true }, [], { businessHours })
        expect(rules.create(event('a', '2026-09-09T23:00', '2026-09-10T01:00'))).toBeNull()
        expect(rules.create(event('a', '2026-09-11T23:00', '2026-09-12T01:00'))).toBe('closed')
    })

    it.each([
        ['America/New_York', '2026-03-08'],
        ['America/New_York', '2026-11-01'],
        ['Europe/London', '2026-03-29'],
        ['Europe/London', '2026-10-25'],
        ['Australia/Sydney', '2026-10-04'],
        ['Australia/Sydney', '2026-04-05']
    ])('reads the clock in %s on %s, when it changes', (zone, day) => {
        const businessHours: BusinessHours = { start: '09:00', end: '17:00', days: [0] }
        const rules = setup({ withinBusinessHours: true }, [], { businessHours, timeZone: zone })
        const place = (start: string, end: string) =>
            rules.create({
                id: 'a',
                title: 'a',
                start: at(`${day}T${start}`, zone),
                end: at(`${day}T${end}`, zone)
            })
        expect(place('09:00', '17:00')).toBeNull()
        expect(place('08:30', '17:00')).toBe('closed')
        expect(place('09:00', '17:30')).toBe('closed')
    })

    it('reads an event of another zone on the clock of the calendar', () => {
        const inHanoi = {
            ...nine,
            start: at('2026-09-09T16:00', 'Asia/Ho_Chi_Minh'),
            end: at('2026-09-09T17:00', 'Asia/Ho_Chi_Minh')
        }
        expect(create(inHanoi)).toBeNull()
        const early = { ...inHanoi, start: at('2026-09-09T10:00', 'Asia/Ho_Chi_Minh') }
        expect(create(early)).toBe('closed')
    })
})

describe('canPlace', () => {
    it('receives the placement and what it overlaps, and may refuse it', () => {
        const canPlace = vi.fn(() => false)
        const { change } = setup({ canPlace }, [
            nine,
            event('ten', '2026-09-09T10:00', '2026-09-09T11:00')
        ])
        const before = event('a', '2026-09-08T09:00', '2026-09-08T10:00')
        const start = at('2026-09-09T09:30')
        const end = at('2026-09-09T10:30')
        expect(change(before, { start, end })).toBe('rule')
        expect(canPlace).toHaveBeenCalledExactlyOnceWith({
            kind: 'update',
            event: { ...before, start, end },
            before,
            start,
            end,
            allDay: false,
            overlapping: [
                expect.objectContaining({ id: 'nine' }),
                expect.objectContaining({ id: 'ten' })
            ]
        })
    })

    it('is not asked once a rule before it refused', () => {
        const canPlace = vi.fn(() => true)
        const { create } = setup({ allowOverlap: false, canPlace }, [nine])
        expect(create({ ...nine, id: 'a' })).toBe('overlap')
        expect(canPlace).not.toHaveBeenCalled()
    })

    it('is asked when the calendar changes, but not for a new title', () => {
        const canPlace = vi.fn(() => false)
        const { change } = setup({ canPlace }, [nine])
        expect(change(nine, { title: 'Renamed' })).toBeNull()
        expect(canPlace).not.toHaveBeenCalled()
        expect(change(nine, { calendarId: 'visits' })).toBe('rule')
    })
})

it('does not read the store without rules', () => {
    const query = vi.fn(() => [])
    expect(setup({}, [], { query }).create(nine)).toBeNull()
    expect(query).not.toHaveBeenCalled()
})

describe('a series and the events that replace its occurrences', () => {
    const series = event('s', '2026-09-07T09:00', '2026-09-07T10:00', {
        recurrence: { freq: 'daily', count: 5 }
    })
    const replacement = event('r', '2026-09-09T14:00', '2026-09-09T15:00', {
        seriesId: 's',
        originalStart: at('2026-09-09T09:00')
    })
    const busy = event('busy', '2026-09-09T11:00', '2026-09-09T12:00')

    const check = (related: SchedulerEvent[], events: SchedulerEvent[]) => {
        const store = new EventStore<unknown>([], () => ({ weekStartsOn: 1, timeZone: ZONE }))
        store.apply({ type: 'reset', events })
        const after = { ...series, start: at('2026-09-07T11:00'), end: at('2026-09-07T12:00') }
        return checkPlacement(
            {
                kind: 'move',
                eventId: 's',
                before: series,
                after,
                related: related.map((item) => ({
                    kind: 'update',
                    eventId: item.id,
                    before: replacement,
                    after: item
                }))
            },
            {
                rules: { allowOverlap: false, withinBusinessHours: false },
                timeZone: ZONE,
                weekStartsOn: 1,
                businessHours: OPEN,
                holidays: [],
                range: { start: at('2026-09-07T00:00'), end: at('2026-09-14T00:00') },
                query: (range) => store.query(range),
                replacements: (seriesId) => store.replacements(seriesId)
            }
        )
    }

    it('does not count the date a replacement left', () => {
        const moved = { ...replacement, originalStart: at('2026-09-09T11:00') }
        expect(check([], [series, busy])).toBe('overlap')
        expect(check([moved], [series, replacement, busy])).toBeNull()
    })

    it('does not count its own replacements as being in the way', () => {
        const atEleven = { ...replacement, start: busy.start, end: busy.end }
        const moved = { ...atEleven, originalStart: at('2026-09-09T11:00') }
        expect(check([moved], [series, atEleven])).toBeNull()
    })
})

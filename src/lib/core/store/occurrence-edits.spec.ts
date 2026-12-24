import { parseZonedDateTime, type ZonedDateTime } from '@internationalized/date'
import { describe, expect, it } from 'vitest'
import type { SchedulerEvent } from '../../types/event.types.js'
import type { OccurrenceScope } from '../../types/occurrence.types.js'
import type { RecurrenceRule } from '../../types/recurrence.types.js'
import { applyPatch } from './patch.js'
import { isReplacement } from './normalize.js'
import type { ChangeRequest } from './mutations.svelte.js'
import { planOccurrenceEdit, scopesFor, type OccurrenceEditInput } from './occurrence-edits.js'
import { indexFrom, queryIndex, type EventIndex } from './sorted-index.js'

const at = (iso: string, zone = 'UTC') => parseZonedDateTime(`${iso}[${zone}]`)
const options = { weekStartsOn: 1, editable: true } as const

function seriesOf(rule: RecurrenceRule, start = '2026-09-07T09:00', zone = 'UTC'): SchedulerEvent {
    const from = at(start, zone)
    return { id: 's', title: 'Standup', start: from, end: from.add({ hours: 1 }), recurrence: rule }
}

function replacement(id: string, originalStart: string, start: string): SchedulerEvent {
    const from = at(start)
    return {
        id,
        title: id,
        start: from,
        end: from.add({ hours: 1 }),
        seriesId: 's',
        originalStart: at(originalStart)
    }
}

const allOf = (index: EventIndex, zone = 'UTC') =>
    queryIndex(
        index,
        { start: at('2026-01-01T00:00', zone), end: at('2027-01-01T00:00', zone) },
        options
    )

const shown = (index: EventIndex, zone = 'UTC') =>
    allOf(index, zone).map(({ start }) => start.toString().slice(5, 16))

interface Edit {
    readonly on: string
    readonly to?: Partial<SchedulerEvent> | null
}

function setup(events: SchedulerEvent[], { on, to }: Edit, zone = 'UTC') {
    const index = indexFrom(events)
    const occurrence = allOf(index, zone).find((event) => event.start.compare(at(on, zone)) === 0)
    if (!occurrence) throw new Error(`nothing at ${on}`)
    const input: OccurrenceEditInput = {
        kind: to === null ? 'delete' : 'move',
        series: events[0],
        occurrence,
        after: to === null ? null : { ...occurrence, ...to },
        replacements: events.filter(isReplacement),
        newSeriesId: 'n',
        weekStartsOn: 1
    }
    const save = (scope: OccurrenceScope) => {
        const request = planOccurrenceEdit(scope, input)
        if (!request) throw new Error(`${scope} is not possible`)
        const changes: ChangeRequest[] = [request, ...(request.related ?? [])]
        const next = changes.reduce(
            (current, { eventId, after }) =>
                applyPatch(
                    current,
                    after ? { type: 'upsert', event: after } : { type: 'remove', eventId }
                ),
            index
        )
        return { request, index: next, starts: shown(next, zone) }
    }
    return { input, scopes: scopesFor(input), save }
}

const moved = (start: string, minutes = 60, zone = 'UTC') => ({
    start: at(start, zone),
    end: at(start, zone).add({ minutes })
})

const daily = seriesOf({ freq: 'daily', count: 5 })

describe('one occurrence', () => {
    it('is replaced by a single event that points at the start it had', () => {
        const { save } = setup([daily], { on: '2026-09-09T09:00', to: moved('2026-09-20T14:00') })
        const { request, starts } = save('occurrence')
        expect(request).toMatchObject({ kind: 'create', before: null })
        expect(request.related).toBeUndefined()
        expect(request.after).toMatchObject({ id: 's@2026-09-09T09:00:00.000Z', seriesId: 's' })
        expect(request.after?.originalStart?.compare(at('2026-09-09T09:00'))).toBe(0)
        expect(starts).toEqual([
            '09-07T09:00',
            '09-08T09:00',
            '09-10T09:00',
            '09-11T09:00',
            '09-20T14:00'
        ])
    })

    it('is deleted by excluding its date', () => {
        const { save } = setup([daily], { on: '2026-09-09T09:00', to: null })
        const { request, starts } = save('occurrence')
        expect(request).toMatchObject({ kind: 'update', eventId: 's' })
        expect(starts).toEqual(['09-07T09:00', '09-08T09:00', '09-10T09:00', '09-11T09:00'])
    })

    it('cannot get a rule of its own', () => {
        const { scopes } = setup([daily], {
            on: '2026-09-09T09:00',
            to: { recurrence: { freq: 'weekly' } }
        })
        expect(scopes).toEqual(['following', 'series'])
    })
})

describe('this and following', () => {
    const extras = { exDates: [at('2026-09-08T09:00'), at('2026-09-10T09:00')] }

    it('splits a count without changing the total', () => {
        const { save } = setup([seriesOf({ freq: 'daily', count: 5, ...extras })], {
            on: '2026-09-09T09:00',
            to: moved('2026-09-09T10:30')
        })
        const { request, starts } = save('following')
        expect(request).toMatchObject({ kind: 'create', eventId: 'n' })
        expect(request.after?.recurrence?.count).toBe(3)
        expect(request.related).toHaveLength(1)
        expect(request.related?.[0].after?.recurrence?.count).toBe(2)
        expect(starts).toEqual(['09-07T09:00', '09-09T10:30', '09-11T10:30'])
    })

    it('ends a rule without a count just before the split and keeps its until', () => {
        const until = at('2026-09-12T23:00')
        const { save } = setup([seriesOf({ freq: 'daily', until })], {
            on: '2026-09-10T09:00',
            to: { title: 'Later' }
        })
        const { index, request } = save('following')
        expect(request.after?.recurrence?.until?.compare(until)).toBe(0)
        expect(allOf(index).map(({ title }) => title)).toEqual([
            'Standup',
            'Standup',
            'Standup',
            'Later',
            'Later',
            'Later'
        ])
    })

    it('keeps the rhythm of an interval over several week days', () => {
        const rule: RecurrenceRule = { freq: 'weekly', interval: 2, byDay: [1, 4], count: 6 }
        const before = shown(indexFrom([seriesOf(rule)]))
        const { save } = setup([seriesOf(rule)], { on: '2026-09-10T09:00', to: { title: 'x' } })
        expect(save('following').starts).toEqual(before)
    })

    it('takes extra dates and later replacements along', () => {
        const events = [
            seriesOf({ freq: 'daily', count: 5, rDates: [at('2026-09-20T15:00')] }),
            replacement('early', '2026-09-08T09:00', '2026-09-08T20:00'),
            replacement('late', '2026-09-10T09:00', '2026-09-10T20:00')
        ]
        const { save } = setup(events, { on: '2026-09-09T09:00', to: moved('2026-09-09T10:00') })
        const { index, starts } = save('following')
        expect(starts).toEqual([
            '09-07T09:00',
            '09-08T20:00',
            '09-09T10:00',
            '09-10T20:00',
            '09-11T10:00',
            '09-20T16:00'
        ])
        expect(index.byId.get('early')?.seriesId).toBe('s')
        expect(index.byId.get('late')?.seriesId).toBe('n')
        expect(index.byId.get('late')?.originalStart?.compare(at('2026-09-10T10:00'))).toBe(0)
    })

    it('deletes the rest together with its replacements', () => {
        const events = [daily, replacement('late', '2026-09-10T09:00', '2026-09-30T20:00')]
        const { save } = setup(events, { on: '2026-09-09T09:00', to: null })
        const { request, starts } = save('following')
        expect(request).toMatchObject({ kind: 'update', eventId: 's' })
        expect(request.related).toMatchObject([{ kind: 'delete', eventId: 'late' }])
        expect(starts).toEqual(['09-07T09:00', '09-08T09:00'])
    })

    it('is not offered on the first occurrence', () => {
        const edit = { on: '2026-09-07T09:00', to: moved('2026-09-07T10:00') }
        expect(setup([daily], edit).scopes).toEqual(['occurrence', 'series'])
        expect(setup([daily], { ...edit, to: null }).scopes).toEqual(['occurrence', 'series'])
    })

    it('is only offered for deleting on an extra date', () => {
        const events = [seriesOf({ freq: 'daily', count: 3, rDates: [at('2026-09-20T15:00')] })]
        const edit = { on: '2026-09-20T15:00', to: moved('2026-09-20T16:00') }
        expect(setup(events, edit).scopes).toEqual(['occurrence'])
        expect(setup(events, { ...edit, to: null }).scopes).toEqual([
            'occurrence',
            'following',
            'series'
        ])
    })
})

describe('the whole series', () => {
    it('moves in clock time with everything attached to it', () => {
        const events = [
            seriesOf({
                freq: 'daily',
                until: at('2026-09-11T09:00'),
                exDates: [at('2026-09-08T09:00')],
                rDates: [at('2026-09-20T15:00')]
            }),
            replacement('r', '2026-09-10T09:00', '2026-09-10T20:00')
        ]
        const { save } = setup(events, {
            on: '2026-09-09T09:00',
            to: moved('2026-09-09T08:30', 90)
        })
        const { request, index, starts } = save('series')
        expect(request).toMatchObject({ kind: 'move', eventId: 's' })
        expect(request.related).toMatchObject([{ kind: 'update', eventId: 'r' }])
        expect(starts).toEqual([
            '09-07T08:30',
            '09-09T08:30',
            '09-10T20:00',
            '09-11T08:30',
            '09-20T14:30'
        ])
        expect(index.byId.get('s')?.end.compare(at('2026-09-07T10:00'))).toBe(0)
    })

    it('changes only the fields that were changed', () => {
        const { save } = setup([daily], {
            on: '2026-09-09T09:00',
            to: { title: 'Sync', color: 'info' }
        })
        const { request } = save('series')
        expect(request.after).toEqual({ ...daily, title: 'Sync', color: 'info' })
        expect(request.related).toEqual([])
    })

    it('is deleted with its replacements', () => {
        const events = [daily, replacement('r', '2026-09-10T09:00', '2026-09-10T20:00')]
        const { save } = setup(events, { on: '2026-09-09T09:00', to: null })
        expect(save('series').starts).toEqual([])
    })

    it.each<[string, RecurrenceRule, string, string, string[]]>([
        [
            'a weekly rule without days',
            { freq: 'weekly', count: 3 },
            '2026-09-14T09:00',
            '2026-09-16T09:00',
            ['09-09T09:00', '09-16T09:00', '09-23T09:00']
        ],
        [
            'a weekly rule on one day',
            { freq: 'weekly', byDay: [1], count: 3 },
            '2026-09-14T09:00',
            '2026-09-13T09:00',
            ['09-06T09:00', '09-13T09:00', '09-20T09:00']
        ],
        [
            'one of several week days',
            { freq: 'weekly', byDay: [1, 3], count: 4 },
            '2026-09-16T09:00',
            '2026-09-18T10:00',
            ['09-07T10:00', '09-11T10:00', '09-14T10:00', '09-18T10:00']
        ],
        [
            'a daily rule',
            { freq: 'daily', interval: 3, count: 3 },
            '2026-09-10T09:00',
            '2026-09-11T09:00',
            ['09-08T09:00', '09-11T09:00', '09-14T09:00']
        ],
        [
            'a monthly rule on the day of its start',
            { freq: 'monthly', count: 3 },
            '2026-10-07T09:00',
            '2026-10-08T09:00',
            ['09-08T09:00', '10-08T09:00', '11-08T09:00']
        ]
    ])('follows to another day: %s', (_, ...[rule, on, to, expected]) => {
        expect(setup([seriesOf(rule)], { on, to: moved(to) }).save('series').starts).toEqual(
            expected
        )
    })

    it.each<[string, RecurrenceRule, string, string]>([
        ['a day of the month', { freq: 'monthly', byMonthDay: [7] }, '2026-10-07', '2026-10-08'],
        [
            'an ordinal',
            { freq: 'monthly', byDay: [{ day: 1, ordinal: 1 }] },
            '2026-10-05',
            '2026-10-06'
        ],
        [
            'a position',
            { freq: 'monthly', byDay: [1, 2, 3, 4, 5], bySetPos: [5] },
            '2026-10-07',
            '2026-10-08'
        ],
        [
            'a day already in the rule',
            { freq: 'weekly', byDay: [1, 3] },
            '2026-09-14',
            '2026-09-16'
        ],
        ['another week', { freq: 'weekly', byDay: [1, 3] }, '2026-09-14', '2026-09-22']
    ])('stays where %s names it, but follows the clock', (_, rule, on, to) => {
        const events = [seriesOf(rule)]
        const otherDay = { on: `${on}T09:00`, to: moved(`${to}T09:00`) }
        const sameDay = { on: `${on}T09:00`, to: moved(`${on}T11:00`) }
        expect(setup(events, otherDay).scopes).toEqual(['occurrence'])
        expect(setup(events, sameDay).scopes).toEqual(['occurrence', 'following', 'series'])
    })

    it('is not offered when the moved rule would miss the chosen date', () => {
        const edit = { on: '2026-10-07T09:00', to: moved('2026-11-07T09:00') }
        expect(setup([seriesOf({ freq: 'monthly' })], edit).scopes).toEqual([
            'occurrence',
            'following'
        ])
    })
})

describe('clock changes', () => {
    it.each<[string, string, string]>([
        ['America/New_York', '2026-03-06', '2026-03-09'],
        ['Europe/London', '2026-10-23', '2026-10-26'],
        ['Australia/Sydney', '2026-10-02', '2026-10-05']
    ])('keep the clock time in %s', (zone, first, last) => {
        const until = at(`${last}T09:00`, zone)
        const exDates: ZonedDateTime[] = [until.subtract({ days: 1 })]
        const events = [seriesOf({ freq: 'daily', until, exDates }, `${first}T09:00`, zone)]
        const on = at(`${first}T09:00`, zone).add({ days: 1 })
        const iso = on.toString().slice(0, 16)
        const to = { start: on.add({ hours: 1 }), end: on.add({ hours: 2 }) }
        const { save } = setup(events, { on: iso, to }, zone)
        const clockTimes = (scope: OccurrenceScope) =>
            save(scope).starts.map((start) => start.slice(-5))
        expect(clockTimes('series')).toEqual(['10:00', '10:00', '10:00'])
        expect(clockTimes('following')).toEqual(['09:00', '10:00', '10:00'])
    })
})

describe('a series in another zone than the one it is shown in', () => {
    it('moves by the clock of its own zone', () => {
        const zone = 'America/New_York'
        const series = seriesOf({ freq: 'daily', count: 3 }, '2026-10-31T20:00', zone)
        const [, second] = queryIndex(
            indexFrom([series]),
            { start: at('2026-10-31T00:00'), end: at('2026-11-05T00:00') },
            { ...options, timeZone: 'UTC' }
        )
        expect(second.start.toString().slice(0, 16)).toBe('2026-11-02T01:00')
        const input: OccurrenceEditInput = {
            kind: 'move',
            series,
            occurrence: second,
            after: { ...second, ...moved('2026-11-02T02:00') },
            replacements: [],
            newSeriesId: 'n',
            weekStartsOn: 1
        }
        expect(scopesFor(input)).toEqual(['occurrence', 'following', 'series'])
        const whole = planOccurrenceEdit('series', input)?.after
        expect(whole?.start.toString()).toBe('2026-10-31T21:00:00-04:00[America/New_York]')
        const rest = planOccurrenceEdit('following', input)?.after
        expect(rest?.start.toString()).toBe('2026-11-01T21:00:00-05:00[America/New_York]')
    })
})

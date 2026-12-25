import { parseZonedDateTime } from '@internationalized/date'
import { describe, expect, it } from 'vitest'
import type { SchedulerEvent } from '../../types/event.types.js'
import type { Mutation } from '../../types/mutation.types.js'
import { defaultLabels } from '../i18n/labels.js'
import { vi } from '../../locales/vi.js'
import {
    announceConflict,
    announceMutation,
    announceReverted,
    describeEvent,
    describeTimes
} from './announce.js'

const at = (iso: string) => parseZonedDateTime(`${iso}[UTC]`)
const event: SchedulerEvent = {
    id: 'a',
    title: 'Standup',
    start: at('2026-09-09T09:00'),
    end: at('2026-09-09T09:30')
}
const context = { labels: defaultLabels, locale: 'en-US' }
const mutation = (kind: Mutation['kind'], after: SchedulerEvent | null = event): Mutation => ({
    id: 'm1',
    kind,
    origin: 'user',
    eventId: 'a',
    before: kind === 'create' ? null : event,
    after
})

describe('announceMutation', () => {
    it('names what happened and to which event', () => {
        expect(announceMutation(mutation('create'), context)).toBe('Created Standup')
        expect(announceMutation(mutation('delete', null), context)).toBe('Deleted Standup')
    })

    it('gives the new start when moved and the new end when resized', () => {
        expect(announceMutation(mutation('move'), context)).toBe('Moved Standup to 9:00 AM')
        expect(announceMutation(mutation('resize'), context)).toBe('Standup now ends at 9:30 AM')
    })

    it('adds the date when the day changed', () => {
        const start = event.start.add({ days: 1 })
        const end = event.end.add({ days: 1 })
        expect(announceMutation(mutation('move', { ...event, start, end }), context)).toBe(
            'Moved Standup to Thursday, September 10, 2026, 9:00 AM'
        )
        expect(announceMutation(mutation('resize', { ...event, end }), context)).toBe(
            'Standup now ends at Thursday, September 10, 2026, 9:30 AM'
        )
    })

    it('names the start when only the start was resized', () => {
        const start = at('2026-09-09T08:30')
        expect(announceMutation(mutation('resize', { ...event, start }), context)).toBe(
            'Standup now starts at 8:30 AM'
        )
    })

    it('gives an all-day event dates, up to its last day', () => {
        const trip = {
            ...event,
            allDay: true,
            start: at('2026-09-09T00:00'),
            end: at('2026-09-11T00:00')
        }
        expect(announceMutation(mutation('move', trip), context)).toBe(
            'Moved Standup to Wednesday, September 9, 2026'
        )
        expect(announceMutation(mutation('resize', trip), context)).toBe(
            'Standup now ends at Thursday, September 10, 2026'
        )
    })

    it('follows the locale and the clock setting', () => {
        expect(announceMutation(mutation('move'), { labels: vi, locale: 'vi-VN' })).toBe(
            'Đã chuyển Standup sang 9:00'
        )
        expect(announceMutation(mutation('move'), { ...context, hour12: false })).toBe(
            'Moved Standup to 09:00'
        )
    })

    it('says nothing when the mutation has no event to talk about', () => {
        expect(announceMutation(mutation('create', null), context)).toBeNull()
    })
})

describe('other announcements', () => {
    it('reports a rollback and a conflict', () => {
        expect(announceReverted(event, context)).toContain('Standup')
        expect(announceConflict(event, context)).toContain('Standup')
    })

    it('describes an event with its times', () => {
        expect(describeEvent(event, context)).toBe('Standup, 9:00 AM to 9:30 AM')
    })
})

describe('describeTimes', () => {
    it('gives the date once when the event stays within a day', () => {
        expect(describeTimes(event, { ...context, hour12: false })).toMatch(
            /^Wednesday, September 9, 2026, 09:00.*09:30$/
        )
    })

    it('gives both dates when it does not', () => {
        const night = { start: at('2026-09-09T22:00'), end: at('2026-09-10T00:00') }
        expect(describeTimes(night, context)).toBe(
            'Wednesday, September 9, 2026, 10:00 PM \u2013 Thursday, September 10, 2026, 12:00 AM'
        )
    })

    it('leaves the time out of an all-day event', () => {
        const start = at('2026-09-09T00:00')
        const day = { start, end: at('2026-09-10T00:00'), allDay: true }
        expect(describeTimes(day, context)).toBe('Wednesday, September 9, 2026')
        expect(describeTimes({ ...day, end: at('2026-09-11T00:00') }, context)).toBe(
            'Wednesday, September 9, 2026 \u2013 Thursday, September 10, 2026'
        )
    })
})

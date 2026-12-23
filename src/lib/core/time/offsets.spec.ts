import { fromAbsolute } from '@internationalized/date'
import { describe, expect, it } from 'vitest'
import { DAY_MS, steadyOffset, zonedAt } from './offsets.js'

const HOUR_MS = 3600000
const ZONES = [
    'UTC',
    'America/New_York',
    'Europe/London',
    'Australia/Sydney',
    'Australia/Lord_Howe',
    'Asia/Kathmandu',
    'Africa/Casablanca',
    'Antarctica/Troll',
    'Pacific/Apia',
    'America/St_Johns'
]
const utc = (iso: string) => new Date(`${iso}Z`).getTime()

describe('zonedAt', () => {
    it.each(ZONES)('agrees with the calendar library all year round in %s', (zone) => {
        const step = 5 * HOUR_MS + 780000
        const mismatches: string[] = []
        for (const year of ['2011', '2026']) {
            const start = utc(`${year}-01-01T00:00:00`)
            for (let ms = start; ms < start + 366 * DAY_MS; ms += step) {
                const expected = fromAbsolute(ms, zone).toString()
                if (zonedAt(ms, zone).toString() !== expected) mismatches.push(expected)
            }
        }
        expect(mismatches).toEqual([])
    })

    it('agrees minute by minute around a change of clocks', () => {
        const mismatches: string[] = []
        for (const change of ['2026-03-08T07:00:00', '2026-11-01T06:00:00']) {
            for (let minutes = -180; minutes <= 180; minutes += 1) {
                const ms = utc(change) + minutes * 60000
                const expected = fromAbsolute(ms, 'America/New_York').toString()
                if (zonedAt(ms, 'America/New_York').toString() !== expected)
                    mismatches.push(expected)
            }
        }
        expect(mismatches).toEqual([])
    })
})

describe('steadyOffset', () => {
    it('is the offset of a span without a change of clocks', () => {
        const from = utc('2026-07-01T00:00:00')
        expect(steadyOffset(from, from + 30 * DAY_MS, 'America/New_York')).toBe(-4 * HOUR_MS)
    })

    it('is null for a span that crosses one', () => {
        const from = utc('2026-03-07T12:00:00')
        expect(steadyOffset(from, from + 2 * DAY_MS, 'America/New_York')).toBeNull()
    })
})

import { parseZonedDateTime } from '@internationalized/date'
import { describe, expect, it } from 'vitest'
import { instant, spanResolver } from './spans.js'

const ZONES = [
    'America/New_York',
    'Europe/London',
    'Australia/Sydney',
    'Australia/Lord_Howe',
    'Africa/Casablanca',
    'Pacific/Apia'
]
const SPANS = [
    { from: '00:00', to: '00:30', days: 0, minutes: 30 },
    { from: '02:30', to: '03:15', days: 0, minutes: 45 },
    { from: '23:30', to: '01:00', days: 1, minutes: -1350 },
    { from: '09:00', to: '09:00', days: 3, minutes: 0 }
]

describe('spanResolver', () => {
    it.each(ZONES)('matches adding days and minutes to the zoned start in %s', (zone) => {
        const mismatches: string[] = []
        for (const { from, to, days, minutes } of SPANS) {
            const start = parseZonedDateTime(`2011-01-01T${from}[${zone}]`)
            const end = parseZonedDateTime(`2011-01-0${1 + days}T${to}[${zone}]`)
            const resolve = spanResolver({ start, end })
            for (let after = 0; after < 730; after += 1) {
                const shifted = start.add({ days: after })
                const expected = {
                    startMs: instant(shifted),
                    endMs: instant(shifted.add({ days }).add({ minutes }))
                }
                const actual = resolve(after)
                if (actual.startMs !== expected.startMs || actual.endMs !== expected.endMs)
                    mismatches.push(shifted.toString())
            }
        }
        expect(mismatches).toEqual([])
    })
})

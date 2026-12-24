import { fromAbsolute, ZonedDateTime } from '@internationalized/date'
import type { TimeZoneId } from '../../types/range.types.js'

export const DAY_MS = 86400000

const offsetsByZone = new Map<TimeZoneId, Map<number, number>>()

export function steadyOffset(fromMs: number, toMs: number, timeZone: TimeZoneId): number | null {
    const offsets = offsetsOf(timeZone)
    const last = Math.ceil(toMs / DAY_MS)
    let day = Math.floor(fromMs / DAY_MS)
    const offset = offsetAt(day, timeZone, offsets)
    while (day < last) {
        day += 1
        if (offsetAt(day, timeZone, offsets) !== offset) return null
    }
    return offset
}

export function zonedAt(ms: number, timeZone: TimeZoneId): ZonedDateTime {
    const offset = steadyOffset(ms, ms, timeZone)
    if (offset === null) return fromAbsolute(ms, timeZone)
    const wall = new Date(ms + offset)
    return new ZonedDateTime(
        wall.getUTCFullYear(),
        wall.getUTCMonth() + 1,
        wall.getUTCDate(),
        timeZone,
        offset,
        wall.getUTCHours(),
        wall.getUTCMinutes(),
        wall.getUTCSeconds(),
        wall.getUTCMilliseconds()
    )
}

function offsetsOf(timeZone: TimeZoneId): Map<number, number> {
    const known = offsetsByZone.get(timeZone)
    if (known) return known
    const offsets = new Map<number, number>()
    offsetsByZone.set(timeZone, offsets)
    return offsets
}

function offsetAt(day: number, timeZone: TimeZoneId, offsets: Map<number, number>): number {
    const known = offsets.get(day)
    if (known !== undefined) return known
    const { offset } = fromAbsolute(day * DAY_MS, timeZone)
    offsets.set(day, offset)
    return offset
}

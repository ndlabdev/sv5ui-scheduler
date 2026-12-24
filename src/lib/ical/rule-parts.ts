import type { WeekDay } from '../types/range.types.js'

export interface RuleWeekDay {
    readonly day: WeekDay
    readonly ordinal: number | null
}

const WEEK_DAYS: readonly (readonly [string, WeekDay])[] = [
    ['SU', 0],
    ['MO', 1],
    ['TU', 2],
    ['WE', 3],
    ['TH', 4],
    ['FR', 5],
    ['SA', 6]
]
const WEEK_DAY = /^([+-]?\d{1,2})?([A-Z]{2})$/

const dayByName = new Map(WEEK_DAYS)
const nameByDay = new Map(WEEK_DAYS.map(([name, day]) => [day, name]))

export function readParts(value: string): Map<string, string> {
    const parts = new Map<string, string>()
    for (const part of value.trim().toUpperCase().split(';')) {
        const equals = part.indexOf('=')
        if (equals > 0) parts.set(part.slice(0, equals).trim(), part.slice(equals + 1).trim())
    }
    return parts
}

export function readWeekDay(value: string): RuleWeekDay | null {
    const match = WEEK_DAY.exec(value.trim())
    const day = match && dayByName.get(match[2])
    if (!match || day === null || day === undefined) return null
    const ordinal = match[1] === undefined ? null : Number(match[1])
    return ordinal === 0 ? null : { day, ordinal }
}

export function weekDayName(day: WeekDay): string {
    return nameByDay.get(day) ?? ''
}

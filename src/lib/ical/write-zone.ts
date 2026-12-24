import { CalendarDate, fromAbsolute } from '@internationalized/date'
import type { TimeZoneId, WeekDay } from '../types/range.types.js'
import { DAY_MS } from '../core/time/offsets.js'
import { weekDayOf } from '../core/time/week.js'
import { weekDayName } from './rule-parts.js'
import { dateAt, dayNumber, gregorian, writeDate, writeOffset } from './values.js'

export interface ZoneUse {
    from: number
    to: number
    repeats: boolean
}

interface Transition {
    readonly instant: number
    readonly from: number
    readonly to: number
}

interface Onset extends Transition {
    readonly date: CalendarDate
    readonly clock: string
}

interface Run {
    readonly first: Onset
    last: Onset
    patterns: string[]
}

const STEP = 7 * DAY_MS
const SECOND = 1000
const DAYS_PER_WEEK = 7
const REPEATED_UNTIL = 2040
const LAST_YEAR = 2100

export function writeZone(timeZone: TimeZoneId, { from, to, repeats }: ZoneUse): string[] {
    const firstYear = dateAt(from).year - 1
    const lastYear = Math.max(dateAt(to).year + 1, repeats ? REPEATED_UNTIL : 0)
    const horizon = Math.max(Math.min(lastYear, LAST_YEAR), firstYear + 2)
    const range = { from: yearStart(firstYear), to: yearStart(horizon + 1) }
    const transitions = transitionsOf(timeZone, range.from, range.to)
    const runs = runsOf(transitions.map(onsetOf))
    const [first] = transitions
    const lines = runs.flatMap((run) => writeRun(run, repeats ? horizon : Infinity))
    if (!first || first.instant > from) {
        const offset = offsetOf(timeZone, range.from)
        const start = `${writeDate(new CalendarDate(firstYear, 1, 1))}T000000`
        lines.unshift(...writeObservance({ start, from: offset, to: offset }))
    }
    return ['BEGIN:VTIMEZONE', `TZID:${timeZone}`, ...lines, 'END:VTIMEZONE']
}

function yearStart(year: number): number {
    return dayNumber(new CalendarDate(year, 1, 1)) * DAY_MS
}

function offsetOf(timeZone: TimeZoneId, instant: number): number {
    return fromAbsolute(instant, timeZone).offset
}

function transitionsOf(timeZone: TimeZoneId, from: number, to: number): Transition[] {
    const transitions: Transition[] = []
    let offset = offsetOf(timeZone, from)
    for (let start = from; start < to; start += STEP) {
        const next = offsetOf(timeZone, start + STEP)
        if (next === offset) continue
        const instant = changeBetween(timeZone, start, start + STEP)
        if (instant < to) transitions.push({ instant, from: offset, to: next })
        offset = next
    }
    return transitions
}

function changeBetween(timeZone: TimeZoneId, before: number, after: number): number {
    const offset = offsetOf(timeZone, before)
    let low = before
    let high = after
    while (high - low > SECOND) {
        const middle = low + Math.floor((high - low) / (2 * SECOND)) * SECOND
        if (offsetOf(timeZone, middle) === offset) low = middle
        else high = middle
    }
    return high
}

function onsetOf(transition: Transition): Onset {
    const wall = transition.instant + transition.from
    const seconds = (wall - Math.floor(wall / DAY_MS) * DAY_MS) / SECOND
    const clock = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
        .map((part) => String(part).padStart(2, '0'))
        .join('')
    return { ...transition, date: dateAt(wall), clock }
}

function runsOf(onsets: readonly Onset[]): Run[] {
    const runs: Run[] = []
    const open = new Map<string, Run>()
    for (const onset of onsets) {
        const key = [onset.from, onset.to, onset.date.month, onset.clock].join()
        const patterns = patternsOf(onset.date)
        const run = open.get(key)
        const shared = run?.patterns.filter((pattern) => patterns.includes(pattern)) ?? []
        if (run && shared.length > 0 && onset.date.year === run.last.date.year + 1) {
            run.last = onset
            run.patterns = shared
            continue
        }
        const started: Run = { first: onset, last: onset, patterns }
        runs.push(started)
        open.set(key, started)
    }
    return runs
}

function patternsOf(date: CalendarDate): string[] {
    const name = weekDayName(weekDayOf(date) satisfies WeekDay)
    const nth = `BYDAY=${Math.ceil(date.day / DAYS_PER_WEEK)}${name}`
    const day = `BYMONTHDAY=${date.day}`
    const isLast = date.day + DAYS_PER_WEEK > gregorian.getDaysInMonth(date)
    return isLast ? [`BYDAY=-1${name}`, nth, day] : [nth, day]
}

function writeRun({ first, last, patterns }: Run, horizon: number): string[] {
    const { date, clock, from, to } = first
    const isOpen = last.date.year >= horizon
    const until = isOpen ? '' : `;UNTIL=${writeInstant(last.instant)}`
    const rule = `FREQ=YEARLY;BYMONTH=${date.month};${patterns[0]}${until}`
    return writeObservance({
        start: `${writeDate(date)}T${clock}`,
        from,
        to,
        rule: isOpen || last !== first ? rule : undefined
    })
}

function writeInstant(instant: number): string {
    return `${new Date(instant).toISOString().slice(0, 19).replace(/[-:]/g, '')}Z`
}

interface ObservanceText {
    readonly start: string
    readonly from: number
    readonly to: number
    readonly rule?: string
}

function writeObservance({ start, from, to, rule }: ObservanceText): string[] {
    const kind = to > from ? 'DAYLIGHT' : 'STANDARD'
    return [
        `BEGIN:${kind}`,
        `DTSTART:${start}`,
        ...(rule ? [`RRULE:${rule}`] : []),
        `TZOFFSETFROM:${writeOffset(from)}`,
        `TZOFFSETTO:${writeOffset(to)}`,
        `END:${kind}`
    ]
}

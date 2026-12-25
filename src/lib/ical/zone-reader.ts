import {
    fromAbsolute,
    toZoned,
    type CalendarDateTime,
    type ZonedDateTime
} from '@internationalized/date'
import type { TimeZoneId } from '../types/range.types.js'
import type { CalendarComponent } from './components.js'
import { matchZone, readDefinition, type ZoneDefinition } from './zone-definition.js'
import { isZone, KNOWN_ZONES, zoneFromName } from './zone-names.js'
import { wallMs } from './values.js'

export interface ZoneReading {
    readonly timeZone: TimeZoneId
    readonly repeats: boolean
    readonly exact: boolean
    readonly toZoned: (wall: CalendarDateTime) => ZonedDateTime
}

export class ZoneReader {
    readonly fallback: ZoneReading
    readonly utc = inZone('UTC')
    readonly #candidates: readonly TimeZoneId[]
    readonly #readings = new Map<CalendarComponent, Map<string, ZoneReading>>()

    constructor(timeZone: TimeZoneId) {
        this.fallback = inZone(timeZone)
        this.#candidates = [timeZone, ...KNOWN_ZONES]
    }

    read(
        calendar: CalendarComponent,
        name: string | undefined,
        wall: CalendarDateTime
    ): ZoneReading {
        const id = name?.trim()
        if (!id) return this.#unnamed(calendar, wall)
        const readings = this.#readings.get(calendar) ?? new Map<string, ZoneReading>()
        this.#readings.set(calendar, readings)
        const reading = readings.get(id) ?? this.#resolve(calendar, id, wall)
        readings.set(id, reading)
        return reading
    }

    #unnamed(calendar: CalendarComponent, wall: CalendarDateTime): ZoneReading {
        if (!calendar.timeZone) return this.fallback
        const reading = this.read(calendar, calendar.timeZone, wall)
        return reading.exact ? reading : this.fallback
    }

    #resolve(calendar: CalendarComponent, id: string, wall: CalendarDateTime): ZoneReading {
        const named = zoneFromName(id)
        if (named) return inZone(named)
        const component = calendar.zones.get(id)
        const definition = component ? readDefinition(component) : null
        const matched = definition && matchZone(definition, wallMs(wall), this.#candidates)
        if (matched) return inZone(matched)
        if (definition) return this.#byDefinition(definition)
        return isZone(id) ? inZone(id) : { ...this.fallback, repeats: false, exact: false }
    }

    #byDefinition({ offsetAt }: ZoneDefinition): ZoneReading {
        const { timeZone } = this.fallback
        return {
            timeZone,
            repeats: false,
            exact: true,
            toZoned: (wall) => {
                const local = wallMs(wall)
                return fromAbsolute(local - offsetAt(local), timeZone)
            }
        }
    }
}

function inZone(timeZone: TimeZoneId): ZoneReading {
    return { timeZone, repeats: true, exact: true, toZoned: (wall) => toZoned(wall, timeZone) }
}

import { contentLines, readText, type ContentLine } from './content-lines.js'

export type Properties = Map<string, ContentLine[]>

export interface ZoneComponent {
    readonly properties: Properties
    readonly observances: Properties[]
}

export interface CalendarComponent {
    name: string | undefined
    timeZone: string | undefined
    readonly zones: Map<string, ZoneComponent>
}

export interface EventComponent {
    readonly calendar: CalendarComponent
    readonly properties: Properties
    readonly line: number
    complete: boolean
}

export interface FileComponents {
    readonly events: EventComponent[]
    readonly truncated: boolean
}

const CONTAINERS = ['VCALENDAR', 'VEVENT', 'VTIMEZONE']
const OBSERVANCES = ['STANDARD', 'DAYLIGHT']
const CALENDAR_NAMES = ['X-WR-CALNAME', 'NAME']
const CALENDAR_ZONE = 'X-WR-TIMEZONE'

export function readComponents(text: string, limit: number): FileComponents {
    const reader = new ComponentReader()
    for (const line of contentLines(text)) {
        const component = line.value.trim().toUpperCase()
        if (line.name === 'BEGIN') {
            if (component === 'VEVENT' && reader.events.length >= limit) {
                return { events: reader.events, truncated: true }
            }
            reader.begin(component, line.line)
        } else if (line.name === 'END') reader.end(component)
        else reader.read(line)
    }
    return { events: reader.events, truncated: false }
}

class ComponentReader {
    readonly events: EventComponent[] = []
    #calendar = emptyCalendar()
    #event: EventComponent | null = null
    #zone: ZoneComponent | null = null
    #target: Properties | null = null
    #ignored: string | null = null

    begin(name: string, line: number): void {
        if (CONTAINERS.includes(name)) this.#open(name, line)
        else if (this.#ignored) return
        else if (this.#zone && OBSERVANCES.includes(name)) this.#openObservance(this.#zone)
        else this.#ignored = name
    }

    end(name: string): void {
        if (name === 'VEVENT' && this.#event) this.#event.complete = true
        if (CONTAINERS.includes(name)) this.#close()
        else if (this.#ignored === name) this.#ignored = null
        else if (this.#zone && !this.#ignored) this.#target = this.#zone.properties
    }

    read(line: ContentLine): void {
        if (this.#ignored) return
        if (this.#target) {
            const lines = this.#target.get(line.name)
            if (lines) lines.push(line)
            else this.#target.set(line.name, [line])
        } else if (CALENDAR_NAMES.includes(line.name)) {
            this.#calendar.name = readText(line.value).trim() || this.#calendar.name
        } else if (line.name === CALENDAR_ZONE) this.#calendar.timeZone = line.value.trim()
    }

    #open(name: string, line: number): void {
        this.#close()
        const properties: Properties = new Map()
        if (name === 'VCALENDAR') {
            this.#calendar = emptyCalendar()
            return
        }
        this.#target = properties
        if (name === 'VTIMEZONE') {
            this.#zone = { properties, observances: [] }
            return
        }
        this.#event = { calendar: this.#calendar, properties, line, complete: false }
        this.events.push(this.#event)
    }

    #openObservance(zone: ZoneComponent): void {
        this.#target = new Map()
        zone.observances.push(this.#target)
    }

    #close(): void {
        const id = this.#zone && firstOf(this.#zone.properties, 'TZID')?.value.trim()
        if (this.#zone && id) this.#calendar.zones.set(id, this.#zone)
        this.#event = null
        this.#zone = null
        this.#target = null
        this.#ignored = null
    }
}

function emptyCalendar(): CalendarComponent {
    return { name: undefined, timeZone: undefined, zones: new Map() }
}

export function firstOf(properties: Properties, name: string): ContentLine | undefined {
    return properties.get(name)?.[0]
}

export function allOf(properties: Properties, name: string): readonly ContentLine[] {
    return properties.get(name) ?? []
}

import type { NavigationKey } from './grid-navigation.js'

export interface TimelineFocus {
    readonly dayIndex: number
    readonly minutes: number | null
    readonly rowIndex: number
}

export interface TimelineShape {
    readonly days: number
    readonly rows: number
    readonly slotMinutes: number
    readonly firstMinute?: number
    readonly minutesPerDay: number
    readonly rtl?: boolean
}

export interface TimelineMove {
    readonly focus: TimelineFocus
    readonly step: 1 | -1 | 0
}

type Handler = (focus: TimelineFocus, shape: TimelineShape) => TimelineMove

const HANDLERS: Record<NavigationKey, Handler> = {
    ArrowLeft: (focus, shape) => moveInTime(focus, shape.rtl ? 1 : -1, shape),
    ArrowRight: (focus, shape) => moveInTime(focus, shape.rtl ? -1 : 1, shape),
    ArrowUp: (focus, shape) => moveRow(focus, -1, shape),
    ArrowDown: (focus, shape) => moveRow(focus, 1, shape),
    Home: (focus, shape) =>
        stay(
            focus.minutes === null
                ? { ...focus, dayIndex: 0 }
                : { ...focus, minutes: firstSlot(shape) }
        ),
    End: (focus, shape) =>
        stay(
            focus.minutes === null
                ? { ...focus, dayIndex: shape.days - 1 }
                : { ...focus, minutes: lastSlot(shape) }
        ),
    PageUp: (focus) => ({ focus, step: -1 }),
    PageDown: (focus) => ({ focus, step: 1 })
}

export function navigateTimeline(
    focus: TimelineFocus,
    key: NavigationKey,
    shape: TimelineShape
): TimelineMove {
    return HANDLERS[key](focus, shape)
}

function moveInTime(focus: TimelineFocus, by: 1 | -1, shape: TimelineShape): TimelineMove {
    if (focus.minutes === null) return moveDay(focus, by, shape)
    const minutes = focus.minutes + by * shape.slotMinutes
    if (minutes < firstSlot(shape))
        return moveDay({ ...focus, minutes: lastSlot(shape) }, by, shape)
    if (minutes > lastSlot(shape))
        return moveDay({ ...focus, minutes: firstSlot(shape) }, by, shape)
    return stay({ ...focus, minutes })
}

function moveDay(focus: TimelineFocus, by: 1 | -1, shape: TimelineShape): TimelineMove {
    const dayIndex = focus.dayIndex + by
    if (dayIndex < 0) return { focus: { ...focus, dayIndex: shape.days - 1 }, step: -1 }
    if (dayIndex >= shape.days) return { focus: { ...focus, dayIndex: 0 }, step: 1 }
    return stay({ ...focus, dayIndex })
}

function moveRow(focus: TimelineFocus, by: 1 | -1, shape: TimelineShape): TimelineMove {
    const last = Math.max(shape.rows - 1, 0)
    return stay({ ...focus, rowIndex: Math.min(Math.max(focus.rowIndex + by, 0), last) })
}

function firstSlot({ firstMinute = 0 }: TimelineShape): number {
    return firstMinute
}

function lastSlot({ minutesPerDay, slotMinutes }: TimelineShape): number {
    return minutesPerDay - slotMinutes
}

function stay(focus: TimelineFocus): TimelineMove {
    return { focus, step: 0 }
}

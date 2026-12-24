import type { ZonedDateTime } from '@internationalized/date'
import type { SchedulerEvent } from '../../types/event.types.js'
import type { HitTarget, InteractionContext } from '../../types/interaction.types.js'
import type { TimeScale } from '../../types/layout.types.js'
import { lastAtOrBefore } from '../../core/layout/timeline-axis.js'
import { pinnedSize } from '../../dom/pinned.js'

export interface RowRect {
    readonly top: number
    readonly bottom: number
    readonly resourceId: string | null
}

export interface TimelineRects {
    readonly clip: {
        readonly left: number
        readonly right: number
        readonly top: number
        readonly bottom: number
    }
    readonly axisLeft: number
    readonly axisRight: number
    readonly rtl: boolean
    readonly wholeDays: boolean
    readonly rows: readonly RowRect[]
}

export interface TimelineHitInput {
    readonly clientX: number
    readonly clientY: number
    readonly rects: TimelineRects
    readonly days: readonly ZonedDateTime[]
    readonly scale: TimeScale
}

export function resolveTimelineHit(input: TimelineHitInput): HitTarget | null {
    const { clientX, clientY, rects, days, scale } = input
    const { clip } = rects
    const inside =
        clientX >= clip.left && clientX < clip.right && clientY >= clip.top && clientY < clip.bottom
    const row = inside ? rowUnder(rects.rows, clientY) : undefined
    if (!row || days.length === 0) return null
    const along = alongAxis(clientX, rects) * days.length
    const dayIndex = Math.min(Math.max(Math.floor(along), 0), days.length - 1)
    const day = days[dayIndex]
    const { wholeDays } = rects
    return {
        date: wholeDays ? day : scale.toDate((along - dayIndex) * scale.dayHeight, day),
        dayIndex,
        resourceId: row.resourceId,
        allDay: wholeDays,
        keepsTime: wholeDays,
        eventId: null
    }
}

function rowUnder(rows: readonly RowRect[], clientY: number): RowRect | undefined {
    const row = rows.at(
        lastAtOrBefore(
            rows.map(({ top }) => top),
            clientY
        )
    )
    return row && clientY >= row.top && clientY < row.bottom ? row : undefined
}

function alongAxis(clientX: number, { axisLeft, axisRight, rtl }: TimelineRects): number {
    const from = rtl ? axisRight - clientX : clientX - axisLeft
    return from / (axisRight - axisLeft)
}

export function collectTimelineRects(root: HTMLElement): TimelineRects | null {
    const timeline = root.querySelector<HTMLElement>('[data-sch-timeline]')
    const axis = timeline?.querySelector('[data-sch-timeline-axis]')
    const scroller = timeline?.closest('[data-sch-scroll-x]')
    if (!timeline || !axis || !scroller) return null
    const rtl = getComputedStyle(timeline).direction === 'rtl'
    const { left, right, top, bottom } = scroller.getBoundingClientRect()
    const { width, height } = pinnedSize(scroller)
    const { left: axisLeft, right: axisRight } = axis.getBoundingClientRect()
    return {
        clip: {
            left: rtl ? left : left + width,
            right: rtl ? right - width : right,
            top: top + height,
            bottom
        },
        axisLeft,
        axisRight,
        rtl,
        wholeDays: timeline.dataset.schTimeline === 'day',
        rows: [...timeline.querySelectorAll<HTMLElement>('[data-sch-row]')].map(rowRect)
    }
}

function rowRect(node: HTMLElement): RowRect {
    const { top, bottom } = node.getBoundingClientRect()
    return { top, bottom, resourceId: node.dataset.schResource ?? null }
}

export function forEvent<T>(
    hit: HitTarget,
    event: Pick<SchedulerEvent, 'allDay'>,
    { rows, days }: Pick<InteractionContext<T>, 'rows' | 'days'>
): HitTarget {
    if (!rows || !event.allDay || hit.allDay) return hit
    return { ...hit, date: days[hit.dayIndex], allDay: true }
}

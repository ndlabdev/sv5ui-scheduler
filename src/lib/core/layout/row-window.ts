import { lastAtOrBefore } from './timeline-axis.js'

export interface RowWindow {
    readonly first: number
    readonly last: number
}

export function rowOffsets(heights: readonly number[]): number[] {
    const offsets = [0]
    for (const height of heights) offsets.push(offsets[offsets.length - 1] + height)
    return offsets
}

export function rowAt(offsets: readonly number[], y: number): number {
    const last = Math.max(offsets.length - 2, 0)
    return Math.min(Math.max(lastAtOrBefore(offsets, y), 0), last)
}

export function rowsBetween(offsets: readonly number[], top: number, bottom: number): RowWindow {
    return { first: rowAt(offsets, top), last: rowAt(offsets, bottom) }
}

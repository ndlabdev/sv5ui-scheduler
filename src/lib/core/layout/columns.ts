import type { ZonedDateTime } from '@internationalized/date'
import type { GridFocus } from '../../types/interaction.types.js'
import type { GridColumn, LayoutContext, TimePosition } from '../../types/layout.types.js'
import type { ResourceNode } from './resources.js'
import type { EventSegment } from './segments.js'

export type ColumnLookup = (dayIndex: number, resourceId: string | null | undefined) => number

export interface ColumnSegment<T = unknown> extends EventSegment<T> {
    readonly columnIndex: number
}

export interface ColumnInput {
    readonly days: readonly ZonedDateTime[]
    readonly leaves: readonly Pick<ResourceNode, 'resource' | 'parents'>[]
    readonly unassigned: boolean
}

export function resourceColumns({ days, leaves, unassigned }: ColumnInput): GridColumn[] {
    const groups: Pick<GridColumn, 'resource' | 'parents'>[] = [...leaves]
    if (unassigned) groups.push({ resource: null, parents: [] })
    return groups.flatMap(({ resource, parents }) =>
        days.map((day, dayIndex) => ({ day, dayIndex, resource, parents }))
    )
}

export function columnResourceId(column: Pick<GridColumn, 'resource'>): string | null {
    return column.resource?.id ?? null
}

export function columnLookup(columns: readonly GridColumn[]): ColumnLookup {
    const byResource = new Map<string | null, Map<number, number>>()
    columns.forEach((column, index) => {
        const id = columnResourceId(column)
        const byDay = byResource.get(id) ?? new Map<number, number>()
        byDay.set(column.dayIndex, index)
        byResource.set(id, byDay)
    })
    return (dayIndex, resourceId) => {
        const byDay = byResource.get(resourceId ?? null) ?? byResource.get(null)
        return byDay?.get(dayIndex) ?? -1
    }
}

export function placeInColumns<T>(
    segments: readonly EventSegment<T>[],
    { columns }: Pick<LayoutContext, 'columns'>
): ColumnSegment<T>[] {
    if (!columns) return segments.map((segment) => ({ ...segment, columnIndex: segment.dayIndex }))
    const indexOf = columnLookup(columns)
    return segments
        .map((segment) => ({
            ...segment,
            columnIndex: indexOf(segment.dayIndex, segment.event.resourceId)
        }))
        .filter(({ columnIndex }) => columnIndex !== -1)
}

export function columnOf(position: Pick<TimePosition, 'dayIndex' | 'columnIndex'>): number {
    return position.columnIndex ?? position.dayIndex
}

export function columnIndexOf(
    { dayIndex, resourceId }: Pick<GridFocus, 'dayIndex' | 'resourceId'>,
    columns: readonly GridColumn[] | undefined
): number {
    if (!columns) return dayIndex
    const known = resourceId === undefined ? -1 : columnLookup(columns)(dayIndex, resourceId)
    return known === -1 ? columns.findIndex((column) => column.dayIndex === dayIndex) : known
}

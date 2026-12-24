import type { ZonedDateTime } from '@internationalized/date'
import type { SchedulerResource } from '../../types/event.types.js'
import type { GridFocus } from '../../types/interaction.types.js'
import type { GridColumn, LayoutContext, TimePosition } from '../../types/layout.types.js'
import type { EventSegment } from './segments.js'

export type ResourceLeaf = Pick<GridColumn, 'parents'> & { readonly resource: SchedulerResource }

export type ColumnLookup = (dayIndex: number, resourceId: string | null | undefined) => number

export interface ColumnSegment<T = unknown> extends EventSegment<T> {
    readonly columnIndex: number
}

export interface ColumnInput {
    readonly days: readonly ZonedDateTime[]
    readonly leaves: readonly ResourceLeaf[]
    readonly unassigned: boolean
}

export function resourceLeaves(resources: readonly SchedulerResource[]): ResourceLeaf[] {
    const known = uniqueById(resources)
    const childrenOf = groupByParent(known)
    const visited = new Set<string>()
    const leaves: ResourceLeaf[] = []

    const visit = (resource: SchedulerResource, parents: SchedulerResource[]) => {
        if (visited.has(resource.id)) return
        visited.add(resource.id)
        const children = (childrenOf.get(resource.id) ?? []).filter(({ id }) => !visited.has(id))
        if (children.length === 0) leaves.push({ resource, parents })
        for (const child of children) visit(child, [...parents, resource])
    }

    for (const root of childrenOf.get(null) ?? []) visit(root, [])
    for (const looped of known.values()) visit(looped, [])
    return leaves
}

function uniqueById(resources: readonly SchedulerResource[]): Map<string, SchedulerResource> {
    const known = new Map<string, SchedulerResource>()
    for (const resource of resources) {
        if (!known.has(resource.id)) known.set(resource.id, resource)
    }
    return known
}

function groupByParent(
    known: ReadonlyMap<string, SchedulerResource>
): Map<string | null, SchedulerResource[]> {
    const groups = new Map<string | null, SchedulerResource[]>()
    for (const resource of [...known.values()].sort(byOrder)) {
        const { parentId } = resource
        const parent = parentId !== undefined && known.has(parentId) ? parentId : null
        const siblings = groups.get(parent) ?? []
        siblings.push(resource)
        groups.set(parent, siblings)
    }
    return groups
}

function byOrder(a: SchedulerResource, b: SchedulerResource): number {
    if (a.order === b.order) return 0
    return (a.order ?? Infinity) - (b.order ?? Infinity)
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

import type { SchedulerResource } from '../../types/event.types.js'
import type { GridRow } from '../../types/layout.types.js'

export interface ResourceNode {
    readonly resource: SchedulerResource
    readonly parents: SchedulerResource[]
    readonly hasChildren: boolean
}

export interface RowInput {
    readonly nodes: readonly ResourceNode[]
    readonly collapsed: ReadonlySet<string>
    readonly unassigned: boolean
}

export function resourceNodes(resources: readonly SchedulerResource[]): ResourceNode[] {
    const known = uniqueById(resources)
    const childrenOf = groupByParent(known)
    const visited = new Set<string>()
    const nodes: ResourceNode[] = []

    const visit = (resource: SchedulerResource, parents: SchedulerResource[]) => {
        if (visited.has(resource.id)) return
        visited.add(resource.id)
        const children = (childrenOf.get(resource.id) ?? []).filter(({ id }) => !visited.has(id))
        nodes.push({ resource, parents, hasChildren: children.length > 0 })
        for (const child of children) visit(child, [...parents, resource])
    }

    for (const root of childrenOf.get(null) ?? []) visit(root, [])
    for (const looped of known.values()) visit(looped, [])
    return nodes
}

export function resourceLeaves(resources: readonly SchedulerResource[]): ResourceNode[] {
    return resourceNodes(resources).filter(({ hasChildren }) => !hasChildren)
}

export function resourceRows({ nodes, collapsed, unassigned }: RowInput): GridRow[] {
    const rows: GridRow[] = []
    const rowOf = new Map<string, GridRow>()
    for (const node of nodes) {
        const under = node.parents.find(({ id }) => collapsed.has(id))
        if (under) {
            rowOf.get(under.id)?.hiddenIds.push(node.resource.id)
            continue
        }
        const row: GridRow = { ...node, hiddenIds: [] }
        rowOf.set(node.resource.id, row)
        rows.push(row)
    }
    if (unassigned) rows.push({ resource: null, parents: [], hasChildren: false, hiddenIds: [] })
    return rows
}

export function rowResourceId({ resource }: Pick<GridRow, 'resource'>): string | null {
    return resource?.id ?? null
}

export function rowIndexOf(
    resourceId: string | null | undefined,
    rows: readonly GridRow[]
): number {
    if (resourceId === undefined) return 0
    const known = rows.findIndex((row) => rowResourceId(row) === resourceId)
    if (known !== -1) return known
    const holder = rows.findIndex(({ hiddenIds }) => hiddenIds.some((id) => id === resourceId))
    if (holder !== -1) return holder
    return Math.max(
        rows.findIndex(({ resource }) => resource === null),
        0
    )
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

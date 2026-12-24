<script lang="ts">
    import { Button } from 'sv5ui'
    import type { SchedulerContext } from '../../../types/context.types.js'
    import type { GridRow } from '../../../types/layout.types.js'
    import type { ViewSnippets } from '../../../types/view.types.js'
    import { timelineGridVariants } from './timeline-grid.variants.js'

    interface Props {
        row: GridRow
        scheduler: SchedulerContext
        label: ViewSnippets['resourceLabel']
        nested: boolean
        onToggle: () => void
    }

    let { row, scheduler, label, nested, onToggle }: Props = $props()

    const INDENT = 16
    const classes = timelineGridVariants()
    const depth = $derived(row.parents.length)
    const expanded = $derived(row.hasChildren ? row.hiddenIds.length === 0 : undefined)
    const title = $derived(row.resource?.title ?? scheduler.labels.unassigned)
</script>

<div
    class={classes.labelContent()}
    style:padding-inline-start="{(nested ? 4 : 12) + depth * INDENT}px"
>
    {#if label}
        {@render label({ resource: row.resource, depth, expanded, toggle: onToggle })}
    {:else}
        {#if row.hasChildren}
            <Button
                variant="ghost"
                color="surface"
                size="xs"
                square
                icon={expanded ? 'lucide:chevron-down' : 'lucide:chevron-right'}
                ui={{ leadingIcon: classes.labelIcon() }}
                aria-label={title}
                aria-expanded={expanded}
                onclick={onToggle}
            />
        {:else if nested}
            <span class={classes.labelSpacer()}></span>
        {/if}
        <span
            class={classes.labelTitle({ class: row.hasChildren ? classes.labelParent() : '' })}
            {title}
            dir="auto"
        >
            {title}
        </span>
    {/if}
</div>

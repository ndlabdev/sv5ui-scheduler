<script lang="ts">
    import type { ZonedDateTime } from '@internationalized/date'
    import { isoDate } from '../../../core/time/day-flags.js'
    import { formatDayNumber, formatWeekday } from '../../../core/time/format.js'
    import type { SchedulerContext } from '../../../types/context.types.js'
    import type { GridColumn } from '../../../types/layout.types.js'
    import type { ViewSnippets } from '../../../types/view.types.js'
    import { resourceHeadings, splitHeaderColumns, splitWidth } from './time-grid.js'
    import { timeGridVariants } from './time-grid.variants.js'

    interface Props {
        days: ZonedDateTime[]
        columns: GridColumn[]
        scheduler: SchedulerContext
        header: ViewSnippets['resourceHeader']
    }

    let { days, columns, scheduler, header }: Props = $props()

    const classes = timeGridVariants()
    const headings = $derived(resourceHeadings(columns, days.length))
</script>

<div
    class={classes.resourceHeader()}
    style:grid-template-columns={splitHeaderColumns(columns.length, scheduler.printing)}
    style:min-width={splitWidth(columns.length)}
    data-sch-resource-headers
>
    <div class={classes.resourceCorner()} data-sch-pinned></div>
    {#each headings.cells as cell (cell.key)}
        <div
            class={classes.resourceCell({ class: cell.isParent ? classes.resourceParent() : '' })}
            style:grid-column="{cell.start + 2} / span {cell.span}"
            style:grid-row="{cell.level + 1} / {cell.isParent
                ? cell.level + 2
                : headings.levels + 1}"
            data-sch-resource-parent={cell.isParent ? cell.resource?.id : undefined}
            data-sch-resource-header={cell.isParent ? undefined : (cell.resource?.id ?? '')}
        >
            {#if header && !cell.isParent}
                {@render header({ resource: cell.resource, date: days[0] })}
            {:else}
                <span
                    class={classes.resourceTitle()}
                    title={cell.resource?.title ?? scheduler.labels.unassigned}
                    dir="auto"
                >
                    {cell.resource?.title ?? scheduler.labels.unassigned}
                </span>
            {/if}
        </div>
    {/each}
    {#if days.length > 1}
        {#each columns as column, index (index)}
            <div
                class={classes.resourceDay()}
                style:grid-column={index + 2}
                style:grid-row={headings.levels + 1}
                data-sch-day={isoDate(column.day)}
            >
                {formatWeekday(column.day, scheduler.locale)}
                {formatDayNumber(column.day, scheduler.locale)}
            </div>
        {/each}
    {/if}
</div>

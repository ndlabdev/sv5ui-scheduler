<script lang="ts" generics="T">
    import type { ZonedDateTime } from '@internationalized/date'
    import type { Snippet } from 'svelte'
    import type { BusyBar } from '../../../core/layout/timeline.js'
    import { describeTimes } from '../../../core/a11y/announce.js'
    import { eventColor } from '../../../core/store/filters.js'
    import { isEditable } from '../../../core/store/normalize.js'
    import type { SchedulerContext } from '../../../types/context.types.js'
    import type { SchedulerEvent } from '../../../types/event.types.js'
    import type { GridRow, TimelinePosition } from '../../../types/layout.types.js'
    import type { CellSnippetProps } from '../../../types/snippet.types.js'
    import type { ViewProps, ViewSnippets } from '../../../types/view.types.js'
    import EventChip from '../../event/EventChip/EventChip.svelte'
    import EventPopover from '../../event/EventPopover/EventPopover.svelte'
    import EventTrigger from '../../shared/EventTrigger.svelte'
    import ResourceLabel from './ResourceLabel.svelte'
    import { LANE_HEIGHT, laneTop, type RowContent } from './timeline-grid.js'
    import { timelineGridVariants } from './timeline-grid.variants.js'

    interface Props {
        row: GridRow
        rowIndex: number
        content: RowContent<T>
        busy: BusyBar[]
        top: number
        height: number
        labelWidth: number
        nested: boolean
        view: string
        days: ZonedDateTime[]
        cells: Omit<CellSnippetProps, 'resource'>[]
        scheduler: SchedulerContext
        snippets: ViewSnippets<T>
        draggingId: string | null
        gesture: 'create' | 'move' | 'resize' | null
        selectedEventId: string | null
        detailPopover: boolean
        onToggleResource: ViewProps<T>['onToggleResource']
        onDeleteEvent: ViewProps<T>['onDeleteEvent']
        onOpenEvent: ViewProps<T>['onOpenEvent']
        onSelectEvent: ViewProps<T>['onSelectEvent']
        attachEvent: ViewProps<T>['interactions']['event']
        backdrop?: Snippet
    }

    let {
        row,
        rowIndex,
        content,
        busy,
        top,
        height,
        labelWidth,
        nested,
        view,
        days,
        cells,
        scheduler,
        snippets,
        draggingId,
        gesture,
        selectedEventId,
        detailPopover,
        onToggleResource,
        onDeleteEvent,
        onOpenEvent,
        onSelectEvent,
        attachEvent,
        backdrop
    }: Props = $props()

    const classes = timelineGridVariants()
    const firstLane = $derived(busy.length > 0 ? 1 : 0)

    const titleClass = $derived(
        classes.chipTitle({ class: scheduler.compact ? classes.chipTitleCompact() : '' })
    )

    function toggle() {
        if (row.resource) onToggleResource?.(row.resource.id)
    }

    function chipName(event: SchedulerEvent<T>) {
        return `${event.title}, ${describeTimes(event, scheduler)}`
    }

    function eventProps(position: TimelinePosition<T>) {
        return {
            event: position.event,
            position,
            view,
            isDragging: gesture === 'move' && draggingId === position.event.id,
            isResizing: gesture === 'resize' && draggingId === position.event.id,
            isSelected: selectedEventId === position.event.id
        }
    }
</script>

<div
    class={classes.row()}
    style:top="{top}px"
    style:height="{height}px"
    role="row"
    aria-rowindex={rowIndex + 1}
    aria-level={nested ? row.parents.length + 1 : undefined}
    aria-expanded={row.hasChildren ? row.hiddenIds.length === 0 : undefined}
    data-sch-row={rowIndex}
    data-sch-resource={row.resource?.id}
    data-sch-unassigned={row.resource === null ? '' : undefined}
>
    {@render backdrop?.()}
    <div
        class={classes.label()}
        style:width="{labelWidth}px"
        role="rowheader"
        data-sch-resource-label={row.resource?.id ?? ''}
    >
        <ResourceLabel
            {row}
            {scheduler}
            label={snippets.resourceLabel}
            {nested}
            onToggle={toggle}
        />
    </div>
    <div class={classes.lanes()} role="gridcell">
        {#if snippets.cell}
            {#each cells as cell, dayIndex (dayIndex)}
                <div
                    class={classes.cell()}
                    style:inset-inline-start="{(dayIndex * 100) / days.length}%"
                    style:width="{100 / days.length}%"
                >
                    {@render snippets.cell({ ...cell, resource: row.resource })}
                </div>
            {/each}
        {/if}
        {#each content.background as position (position.event.id)}
            <div
                class={classes.background()}
                style:inset-inline-start="{position.left * 100}%"
                style:width="{position.width * 100}%"
                data-sch-background={position.event.id}
            >
                {position.event.title}
            </div>
        {/each}
        {#each busy as bar (bar.left)}
            <div
                class={classes.busy()}
                style:top="{laneTop(0)}px"
                style:height="{LANE_HEIGHT}px"
                style:inset-inline-start="{bar.left * 100}%"
                style:width="{bar.width * 100}%"
                role="img"
                aria-label={scheduler.labels.eventCount(bar.count)}
                data-sch-busy-bar
            ></div>
        {/each}
        {#each content.foreground as position (position.event.id)}
            <div
                class={classes.event({
                    class: isEditable(position.event, scheduler.editable)
                        ? classes.eventDraggable()
                        : ''
                })}
                style:top="{laneTop(position.lane + firstLane)}px"
                style:height="{LANE_HEIGHT}px"
                style:inset-inline-start="{position.left * 100}%"
                style:width="{position.width * 100}%"
                data-sch-event={position.event.id}
                {@attach attachEvent(position)}
            >
                <EventPopover
                    event={position.event}
                    {scheduler}
                    enabled={detailPopover}
                    detail={snippets.detail}
                    onDelete={onDeleteEvent}
                    onOpen={onOpenEvent}
                    onSelect={onSelectEvent}
                    side="bottom"
                >
                    {#snippet children(trigger)}
                        {#if snippets.event}
                            <EventTrigger
                                snippet={snippets.event}
                                props={eventProps(position)}
                                {trigger}
                                class="block h-full"
                            />
                        {:else}
                            <EventChip
                                {...trigger}
                                aria-label={chipName(position.event)}
                                title={chipName(position.event)}
                                showTime={false}
                                event={position.event}
                                color={eventColor(position.event, scheduler.calendars)}
                                {position}
                                locale={scheduler.locale}
                                hour12={scheduler.hour12}
                                selected={selectedEventId === position.event.id}
                                dragging={draggingId === position.event.id}
                                class={classes.chip()}
                                ui={{ title: titleClass }}
                            />
                        {/if}
                    {/snippet}
                </EventPopover>
            </div>
        {/each}
    </div>
</div>

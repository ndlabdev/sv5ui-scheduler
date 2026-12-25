<script lang="ts" generics="T">
    import { eventColor } from '../../../core/store/filters.js'
    import { isEditable } from '../../../core/store/normalize.js'
    import { spansOnDay } from '../../../core/layout/spans.js'
    import type { SchedulerContext } from '../../../types/context.types.js'
    import type { GridFocus } from '../../../types/interaction.types.js'
    import type { ViewProps, ViewSnippets } from '../../../types/view.types.js'
    import EventChip from '../../event/EventChip/EventChip.svelte'
    import EventOverflow from '../../event/EventOverflow/EventOverflow.svelte'
    import EventPopover from '../../event/EventPopover/EventPopover.svelte'
    import EventTrigger from '../../shared/EventTrigger.svelte'
    import {
        BODY_COLUMNS,
        dayColumns,
        splitColumns,
        splitWidth,
        type AllDayLayout,
        type ViewColumn
    } from './time-grid.js'
    import { timeGridVariants } from './time-grid.variants.js'

    interface Props {
        ref: HTMLElement | null
        columns: ViewColumn[]
        split: boolean
        focusColumn: number | null
        view: string
        layout: AllDayLayout<T>
        tints: string[][]
        focus: GridFocus | null
        draggingId: string | null
        gesture: 'create' | 'move' | 'resize' | null
        refused: boolean
        selectedEventId: string | null
        scheduler: SchedulerContext
        snippets: ViewSnippets<T>
        detailPopover: boolean
        onDeleteEvent: ViewProps<T>['onDeleteEvent']
        onOpenEvent: ViewProps<T>['onOpenEvent']
        onSelectEvent: ViewProps<T>['onSelectEvent']
        attachEvent: ViewProps<T>['interactions']['event']
    }

    let {
        ref = $bindable(),
        columns,
        split,
        focusColumn,
        view,
        layout,
        tints,
        focus,
        draggingId,
        gesture,
        refused,
        selectedEventId,
        scheduler,
        snippets,
        detailPopover,
        onDeleteEvent,
        onOpenEvent,
        onSelectEvent,
        attachEvent
    }: Props = $props()

    const classes = timeGridVariants()
    const template = $derived(
        split ? splitColumns(columns.length, scheduler.printing) : dayColumns(columns.length)
    )
    const lanes = $derived(Math.max(layout.laneCount, 1))
    const rows = $derived(lanes + (layout.overflow.size > 0 ? 1 : 0))

    function resourceTitle(index: number): string {
        return columns.at(index)?.resource?.title ?? scheduler.labels.unassigned
    }

    function eventProps(position: AllDayLayout<T>['spans'][number]) {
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
    bind:this={ref}
    class={classes.allDayRow()}
    style:grid-template-columns={BODY_COLUMNS}
    style:min-width={split ? splitWidth(columns.length) : undefined}
    role="group"
    aria-label={scheduler.labels.allDay}
    data-sch-all-day-row
>
    <div
        class={classes.allDayLabel({ class: split ? classes.pinnedLabel() : '' })}
        data-sch-pinned={split ? '' : undefined}
    >
        {scheduler.labels.allDay}
    </div>
    <div class={classes.allDayCells()} style:grid-template-columns={template}>
        {#each columns as { key, day, dayIndex, resource }, index (key)}
            <div
                class={classes.allDayCell({ class: tints[index] })}
                style:min-height="{rows * 1.625 + 0.5}rem"
                data-sch-day-index={dayIndex}
                data-sch-resource={resource?.id}
                data-sch-unassigned={resource === null ? '' : undefined}
                data-sch-all-day
            >
                {#if focus?.minutes === null && focusColumn === index}
                    <div class={classes.focusRing({ class: 'inset-y-0' })} data-sch-focus></div>
                {/if}
                {#if layout.overflow.has(index)}
                    <EventOverflow
                        {day}
                        count={layout.overflow.get(index) ?? 0}
                        spans={() => spansOnDay(layout.all, index, columns.length)}
                        {eventProps}
                        {selectedEventId}
                        {scheduler}
                        {snippets}
                        {detailPopover}
                        {onDeleteEvent}
                        {onOpenEvent}
                        {onSelectEvent}
                        class={classes.allDayMore()}
                    />
                {/if}
            </div>
        {/each}
        <div
            class={classes.allDayEvents()}
            style:grid-template-columns={template}
            style:grid-template-rows="repeat({rows}, 1.375rem)"
        >
            {#each layout.spans as position (position.event.id + position.row)}
                <div
                    class={classes.allDayEvent({
                        class: [
                            isEditable(position.event, scheduler.editable)
                                ? classes.allDayEventDraggable()
                                : '',
                            position.event.id === draggingId ? classes.allDayEventLifted() : ''
                        ]
                    })}
                    style:grid-column="{position.startColumn + 1} / {position.endColumn + 1}"
                    style:grid-row={position.lane + 1}
                    data-sch-event={position.event.id}
                    role={split ? 'group' : undefined}
                    aria-label={split ? resourceTitle(position.startColumn) : undefined}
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
                                    event={position.event}
                                    color={eventColor(position.event, scheduler.calendars)}
                                    {position}
                                    variant="solid"
                                    size="sm"
                                    class="h-full"
                                    locale={scheduler.locale}
                                    hour12={scheduler.hour12}
                                    selected={selectedEventId === position.event.id}
                                    dragging={draggingId === position.event.id}
                                />
                            {/if}
                        {/snippet}
                    </EventPopover>
                </div>
            {/each}
            {#each layout.ghosts as position (position.event.id + position.row)}
                <div
                    class={classes.allDayGhost()}
                    style:grid-column="{position.startColumn + 1} / {position.endColumn + 1}"
                    style:grid-row={position.lane + 1}
                    data-sch-ghost
                >
                    <EventChip
                        event={position.event}
                        color={refused ? 'error' : eventColor(position.event, scheduler.calendars)}
                        {position}
                        variant="solid"
                        size="sm"
                        class={classes.ghostChip({ refused, class: 'h-full' })}
                        locale={scheduler.locale}
                        hour12={scheduler.hour12}
                    />
                </div>
            {/each}
        </div>
    </div>
</div>

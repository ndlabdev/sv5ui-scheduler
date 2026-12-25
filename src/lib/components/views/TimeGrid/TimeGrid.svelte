<script lang="ts" generics="T">
    import { Badge, ScrollArea } from 'sv5ui'
    import { untrack } from 'svelte'
    import { columnIndexOf } from '../../../core/layout/columns.js'
    import { eventColor } from '../../../core/store/filters.js'
    import { holidaysByDate, isoDate } from '../../../core/time/day-flags.js'
    import { isoWeek, isoWeekOfRow } from '../../../core/time/week.js'
    import { isSameDay } from '../../../core/time/zone.js'
    import { createScrollSync } from '../../../dom/scroll-sync.js'
    import type { ViewProps } from '../../../types/view.types.js'
    import EventChip from '../../event/EventChip/EventChip.svelte'
    import AllDayRow from './AllDayRow.svelte'
    import DayColumn from './DayColumn.svelte'
    import DayHeaders from './DayHeaders.svelte'
    import DayTitle from './DayTitle.svelte'
    import HourGutter from './HourGutter.svelte'
    import ResourceHeaders from './ResourceHeaders.svelte'
    import {
        BODY_COLUMNS,
        COMPACT_HEIGHT,
        TINY_CHIP,
        TINY_HEIGHT,
        allDayLayout,
        columnTint,
        dayColumns,
        draggedEventId,
        ghostColumn,
        gridLines,
        layersByDay,
        nowOffset,
        scrollTop,
        shownAllDayRows,
        showsAllDayRow,
        slotTop,
        splitColumns,
        splitPositions,
        splitWidth,
        viewColumns
    } from './time-grid.js'
    import PrintedLines from '../../shared/PrintedLines.svelte'
    import { PRINTED_SCROLL_AREA } from '../../shared/printed-scroll-area.js'
    import { timeGridVariants } from './time-grid.variants.js'

    let {
        view,
        anchor,
        range,
        days,
        columns: resourceColumns,
        scheduler,
        scale,
        positioned,
        snippets,
        interactions,
        preview,
        focus,
        selectedEventId,
        onSelectEvent,
        detailPopover,
        onDeleteEvent,
        onOpenEvent,
        loading
    }: ViewProps<T> = $props()

    const classes = timeGridVariants()
    const single = $derived(days.length === 1)
    const split = $derived(resourceColumns !== undefined)
    const columns = $derived(viewColumns(days, resourceColumns))
    const laidOut = $derived(splitPositions(positioned))
    const layers = $derived(layersByDay(laidOut.timed, columns.length))
    const draggingId = $derived(draggedEventId(preview))
    const refused = $derived(preview?.valid === false)
    const maxRows = $derived(shownAllDayRows(scheduler))
    const allDay = $derived(
        allDayLayout({ spans: laidOut.spans, preview, maxRows, dayCount: columns.length })
    )
    const hasAllDayRow = $derived(showsAllDayRow(scheduler.allDayRow, allDay, preview))
    const rowShape = $derived(
        `${hasAllDayRow}:${allDay.laneCount}:${allDay.overflow.size > 0}:${preview !== null}`
    )
    const ghostTimed = $derived(splitPositions(preview?.positioned ?? []).timed)
    const todayIndex = $derived(days.findIndex((day) => isSameDay(day, scheduler.now)))
    const nowTop = $derived(
        todayIndex >= 0 && !scheduler.printing ? nowOffset(scheduler.now, scale) : null
    )
    const holidays = $derived(holidaysByDate(scheduler.holidays))
    const week = $derived((single ? isoWeek(days[0]) : isoWeekOfRow(days[0])).week)
    const tints = $derived(
        columns.map(({ day, dayIndex }) =>
            columnTint(holidays.has(isoDate(day)), dayIndex === todayIndex && !single)
        )
    )
    const focusColumn = $derived(focus ? columnIndexOf(focus, resourceColumns) : null)
    const nowColumn = $derived(columns.findIndex(({ dayIndex }) => dayIndex === todayIndex))
    const focusTop = $derived(
        focus && focus.minutes !== null ? slotTop(focus.minutes, scale) : null
    )
    const lines = $derived(gridLines(scale))

    const shownDays = $derived(`${isoDate(range.start)}/${isoDate(range.end)}`)

    const syncScroll = createScrollSync()
    let viewport = $state<HTMLDivElement | null>(null)
    let allDayRow = $state<HTMLElement | null>(null)
    let rowHeight = 0
    let wasDragging = false

    $effect(() => {
        const node = viewport
        if (!node || !split) return
        const stopSync = syncScroll(node)
        node.dataset.schScrollX = ''
        return () => {
            delete node.dataset.schScrollX
            stopSync()
        }
    })

    $effect(() => {
        void rowShape
        const height = allDayRow?.offsetHeight ?? 0
        const dragging = untrack(() => preview !== null)
        if (viewport && (dragging || wasDragging)) viewport.scrollTop += height - rowHeight
        rowHeight = height
        wasDragging = dragging
    })

    $effect(() => {
        const node = viewport
        void shownDays
        if (!node) return
        untrack(() => {
            node.scrollTop = scrollTop({
                timed: laidOut.timed,
                firstDay: days[0],
                scale,
                nowTop,
                businessHours: scheduler.businessHours,
                single
            })
        })
    })
</script>

<div
    class={classes.root()}
    data-sch-time-grid
    data-sch-gesture={preview?.kind}
    data-sch-refused={refused || undefined}
>
    {#if single}
        <DayTitle
            day={days[0]}
            {view}
            {anchor}
            {scheduler}
            isToday={todayIndex === 0}
            holiday={holidays.get(isoDate(days[0]))}
            {week}
            header={snippets.header}
        />
    {:else if !split}
        <DayHeaders
            {days}
            {view}
            {anchor}
            {scheduler}
            header={snippets.header}
            {todayIndex}
            {holidays}
            {tints}
            {week}
        />
    {/if}
    {#if resourceColumns}
        <div class={classes.headerScroller()} data-sch-scroll-x {@attach syncScroll}>
            <ResourceHeaders
                {days}
                columns={resourceColumns}
                {scheduler}
                header={snippets.resourceHeader}
            />
        </div>
    {/if}

    <div class={classes.surface()} {@attach interactions.grid}>
        {#if hasAllDayRow}
            <div
                class={split ? classes.allDayScroller() : classes.unsplit()}
                data-sch-scroll-x={split ? '' : undefined}
                {@attach split ? syncScroll : undefined}
            >
                <AllDayRow
                    bind:ref={allDayRow}
                    {columns}
                    {split}
                    {focusColumn}
                    {view}
                    layout={allDay}
                    {tints}
                    {focus}
                    {draggingId}
                    gesture={preview?.kind ?? null}
                    {refused}
                    {selectedEventId}
                    {scheduler}
                    {snippets}
                    {detailPopover}
                    {onDeleteEvent}
                    {onOpenEvent}
                    {onSelectEvent}
                    attachEvent={interactions.event}
                />
            </div>
        {/if}

        <div class={classes.body()}>
            <ScrollArea
                class={classes.scroll()}
                ui={PRINTED_SCROLL_AREA}
                dir={scheduler.direction}
                bind:viewportRef={viewport}
                orientation={split ? 'both' : 'vertical'}
            >
                <div
                    class={classes.bodyGrid()}
                    style:grid-template-columns={BODY_COLUMNS}
                    style:min-width={split ? splitWidth(columns.length) : undefined}
                >
                    <HourGutter {scale} {scheduler} {nowTop} pinned={split} />
                    <div
                        class={classes.columns()}
                        style:grid-template-columns={split
                            ? splitColumns(columns.length, scheduler.printing)
                            : dayColumns(columns.length)}
                        style:height="{scale.dayHeight}px"
                        style:background-image={scheduler.printing ? undefined : lines}
                        data-sch-focus-target
                    >
                        {#if scheduler.printing}
                            <PrintedLines
                                count={scale.endHour - scale.startHour}
                                across="rows"
                                class={classes.printedLines()}
                            />
                        {/if}
                        {#each columns as { key, day, dayIndex, resource }, index (key)}
                            <DayColumn
                                {day}
                                {dayIndex}
                                {resource}
                                {view}
                                {anchor}
                                {scheduler}
                                {scale}
                                {snippets}
                                layers={layers[index]}
                                tint={tints[index]}
                                {holidays}
                                isToday={dayIndex === todayIndex}
                                nowTop={dayIndex === todayIndex ? nowTop : null}
                                nowDot={index === nowColumn}
                                focusTop={focusColumn === index ? focusTop : null}
                                single={columns.length === 1}
                                {draggingId}
                                gesture={preview?.kind ?? null}
                                {selectedEventId}
                                {detailPopover}
                                {onDeleteEvent}
                                {onOpenEvent}
                                {onSelectEvent}
                                attachEvent={interactions.event}
                            />
                        {/each}
                        {#each ghostTimed as position, index (`${position.event.id}:${index}`)}
                            {@const column = ghostColumn(position, columns.length)}
                            <div
                                class={classes.ghost({
                                    class: position.height < TINY_HEIGHT ? 'pb-0' : ''
                                })}
                                style:top="{position.top}px"
                                style:height="{Math.max(position.height, scale.slotHeight / 2)}px"
                                style:inset-inline-start={column.start}
                                style:width={column.width}
                                data-sch-ghost
                            >
                                <EventChip
                                    event={position.event}
                                    color={refused
                                        ? 'error'
                                        : eventColor(position.event, scheduler.calendars)}
                                    {position}
                                    locale={scheduler.locale}
                                    hour12={scheduler.hour12}
                                    size={position.height < COMPACT_HEIGHT ? 'sm' : 'md'}
                                    showTime={position.height >= COMPACT_HEIGHT}
                                    class={classes.ghostChip({
                                        refused,
                                        class: [
                                            'h-full',
                                            position.height < TINY_HEIGHT ? TINY_CHIP : ''
                                        ]
                                    })}
                                />
                            </div>
                        {/each}
                    </div>
                </div>
            </ScrollArea>
            {#if positioned.length === 0 && !loading}
                <div class={classes.emptyLayer()}>
                    <div class={classes.emptyBody()} data-sch-empty>
                        {#if snippets.empty}
                            {@render snippets.empty({ view, range })}
                        {:else}
                            <Badge
                                color="surface"
                                variant="soft"
                                label={scheduler.labels.noEvents}
                                class={classes.empty()}
                            />
                        {/if}
                    </div>
                </div>
            {/if}
        </div>
    </div>
</div>

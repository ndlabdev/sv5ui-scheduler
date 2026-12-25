<script lang="ts" module>
    import type { TimelineUnit } from '../../../core/layout/timeline-axis.js'
    import type { ViewProps } from '../../../types/view.types.js'

    export type Props<T = unknown> = ViewProps<T> & { unit: TimelineUnit }
</script>

<script lang="ts" generics="T">
    import { Badge, ScrollArea } from 'sv5ui'
    import { untrack } from 'svelte'
    import { rowIndexOf } from '../../../core/layout/resources.js'
    import { rowOffsets } from '../../../core/layout/row-window.js'
    import { createTimelineAxis } from '../../../core/layout/timeline-axis.js'
    import { busyBars } from '../../../core/layout/timeline.js'
    import { eventColor } from '../../../core/store/filters.js'
    import { dayFlags, holidaysByDate, isoDate } from '../../../core/time/day-flags.js'
    import { isSameDay } from '../../../core/time/zone.js'
    import EventChip from '../../event/EventChip/EventChip.svelte'
    import TimelineHeader from './TimelineHeader.svelte'
    import TimelineRow from './TimelineRow.svelte'
    import {
        COMPACT_LABEL_WIDTH,
        FALLBACK_HEIGHT,
        LABEL_WIDTH,
        LANE_HEIGHT,
        closedBlocks,
        createLaneHold,
        focusBlock,
        laneTop,
        mountedRows,
        nowPart,
        openingPart,
        placeGhost,
        rowContents,
        rowHeight,
        rowKey,
        slotLines,
        slotsPerDay,
        timelinePositions
    } from './timeline-grid.js'
    import PrintedLines from '../../shared/PrintedLines.svelte'
    import { PRINTED_SCROLL_AREA } from '../../shared/printed-scroll-area.js'
    import { ScreenSize } from '../../shared/screen-size.svelte.js'
    import { timelineGridVariants } from './timeline-grid.variants.js'

    let {
        unit,
        view,
        anchor,
        range,
        days,
        rows = [],
        events,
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
        onToggleResource,
        loading
    }: Props<T> = $props()

    const classes = timelineGridVariants()
    const rtl = $derived(scheduler.direction === 'rtl')
    const labelWidth = $derived(scheduler.compact ? COMPACT_LABEL_WIDTH : LABEL_WIDTH)
    const nested = $derived(rows.some(({ hasChildren }) => hasChildren))
    const axis = $derived(createTimelineAxis(days, scale, unit))
    const positions = $derived(timelinePositions(positioned))
    const contents = $derived(rowContents(positions, rows.length))
    const busy = $derived(busyBars(events, rows, axis))
    const draggingId = $derived(preview?.kind === 'create' ? null : (preview?.event.id ?? null))
    const refused = $derived(preview?.valid === false)
    const ghost = $derived(preview ? placeGhost(preview.positioned, contents) : null)
    const holdLanes = createLaneHold<T>()
    const offsets = $derived(
        rowOffsets(
            holdLanes({ rows, contents, ghost }).map((lanes, index) =>
                rowHeight(lanes + firstLane(index))
            )
        )
    )
    const totalHeight = $derived(offsets[offsets.length - 1])

    const holidays = $derived(holidaysByDate(scheduler.holidays))
    const todayIndex = $derived(days.findIndex((day) => isSameDay(day, scheduler.now)))
    const now = $derived(scheduler.printing ? null : nowPart(scheduler.now, axis))
    const lines = $derived(slotLines(scale, unit, rtl))
    const backdrop = $derived(
        days.map((day, index) => {
            const key = isoDate(day)
            const tint = [
                holidays.has(key) ? classes.holiday() : '',
                index === todayIndex && days.length > 1 ? classes.today() : ''
            ]
            const hours = scheduler.businessHours
            return { key, tint, closed: closedBlocks({ day, scale, unit, hours, holidays }) }
        })
    )
    const cells = $derived(
        snippets.cell
            ? days.map((day, index) => ({
                  date: day,
                  view,
                  isToday: index === todayIndex,
                  isAnchor: isSameDay(day, anchor),
                  ...dayFlags(day, holidays, scheduler.businessHours),
                  isOutside: false
              }))
            : []
    )

    let viewport = $state<HTMLDivElement | null>(null)
    let surface = $state<HTMLDivElement | null>(null)
    let scrollTop = $state(0)
    const screenSize = new ScreenSize(() => (scheduler.printing ? null : surface))
    let focusedEventId = $state<string | null>(null)

    const pinned = $derived(
        [draggingId, selectedEventId, focusedEventId].flatMap((id) => {
            const held = id === null ? undefined : positions.find(({ event }) => event.id === id)
            return held ? [held.rowIndex] : []
        })
    )
    const mounted = $derived(
        mountedRows({
            offsets,
            scrollTop,
            height: screenSize.height || FALLBACK_HEIGHT,
            pinned,
            printing: scheduler.printing
        })
    )
    const focusRow = $derived(focus ? rowIndexOf(focus.resourceId, rows) : 0)
    const ring = $derived(
        focus
            ? focusBlock({
                  dayIndex: focus.dayIndex,
                  minutes: focus.minutes,
                  scale,
                  dayCount: days.length
              })
            : null
    )
    const shownDays = $derived(`${isoDate(range.start)}/${isoDate(range.end)}/${unit}`)

    function firstLane(rowIndex: number): number {
        return busy.has(rowIndex) ? 1 : 0
    }

    function keepFocused({ target }: FocusEvent) {
        const chip = target instanceof Element ? target.closest('[data-sch-event]') : null
        focusedEventId = chip?.getAttribute('data-sch-event') ?? null
    }

    $effect(() => {
        const node = viewport
        if (!node) return
        const follow = () => (scrollTop = node.scrollTop)
        node.dataset.schScrollX = ''
        node.addEventListener('scroll', follow, { passive: true })
        return () => {
            delete node.dataset.schScrollX
            node.removeEventListener('scroll', follow)
        }
    })

    $effect(() => {
        const node = viewport
        void shownDays
        if (!node) return
        untrack(() => {
            const width = Math.max(node.scrollWidth - labelWidth, axis.minWidth)
            const part = openingPart({
                now,
                positions,
                scale,
                unit,
                dayCount: days.length,
                hours: scheduler.businessHours
            })
            const left = Math.max(part * width - (node.clientWidth - labelWidth) / 4, 0)
            node.scrollLeft = rtl ? -left : left
        })
    })
</script>

{#snippet axisDays()}
    <div
        class={classes.backdrop()}
        style:inset-inline-start="{labelWidth}px"
        style:grid-template-columns="repeat({days.length}, minmax(0, 1fr))"
        role="presentation"
        data-sch-timeline-axis
    >
        {#if scheduler.printing && unit === 'slot'}
            <PrintedLines
                count={slotsPerDay(scale) * days.length}
                across="columns"
                class={classes.printedLines()}
            />
        {/if}
        {#each backdrop as day (day.key)}
            <div
                class={classes.day({ class: day.tint })}
                style:background-image={scheduler.printing ? undefined : lines}
                data-sch-day={day.key}
            >
                {#each day.closed as block (block.left)}
                    <div
                        class={classes.closed()}
                        style:inset-inline-start="{block.left * 100}%"
                        style:width="{block.width * 100}%"
                        data-sch-off-hours
                    ></div>
                {/each}
            </div>
        {/each}
    </div>
{/snippet}

<div
    class={classes.root()}
    data-sch-timeline-grid
    data-sch-gesture={preview?.kind}
    data-sch-refused={refused || undefined}
>
    <div class={classes.surface()} bind:this={surface} {@attach interactions.grid}>
        <ScrollArea
            class={classes.scroll()}
            ui={PRINTED_SCROLL_AREA}
            dir={scheduler.direction}
            bind:viewportRef={viewport}
            orientation="both"
        >
            <div class={classes.content()} style:min-width="{labelWidth + axis.minWidth}px">
                <div class={classes.headerGroup()}>
                    <TimelineHeader
                        {days}
                        {view}
                        {anchor}
                        {scheduler}
                        {scale}
                        {unit}
                        {labelWidth}
                        {todayIndex}
                        {holidays}
                        header={snippets.header}
                    />
                </div>
                <div class={classes.bodyGroup()}>
                    <div
                        class={classes.body()}
                        style:height="{totalHeight}px"
                        role={nested ? 'treegrid' : 'grid'}
                        aria-rowcount={rows.length}
                        onfocusin={keepFocused}
                        data-sch-timeline={unit}
                        data-sch-focus-target
                    >
                        {#if !scheduler.printing}
                            {@render axisDays()}
                        {/if}
                        {#each mounted as rowIndex (rowKey(rows[rowIndex]))}
                            <TimelineRow
                                row={rows[rowIndex]}
                                {rowIndex}
                                content={contents[rowIndex]}
                                busy={busy.get(rowIndex) ?? []}
                                top={offsets[rowIndex]}
                                height={offsets[rowIndex + 1] - offsets[rowIndex]}
                                {labelWidth}
                                {nested}
                                {view}
                                {days}
                                {cells}
                                {scheduler}
                                {snippets}
                                {draggingId}
                                gesture={preview?.kind ?? null}
                                {selectedEventId}
                                {detailPopover}
                                {onToggleResource}
                                {onDeleteEvent}
                                {onOpenEvent}
                                {onSelectEvent}
                                attachEvent={interactions.event}
                                backdrop={scheduler.printing ? axisDays : undefined}
                            />
                        {/each}
                        <div
                            class={classes.overlay()}
                            style:inset-inline-start="{labelWidth}px"
                            role="presentation"
                        >
                            {#if now !== null}
                                <div
                                    class={classes.now()}
                                    style:inset-inline-start="{now * 100}%"
                                    data-sch-now
                                ></div>
                            {/if}
                            {#if ring}
                                <div
                                    class={classes.focusRing()}
                                    style:top="{offsets[focusRow]}px"
                                    style:height="{(offsets[focusRow + 1] ?? 0) -
                                        offsets[focusRow]}px"
                                    style:inset-inline-start="{ring.left * 100}%"
                                    style:width="{ring.width * 100}%"
                                    style:scroll-margin-top="80px"
                                    style:scroll-margin-inline-start="{labelWidth}px"
                                    data-sch-focus
                                ></div>
                            {/if}
                            {#if ghost}
                                <div
                                    class={classes.ghost()}
                                    style:top="{offsets[ghost.rowIndex] +
                                        laneTop(ghost.lane + firstLane(ghost.rowIndex))}px"
                                    style:height="{LANE_HEIGHT}px"
                                    style:inset-inline-start="{ghost.left * 100}%"
                                    style:width="{ghost.width * 100}%"
                                    data-sch-ghost
                                >
                                    <EventChip
                                        event={ghost.event}
                                        color={refused
                                            ? 'error'
                                            : eventColor(ghost.event, scheduler.calendars)}
                                        position={ghost}
                                        showTime={false}
                                        locale={scheduler.locale}
                                        hour12={scheduler.hour12}
                                        class={classes.ghostChip({ refused })}
                                    />
                                </div>
                            {/if}
                        </div>
                    </div>
                </div>
            </div>
        </ScrollArea>
        {#if events.length === 0 && !loading}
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

<script lang="ts">
    import type { ZonedDateTime } from '@internationalized/date'
    import type { TimelineUnit } from '../../../core/layout/timeline-axis.js'
    import { isoDate } from '../../../core/time/day-flags.js'
    import {
        formatDayNumber,
        formatWeekday,
        formatWeekdayCompact,
        formatZoneName
    } from '../../../core/time/format.js'
    import { isoWeek, isoWeekOfRow } from '../../../core/time/week.js'
    import { isSameDay } from '../../../core/time/zone.js'
    import type { SchedulerContext } from '../../../types/context.types.js'
    import type { TimeScale } from '../../../types/layout.types.js'
    import type { Holiday } from '../../../types/range.types.js'
    import type { ViewSnippets } from '../../../types/view.types.js'
    import WeekNumber from '../../shared/WeekNumber.svelte'
    import { hourTicks, printedTickStep } from './timeline-grid.js'
    import { timelineGridVariants } from './timeline-grid.variants.js'

    interface Props {
        days: ZonedDateTime[]
        view: string
        anchor: ZonedDateTime
        scheduler: SchedulerContext
        scale: TimeScale
        unit: TimelineUnit
        labelWidth: number
        todayIndex: number
        holidays: ReadonlyMap<string, Holiday>
        header: ViewSnippets['header']
    }

    let {
        days,
        view,
        anchor,
        scheduler,
        scale,
        unit,
        labelWidth,
        todayIndex,
        holidays,
        header
    }: Props = $props()

    const classes = timelineGridVariants()
    const wholeDays = $derived(unit === 'day')
    const tickStep = $derived(scheduler.printing ? printedTickStep(scale, days.length) : 1)
    const ticks = $derived(
        wholeDays ? [] : hourTicks(scale, scheduler.locale, scheduler.hour12, tickStep)
    )
    const week = $derived((days.length === 1 ? isoWeek(days[0]) : isoWeekOfRow(days[0])).week)
    const cells = $derived(
        days.map((day, dayIndex) => {
            const key = isoDate(day)
            const isToday = dayIndex === todayIndex
            const isAnchor = isSameDay(day, anchor)
            const weekday = wholeDays
                ? formatWeekdayCompact(day, scheduler.locale)
                : formatWeekday(day, scheduler.locale)
            const number = formatDayNumber(day, scheduler.locale)
            const holiday = holidays.get(key)
            const badge = isToday
                ? classes.dayNumberToday()
                : isAnchor
                  ? classes.dayNumberAnchor()
                  : ''
            return { key, day, isToday, isAnchor, weekday, number, holiday, badge }
        })
    )
</script>

<div class={classes.header()} data-sch-pinned-top>
    <div class={classes.corner()} style:width="{labelWidth}px" data-sch-pinned>
        {#if scheduler.weekNumbers && !wholeDays}
            <WeekNumber {week} labels={scheduler.labels} class={classes.weekNumber()} />
        {/if}
        <span class={classes.zoneName()} title={scheduler.timeZone} data-sch-zone>
            {formatZoneName(days[0], scheduler.locale)}
        </span>
    </div>
    <div class={classes.days()} style:grid-template-columns="repeat({days.length}, minmax(0, 1fr))">
        {#each cells as cell (cell.key)}
            <div
                class={classes.dayHeader({ class: cell.holiday ? classes.holiday() : '' })}
                data-sch-day={cell.key}
                data-sch-anchor={cell.isAnchor ? '' : undefined}
                aria-current={cell.isToday ? 'date' : undefined}
            >
                <div
                    class={classes.dayTitle({ class: wholeDays ? classes.dayTitleNarrow() : '' })}
                    style:inset-inline-start="{labelWidth}px"
                >
                    {#if header}
                        {@render header({
                            date: cell.day,
                            view,
                            label: `${cell.weekday} ${cell.number}`,
                            isToday: cell.isToday,
                            isAnchor: cell.isAnchor,
                            holiday: cell.holiday
                        })}
                    {:else}
                        <span class={classes.weekday()}>{cell.weekday}</span>
                        <span class={classes.dayNumber({ class: cell.badge })}>{cell.number}</span>
                        {#if cell.holiday?.title && !wholeDays}
                            <span class={classes.holidayTitle()} data-sch-holiday-title>
                                {cell.holiday.title}
                            </span>
                        {/if}
                    {/if}
                </div>
                {#if ticks.length > 0}
                    <div class={classes.ticks()} aria-hidden="true">
                        {#each ticks as tick (tick.key)}
                            <span
                                class={classes.tick()}
                                style:inset-inline-start="{tick.left * 100}%"
                                ><bdi>{tick.label}</bdi></span
                            >
                        {/each}
                    </div>
                {/if}
            </div>
        {/each}
    </div>
</div>

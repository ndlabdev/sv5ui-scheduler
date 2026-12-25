<script lang="ts" generics="T">
    import type { ZonedDateTime } from '@internationalized/date'
    import { Button } from 'sv5ui'
    import type { ClassNameValue } from 'tailwind-merge'
    import { eventColor } from '../../../core/store/filters.js'
    import { isoDate } from '../../../core/time/day-flags.js'
    import { formatPopoverDay } from '../../../core/time/format.js'
    import type { SchedulerContext } from '../../../types/context.types.js'
    import type { SpanPosition } from '../../../types/layout.types.js'
    import type { EventSnippetProps } from '../../../types/snippet.types.js'
    import type { ViewProps, ViewSnippets } from '../../../types/view.types.js'
    import AnchoredPopover from '../../shared/AnchoredPopover.svelte'
    import EventTrigger from '../../shared/EventTrigger.svelte'
    import EventChip from '../EventChip/EventChip.svelte'
    import EventPopover from '../EventPopover/EventPopover.svelte'
    import { eventOverflowVariants } from './event-overflow.variants.js'

    interface Props {
        day: ZonedDateTime
        count: number
        spans: () => SpanPosition<T>[]
        eventProps: (span: SpanPosition<T>) => EventSnippetProps<T>
        selectedEventId: string | null
        scheduler: SchedulerContext
        snippets: ViewSnippets<T>
        detailPopover: boolean
        onDeleteEvent: ViewProps<T>['onDeleteEvent']
        onOpenEvent: ViewProps<T>['onOpenEvent']
        onSelectEvent: ViewProps<T>['onSelectEvent']
        class?: ClassNameValue
    }

    let {
        day,
        count,
        spans,
        eventProps,
        selectedEventId,
        scheduler,
        snippets,
        detailPopover,
        onDeleteEvent,
        onOpenEvent,
        onSelectEvent,
        class: className
    }: Props = $props()

    const classes = eventOverflowVariants()
    const heading = $derived(formatPopoverDay(day, scheduler.locale))
</script>

<AnchoredPopover
    label={heading}
    side="bottom"
    align="end"
    class={classes.trigger({ class: className })}
    contentClass={classes.panel()}
>
    {#snippet trigger(props)}
        <Button
            {...props}
            variant="ghost"
            color="surface"
            size="xs"
            class={classes.more()}
            data-sch-more={isoDate(day)}
            aria-label={scheduler.labels.more(count)}
        >
            +{count}
        </Button>
    {/snippet}
    {#snippet panel()}
        <p class={classes.title()}>
            {heading}
        </p>
        <div class={classes.list()} data-sch-more-list={isoDate(day)}>
            {#each spans() as span (span.event.id)}
                <EventPopover
                    event={span.event}
                    {scheduler}
                    enabled={detailPopover}
                    detail={snippets.detail}
                    onDelete={onDeleteEvent}
                    onOpen={onOpenEvent}
                    onSelect={onSelectEvent}
                >
                    {#snippet children(details)}
                        {#if snippets.event}
                            <EventTrigger
                                snippet={snippets.event}
                                props={eventProps(span)}
                                trigger={details}
                            />
                        {:else}
                            <EventChip
                                {...details}
                                event={span.event}
                                color={eventColor(span.event, scheduler.calendars)}
                                position={span}
                                variant="solid"
                                size="sm"
                                locale={scheduler.locale}
                                hour12={scheduler.hour12}
                                selected={selectedEventId === span.event.id}
                            />
                        {/if}
                    {/snippet}
                </EventPopover>
            {/each}
        </div>
    {/snippet}
</AnchoredPopover>

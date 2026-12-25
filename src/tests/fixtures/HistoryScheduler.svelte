<script lang="ts">
    import { untrack } from 'svelte'
    import { Scheduler, type SchedulerProps } from '../../lib/index.js'
    import type { EventInput } from '../../lib/types/event.types.js'
    import type { ToolbarSnippetProps } from '../../lib/types/snippet.types.js'

    interface Props extends Omit<SchedulerProps, 'events' | 'date' | 'toolbar'> {
        initial?: EventInput[]
        date?: SchedulerProps['date']
    }

    let { initial, date: initialDate, ...rest }: Props = $props()

    let scheduler = $state<ReturnType<typeof Scheduler>>()
    let events = $state(untrack(() => initial))
    let date = $state(untrack(() => initialDate))

    export const undo = () => scheduler?.undo()
    export const redo = () => scheduler?.redo()

    export function setEvents(next: EventInput[]) {
        events = next
    }

    export function addDays(days: number) {
        date = date?.add({ days })
    }
</script>

{#snippet toolbar({ undo, redo, canUndo, canRedo }: ToolbarSnippetProps)}
    <button type="button" data-probe-undo disabled={!canUndo} onclick={undo}>Undo</button>
    <button type="button" data-probe-redo disabled={!canRedo} onclick={redo}>Redo</button>
{/snippet}

<div style="height: 1400px">
    <Scheduler
        bind:this={scheduler}
        historyLimit={10}
        bind:events
        bind:date
        {...rest}
        {toolbar}
        class="h-full"
    />
</div>

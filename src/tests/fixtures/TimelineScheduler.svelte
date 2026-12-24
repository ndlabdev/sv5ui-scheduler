<script lang="ts">
    import type { SchedulerProps } from '../../lib/components/Scheduler/scheduler.types.js'
    import type { ResourceLabelSnippetProps } from '../../lib/types/snippet.types.js'
    import { Scheduler } from '../../lib/index.js'

    let { ...props }: SchedulerProps = $props()

    let collapsed = $state<string[]>([])

    export function getCollapsed() {
        return $state.snapshot(collapsed)
    }

    export function collapse(ids: string[]) {
        collapsed = ids
    }
</script>

{#snippet label({ resource, depth, expanded, toggle }: ResourceLabelSnippetProps)}
    <button type="button" data-probe-label={resource?.id} onclick={toggle}>
        {resource?.title}:{depth}:{String(expanded)}
    </button>
{/snippet}

<Scheduler {...props} bind:collapsedResources={collapsed} resourceLabel={label} />

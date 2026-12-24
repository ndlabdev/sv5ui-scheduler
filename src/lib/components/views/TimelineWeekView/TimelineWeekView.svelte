<script lang="ts" module>
    import type { ViewProps } from '../../../types/view.types.js'

    export type Props<T = unknown> = ViewProps<T>
</script>

<script lang="ts" generics="T">
    import TimelineGrid from '../TimelineGrid/TimelineGrid.svelte'

    let props: Props<T> = $props()
</script>

<TimelineGrid {...props} unit="slot" />

<script lang="ts">
    interface Props {
        count: number
        across: 'rows' | 'columns'
        class?: string
    }

    let { count, across, class: className }: Props = $props()

    const path = $derived(
        Array.from({ length: Math.max(Math.ceil(count) - 1, 0) }, (_, i) =>
            across === 'rows' ? `M0 ${i + 1}H1` : `M${i + 1} 0V1`
        ).join('')
    )
    const box = $derived(across === 'rows' ? `0 0 1 ${count}` : `0 0 ${count} 1`)
</script>

<svg
    class={className}
    viewBox={box}
    preserveAspectRatio="none"
    aria-hidden="true"
    data-sch-printed-lines
>
    <path d={path} fill="none" vector-effect="non-scaling-stroke" />
</svg>

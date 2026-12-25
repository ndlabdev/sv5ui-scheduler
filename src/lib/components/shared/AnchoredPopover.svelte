<script lang="ts" module>
    import { MediaQuery } from 'svelte/reactivity'

    let narrow: MediaQuery | undefined

    function isNarrow(): boolean {
        narrow ??= new MediaQuery('(max-width: 767px)')
        return narrow.current
    }

    export interface PopoverTrigger {
        'aria-haspopup': 'dialog'
        'aria-expanded': boolean
        onclick: () => void
    }
</script>

<script lang="ts">
    import { Popover } from 'sv5ui'
    import type { Snippet } from 'svelte'

    interface Props {
        label: string
        open?: boolean
        side?: 'top' | 'right' | 'bottom' | 'left'
        align?: 'start' | 'center' | 'end'
        class?: string
        contentClass?: string
        onActivate?: () => void
        trigger: Snippet<[PopoverTrigger]>
        panel: Snippet<[{ close: () => void }]>
    }

    let {
        label,
        open = $bindable(false),
        side = 'bottom',
        align = 'start',
        class: className,
        contentClass,
        onActivate,
        trigger,
        panel
    }: Props = $props()

    let mounted = $state(false)
    const placement = $derived(
        (side === 'left' || side === 'right') && isNarrow() ? 'bottom' : side
    )

    let anchor = $state<HTMLElement | null>(null)
    let contentNode = $state<HTMLElement | null>(null)

    const triggerProps: PopoverTrigger = $derived({
        'aria-haspopup': 'dialog',
        'aria-expanded': open,
        onclick: toggle
    })
    const contentProps = $derived({ customAnchor: anchor, 'aria-label': label })

    function toggle() {
        if (!open) {
            mounted = true
            onActivate?.()
        }
        open = !open
    }

    function close() {
        open = false
    }

    function keepOpenOnAnchor(event: PointerEvent) {
        if (anchor && event.target instanceof Node && anchor.contains(event.target)) {
            event.preventDefault()
        }
    }

    function restoreFocus(event: Event) {
        event.preventDefault()
        const active = document.activeElement
        const focusWasInside = !active || active === document.body || contentNode?.contains(active)
        if (!focusWasInside) return
        anchor?.querySelector<HTMLElement>('button, a[href], [tabindex]')?.focus()
    }
</script>

<div bind:this={anchor} class={className}>
    {@render trigger(triggerProps)}
</div>
{#if mounted}
    <Popover
        bind:open
        bind:ref={contentNode}
        side={placement}
        {align}
        collisionPadding={8}
        ui={{ content: contentClass }}
        onInteractOutside={keepOpenOnAnchor}
        onCloseAutoFocus={restoreFocus}
        {...contentProps}
    >
        {#snippet content()}
            {@render panel({ close })}
        {/snippet}
    </Popover>
{/if}

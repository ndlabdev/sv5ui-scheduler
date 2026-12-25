<script lang="ts">
    import { Button, FormField, Switch } from 'sv5ui'
    import {
        Scheduler,
        type EventInput,
        type Mutation,
        type ToolbarSnippetProps
    } from '$lib/index.js'
    import DemoCard from '../../../demo/DemoCard.svelte'
    import LogPanel from '../../../demo/LogPanel.svelte'
    import PageHeader from '../../../demo/PageHeader.svelte'
    import { EventLog } from '../../../demo/log.svelte.js'
    import { calendars, teamEvents, timeZone } from '../../../demo/data.js'
    import { describeMutation } from '../../../demo/format.js'

    let events = $state<EventInput[]>(teamEvents())
    let refuseUndo = $state(false)
    let last = $state.raw<string | null>(null)
    const log = new EventLog()

    const LOG_COLORS = { user: 'primary', undo: 'warning', redo: 'info' } as const

    async function onMutate(mutation: Mutation) {
        await new Promise((resolve) => setTimeout(resolve, 400))
        if (refuseUndo && mutation.origin === 'undo') {
            log.add('refused', describeMutation(mutation), 'error')
            throw new Error('The server refused the undo')
        }
        if (mutation.origin === 'user') last = mutation.after ? mutation.eventId : null
        log.add(
            `${mutation.origin}, ${mutation.kind}`,
            describeMutation(mutation),
            LOG_COLORS[mutation.origin]
        )
    }

    function changeElsewhere() {
        events = events.map((event) => {
            if (event.id !== last) return event
            const [start, end] = [event.start, event.end]
            if (typeof start === 'string' || typeof end === 'string') return event
            return { ...event, start: start.add({ hours: 1 }), end: end.add({ hours: 1 }) }
        })
        log.add('elsewhere', 'Another user moved the same event by an hour', 'tertiary')
    }

    const code = `<script lang="ts">
    let scheduler = $state<ReturnType<typeof Scheduler>>()
<${'/'}script>

<Scheduler
    bind:this={scheduler}
    bind:events
    historyLimit={50}
    onMutate={async (mutation) => {
        await api.save(mutation)
        if (mutation.origin === 'user') await api.notify(mutation)
    }}
>
    {#snippet toolbarActions({ undo, redo, canUndo, canRedo })}
        <Button icon="lucide:undo-2" aria-label="Undo" disabled={!canUndo} onclick={undo} />
        <Button icon="lucide:redo-2" aria-label="Redo" disabled={!canRedo} onclick={redo} />
    {/snippet}
</Scheduler>`
</script>

{#snippet historyButtons({ undo, redo, canUndo, canRedo }: ToolbarSnippetProps)}
    <Button
        variant="ghost"
        color="surface"
        size="sm"
        square
        icon="lucide:undo-2"
        aria-label="Undo"
        disabled={!canUndo}
        onclick={undo}
    />
    <Button
        variant="ghost"
        color="surface"
        size="sm"
        square
        icon="lucide:redo-2"
        aria-label="Redo"
        disabled={!canRedo}
        onclick={redo}
    />
{/snippet}

<div class="mx-auto max-w-[1600px] space-y-10 px-4 py-8 sm:px-6 lg:px-8">
    <PageHeader
        icon="lucide:undo-2"
        badge="Data"
        title="Undo and redo"
        description="Every change the user makes can be taken back. An undo is a new change: it is saved like any other, puts back only what the change touched, and is left out when somebody else changed the same thing since."
    />

    <DemoCard
        title="Take it back"
        description="Move, resize or delete an event, then use the arrows in the toolbar, or Ctrl or Cmd + Z in the grid. Hold Shift to redo."
        {code}
        height="h-[720px]"
    >
        {#snippet controls()}
            <FormField label="Server">
                <Switch bind:checked={refuseUndo} label="Refuse every undo" />
            </FormField>
            <Button
                variant="outline"
                color="surface"
                icon="lucide:users"
                label="Change the last event elsewhere"
                disabled={last === null}
                onclick={changeElsewhere}
            />
        {/snippet}
        {#snippet aside()}
            <LogPanel {log} title="Server log" />
        {/snippet}
        <Scheduler
            creatable={false}
            bind:events
            {timeZone}
            {calendars}
            {onMutate}
            historyLimit={50}
            toolbarActions={historyButtons}
            class="h-full"
        />
    </DemoCard>
</div>

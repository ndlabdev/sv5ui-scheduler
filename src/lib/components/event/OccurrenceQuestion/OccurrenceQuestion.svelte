<script lang="ts">
    import { Button, Modal, RadioGroup } from 'sv5ui'
    import type { SchedulerContext } from '../../../types/context.types.js'
    import type { OccurrenceScope } from '../../../types/occurrence.types.js'
    import { occurrenceQuestionVariants } from './occurrence-question.variants.js'

    interface Props {
        open: boolean
        deletes: boolean
        eventTitle: string
        scopes: readonly OccurrenceScope[]
        scheduler: SchedulerContext
        onAnswer: (scope: OccurrenceScope) => void
        onCancel: () => void
        onClosed: () => void
    }

    let { open, deletes, eventTitle, scopes, scheduler, onAnswer, onCancel, onClosed }: Props =
        $props()

    const classes = occurrenceQuestionVariants()
    const labels = $derived(scheduler.labels.recurring)
    const items = $derived(scopes.map((scope) => ({ value: scope, label: labels[scope] })))
    let chosen = $state<string>()
    const scope = $derived(scopes.find((item) => item === chosen) ?? scopes[0])

    function setOpen(value: boolean) {
        if (!value) onCancel()
    }

    function settle(isOpen: boolean) {
        if (isOpen) return
        chosen = undefined
        onClosed()
    }
</script>

<Modal
    bind:open={() => open, setOpen}
    onOpenChangeComplete={settle}
    size="sm"
    title={deletes ? labels.deleteTitle : labels.editTitle}
    description={eventTitle}
    portal={false}
    preventScroll={false}
    close={false}
    onCloseAutoFocus={(event) => event.preventDefault()}
    ui={{
        overlay: classes.overlay(),
        content: classes.content(),
        footer: classes.footer()
    }}
>
    {#snippet body()}
        <div data-sch-occurrence-question>
            <RadioGroup
                bind:value={() => scope, (value) => (chosen = value)}
                {items}
                aria-label={deletes ? labels.deleteTitle : labels.editTitle}
            />
        </div>
    {/snippet}
    {#snippet footer()}
        <Button variant="ghost" color="surface" label={labels.cancel} onclick={onCancel} />
        <Button
            color={deletes ? 'error' : 'primary'}
            label={deletes ? labels.delete : labels.save}
            onclick={() => onAnswer(scope)}
        />
    {/snippet}
</Modal>

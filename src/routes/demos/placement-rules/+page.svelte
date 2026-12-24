<script lang="ts">
    import { FormField, Switch } from 'sv5ui'
    import {
        Scheduler,
        type BusinessHours,
        type DragSourceData,
        type EventInput,
        type Placement
    } from '$lib/index.js'
    import DemoCard from '../../../demo/DemoCard.svelte'
    import PageHeader from '../../../demo/PageHeader.svelte'
    import { calendars, timeAt, timeZone } from '../../../demo/data.js'

    let events = $state<EventInput[]>([
        {
            id: 'fitting',
            title: 'Fitting',
            calendarId: 'work',
            start: timeAt(0, '09:30'),
            end: timeAt(0, '11:00')
        },
        {
            id: 'consultation',
            title: 'Consultation',
            calendarId: 'team',
            start: timeAt(1, '13:00'),
            end: timeAt(1, '14:30')
        },
        {
            id: 'follow-up',
            title: 'Follow-up',
            calendarId: 'personal',
            start: timeAt(2, '10:00'),
            end: timeAt(2, '11:00')
        },
        {
            id: 'inspection',
            title: 'Inspection',
            calendarId: 'travel',
            start: timeAt(3, '14:00'),
            end: timeAt(3, '16:00')
        },
        {
            id: 'break',
            title: 'Lunch break',
            background: true,
            start: timeAt(2, '12:00'),
            end: timeAt(2, '13:00')
        }
    ])

    let refuseOverlap = $state(true)
    let withinBusinessHours = $state(true)
    let keepBreaks = $state(true)

    const businessHours: BusinessHours = { start: '09:00', end: '18:00', days: [1, 2, 3, 4, 5] }
    const requests: DragSourceData[] = [
        { title: 'New request', calendarId: 'learning', durationMinutes: 60 },
        { title: 'Long request', calendarId: 'birthdays', durationMinutes: 180 }
    ]

    function outsideLunch({ start, end, allDay }: Placement) {
        if (allDay) return true
        const noon = start.set({ hour: 12, minute: 0 })
        return end.compare(noon) <= 0 || start.compare(noon.add({ hours: 1 })) >= 0
    }

    const code = $derived(
        [
            '<Scheduler',
            '    bind:events',
            "    businessHours={{ start: '09:00', end: '18:00', days: [1, 2, 3, 4, 5] }}",
            ...(refuseOverlap ? ['    allowOverlap={false}'] : []),
            ...(withinBusinessHours ? ['    withinBusinessHours'] : []),
            ...(keepBreaks ? ['    canPlace={outsideLunch}'] : []),
            '/>'
        ].join('\n')
    )
</script>

<div class="mx-auto max-w-[1600px] space-y-10 px-4 py-8 sm:px-6 lg:px-8">
    <PageHeader
        icon="lucide:shield-check"
        badge="Interaction"
        title="Placement rules"
        description="Refuse a place while the event is still in the user's hand: no overlaps, no time outside business hours, or any rule of your own."
    />

    <DemoCard
        title="Appointments"
        description="Drag an appointment over another one, past closing time or over noon. It turns to the error colour, and dropping it there changes nothing. The same rules answer the keyboard: press M on an appointment and use the arrow keys."
        {code}
        height="h-[760px]"
    >
        {#snippet controls()}
            <FormField label="No overlaps">
                <Switch bind:checked={refuseOverlap} />
            </FormField>
            <FormField label="Business hours only">
                <Switch bind:checked={withinBusinessHours} />
            </FormField>
            <FormField label="Keep noon to one free">
                <Switch bind:checked={keepBreaks} />
            </FormField>
        {/snippet}
        <Scheduler
            creatable={false}
            bind:events
            {timeZone}
            {calendars}
            {businessHours}
            {withinBusinessHours}
            allowOverlap={!refuseOverlap}
            canPlace={keepBreaks ? outsideLunch : undefined}
            sidebar
            dragSources={requests}
            class="h-full"
        />
    </DemoCard>
</div>

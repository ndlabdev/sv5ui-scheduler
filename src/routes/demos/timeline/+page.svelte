<script lang="ts">
    import { Avatar, Button, FormField, Select, Switch } from 'sv5ui'
    import {
        Scheduler,
        type EventInput,
        type ResourceLabelSnippetProps,
        type SchedulerResource
    } from '$lib/index.js'
    import DemoCard from '../../../demo/DemoCard.svelte'
    import PageHeader from '../../../demo/PageHeader.svelte'
    import { calendars, timeAt, timeZone, todayOffset } from '../../../demo/data.js'

    const rooms: SchedulerResource[] = [
        { id: 'ground', title: 'Ground floor', order: 1 },
        { id: 'aster', title: 'Aster', parentId: 'ground' },
        { id: 'birch', title: 'Birch', parentId: 'ground' },
        { id: 'clover', title: 'Clover', parentId: 'ground' },
        { id: 'first', title: 'First floor', order: 2 },
        { id: 'dahlia', title: 'Dahlia', parentId: 'first' },
        { id: 'elder', title: 'Elder', parentId: 'first' },
        { id: 'fern', title: 'Fern', parentId: 'first' }
    ]
    const places = rooms.filter(({ parentId }) => parentId)
    const topics = ['Planning', 'Interview', 'Workshop', 'Customer demo', 'Review', 'Training']
    const hours = ['08:00', '09:30', '11:00', '13:00', '14:30', '16:00']
    const ends = ['09:30', '11:30', '12:30', '14:00', '16:30', '17:30']

    let bookings = $state<EventInput[]>([
        ...places.flatMap(({ id }, room) =>
            [0, 1, 2, 3, 4].map((day) => {
                const pick = (room * 2 + day) % topics.length
                return {
                    id: `${id}-${day}`,
                    title: topics[pick],
                    calendarId: calendars[pick % calendars.length].id,
                    resourceId: id,
                    start: timeAt(day, hours[pick]),
                    end: timeAt(day, ends[pick])
                }
            })
        ),
        {
            id: 'handover',
            title: 'Handover',
            calendarId: 'personal',
            resourceId: 'aster',
            start: timeAt(todayOffset, '08:30'),
            end: timeAt(todayOffset, '10:30')
        },
        {
            id: 'repair',
            title: 'Projector repair',
            calendarId: 'birthdays',
            resourceId: 'elder',
            allDay: true,
            start: timeAt(todayOffset, '00:00'),
            end: timeAt(todayOffset + 2, '00:00')
        }
    ])

    const crew: SchedulerResource[] = Array.from({ length: 200 }, (_, index) => ({
        id: `crew-${index}`,
        title: `Technician ${index + 1}`
    }))
    let visits = $state<EventInput[]>(
        Array.from({ length: 2000 }, (_, index) => {
            const day = -24 + ((index * 7 + Math.floor(index / crew.length) * 5) % 36)
            const length = index % 4
            return {
                id: `visit-${index}`,
                title: length > 1 ? 'Installation' : 'Service visit',
                calendarId: calendars[index % calendars.length].id,
                resourceId: `crew-${(index * 37) % crew.length}`,
                start: timeAt(day, '08:00'),
                end: timeAt(day + length, length === 0 ? '12:00' : '17:00')
            }
        })
    )

    const views = [
        { value: 'timeline-day', label: 'Day' },
        { value: 'timeline-week', label: 'Week' },
        { value: 'timeline-month', label: 'Month' }
    ]
    const steps = [
        { value: '30', label: '30 minutes' },
        { value: '60', label: '1 hour' },
        { value: '240', label: '4 hours' }
    ]
    let view = $state('timeline-week')
    let step = $state('60')
    let workingHours = $state(false)
    let collapsed = $state<string[]>([])

    const code = $derived(
        [
            '<Scheduler',
            '    bind:events',
            `    view="${view}"`,
            '    {resources}',
            '    bind:collapsedResources',
            ...(step === '60' ? [] : [`    timelineSlotMinutes={${step}}`]),
            ...(workingHours ? ['    dayStartHour={8}', '    dayEndHour={18}'] : []),
            '/>'
        ].join('\n')
    )
    const labelCode = `{#snippet resourceLabel({ resource, depth, expanded, toggle })}
    <Avatar alt={resource?.title} size="xs" />
    {resource?.title}
{/snippet}`
</script>

{#snippet person({ resource }: ResourceLabelSnippetProps)}
    <Avatar alt={resource?.title} size="xs" />
    <span class="ms-1 truncate text-xs font-medium">{resource?.title}</span>
{/snippet}

<div class="mx-auto max-w-[1600px] space-y-10 px-4 py-8 sm:px-6 lg:px-8">
    <PageHeader
        icon="lucide:gantt-chart"
        badge="Views"
        title="Timeline"
        description="Time runs sideways and every resource has a row. Drag an event along its row to change its time, or to another row to hand it over."
    />

    <DemoCard
        title="Rooms by floor"
        description="A row grows with the events that share its time. Collapse a floor and its row shows when any of its rooms is busy."
        {code}
        height="h-[620px]"
    >
        {#snippet controls()}
            <FormField label="View">
                <Select items={views} bind:value={view} />
            </FormField>
            <FormField label="Slot">
                <Select items={steps} bind:value={step} />
            </FormField>
            <FormField label="Working hours only">
                <Switch bind:checked={workingHours} />
            </FormField>
            <Button
                variant="outline"
                color="surface"
                onclick={() => (collapsed = collapsed.length > 0 ? [] : ['ground', 'first'])}
            >
                {collapsed.length > 0 ? 'Expand all' : 'Collapse all'}
            </Button>
        {/snippet}
        <Scheduler
            creatable={false}
            bind:view
            bind:events={bookings}
            bind:collapsedResources={collapsed}
            resources={rooms}
            timelineSlotMinutes={Number(step)}
            dayStartHour={workingHours ? 8 : 0}
            dayEndHour={workingHours ? 18 : 24}
            {timeZone}
            {calendars}
            class="h-full"
        />
    </DemoCard>

    <DemoCard
        title="200 people, 2000 visits"
        description="Only the rows near the visible area are in the page, so the size of the team does not slow it down. An event held at an edge scrolls the timeline along."
        code={labelCode}
        height="h-[640px]"
    >
        <Scheduler
            creatable={false}
            view="timeline-month"
            bind:events={visits}
            resources={crew}
            resourceLabel={person}
            {timeZone}
            {calendars}
            class="h-full"
        />
    </DemoCard>
</div>

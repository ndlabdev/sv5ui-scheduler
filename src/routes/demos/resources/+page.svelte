<script lang="ts">
    import { Avatar, FormField, Switch } from 'sv5ui'
    import {
        Scheduler,
        type EventInput,
        type ResourceHeaderSnippetProps,
        type SchedulerResource
    } from '$lib/index.js'
    import DemoCard from '../../../demo/DemoCard.svelte'
    import PageHeader from '../../../demo/PageHeader.svelte'
    import { calendars, timeAt, timeZone, todayOffset } from '../../../demo/data.js'

    const rooms: SchedulerResource[] = [
        { id: 'ground', title: 'Ground floor', order: 1 },
        { id: 'aster', title: 'Aster', parentId: 'ground' },
        { id: 'birch', title: 'Birch', parentId: 'ground' },
        { id: 'first', title: 'First floor', order: 2 },
        { id: 'cedar', title: 'Cedar', parentId: 'first' },
        { id: 'dahlia', title: 'Dahlia', parentId: 'first' }
    ]
    const people: SchedulerResource[] = [
        'Ada Cole',
        'Ben Ito',
        'Chloe Park',
        'Dan Reyes',
        'Elif Kaya',
        'Finn Moss',
        'Gia Romano',
        'Hugo Lind',
        'Ines Duarte',
        'Jon Berg'
    ].map((title) => ({ id: title, title }))

    let bookings = $state<EventInput[]>([
        {
            id: 'planning',
            title: 'Planning',
            calendarId: 'work',
            resourceId: 'aster',
            start: timeAt(todayOffset, '09:00'),
            end: timeAt(todayOffset, '10:30')
        },
        {
            id: 'interview',
            title: 'Interview',
            calendarId: 'team',
            resourceId: 'birch',
            start: timeAt(todayOffset, '09:30'),
            end: timeAt(todayOffset, '10:30')
        },
        {
            id: 'workshop',
            title: 'Workshop',
            calendarId: 'learning',
            resourceId: 'cedar',
            start: timeAt(todayOffset, '10:00'),
            end: timeAt(todayOffset, '12:30')
        },
        {
            id: 'demo',
            title: 'Customer demo',
            calendarId: 'travel',
            resourceId: 'aster',
            start: timeAt(todayOffset, '13:00'),
            end: timeAt(todayOffset, '14:00')
        },
        {
            id: 'call',
            title: 'Call without a room',
            calendarId: 'personal',
            start: timeAt(todayOffset, '11:00'),
            end: timeAt(todayOffset, '12:00')
        },
        {
            id: 'repair',
            title: 'Projector repair',
            calendarId: 'birthdays',
            resourceId: 'dahlia',
            allDay: true,
            start: timeAt(todayOffset, '00:00'),
            end: timeAt(todayOffset + 1, '00:00')
        }
    ])
    let shifts = $state<EventInput[]>(
        people.map(({ id }, index) => ({
            id: `shift-${index}`,
            title: index % 3 === 0 ? 'Front desk' : 'Appointments',
            calendarId: calendars[index % calendars.length].id,
            resourceId: id,
            start: timeAt(todayOffset, index % 2 === 0 ? '08:30' : '10:00'),
            end: timeAt(todayOffset, index % 2 === 0 ? '12:00' : '14:30')
        }))
    )

    let unassigned = $state(true)
    let refuseOverlap = $state(true)

    const code = $derived(
        [
            '<Scheduler',
            '    bind:events',
            '    view="resource-day"',
            '    resources={[',
            "        { id: 'ground', title: 'Ground floor', order: 1 },",
            "        { id: 'aster', title: 'Aster', parentId: 'ground' },",
            "        { id: 'birch', title: 'Birch', parentId: 'ground' }",
            '    ]}',
            ...(unassigned ? [] : ['    unassigned={false}']),
            ...(refuseOverlap ? ['    allowOverlap={false}'] : []),
            '/>'
        ].join('\n')
    )
    const headerCode = `{#snippet resourceHeader({ resource })}
    <Avatar alt={resource?.title} size="sm" />
    {resource?.title}
{/snippet}`
</script>

{#snippet person({ resource }: ResourceHeaderSnippetProps)}
    <Avatar alt={resource?.title} size="sm" />
    <span class="mt-1 max-w-full truncate text-xs font-medium">{resource?.title}</span>
{/snippet}

<div class="mx-auto max-w-[1600px] space-y-10 px-4 py-8 sm:px-6 lg:px-8">
    <PageHeader
        icon="lucide:columns-3"
        badge="Views"
        title="Resources"
        description="One column per room, person or machine. Drag an event to another column to hand it over; the change reaches onMutate as resourceId."
    />

    <DemoCard
        title="Rooms"
        description="The rooms are grouped by floor. The call belongs to no room, so it waits in a column of its own until it is dragged into one."
        {code}
        height="h-[760px]"
    >
        {#snippet controls()}
            <FormField label="Unassigned column">
                <Switch bind:checked={unassigned} />
            </FormField>
            <FormField label="No double booking">
                <Switch bind:checked={refuseOverlap} />
            </FormField>
        {/snippet}
        <Scheduler
            creatable={false}
            view="resource-day"
            bind:events={bookings}
            resources={rooms}
            {unassigned}
            {timeZone}
            {calendars}
            allowOverlap={!refuseOverlap}
            class="h-full"
        />
    </DemoCard>

    <DemoCard
        title="People"
        description="Columns keep a minimum width and scroll sideways. The hours, the headers and the all-day row stay in place, and an event held at the edge scrolls the grid along."
        code={headerCode}
        height="h-[640px]"
    >
        <Scheduler
            creatable={false}
            view="resource-day"
            bind:events={shifts}
            resources={people}
            resourceHeader={person}
            {timeZone}
            {calendars}
            class="h-full"
        />
    </DemoCard>
</div>

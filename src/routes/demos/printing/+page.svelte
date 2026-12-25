<script lang="ts">
    import { Button, FormField, Select } from 'sv5ui'
    import { Scheduler, type EventInput, type SchedulerResource } from '$lib/index.js'
    import CodeBlock from '../../../demo/CodeBlock.svelte'
    import PageHeader from '../../../demo/PageHeader.svelte'
    import { calendars, teamEvents, timeAt, timeZone } from '../../../demo/data.js'

    const names = ['Aster', 'Birch', 'Clover', 'Dahlia', 'Elder', 'Fern', 'Ginkgo', 'Hazel']
    const resources: SchedulerResource[] = [1, 2, 3].flatMap((floor) =>
        names.map((name) => ({ id: `${name}-${floor}`, title: `${name} ${floor}` }))
    )
    const topics = ['Interview', 'Customer demo', 'Training', 'Budget', 'Hiring sync', 'Support']

    let events = $state<EventInput[]>([
        ...teamEvents().map((event, index) => ({
            ...event,
            resourceId: resources[index % resources.length].id
        })),
        ...topics.map((title, index) => ({
            id: `busy-${index}`,
            title,
            calendarId: calendars[index % calendars.length].id,
            resourceId: resources[index * 4].id,
            start: timeAt(2, `${String(8 + index).padStart(2, '0')}:00`),
            end: timeAt(2, `${String(9 + index).padStart(2, '0')}:00`)
        }))
    ])
    let view = $state('week')
    let hours = $state('work')

    const viewItems = [
        { label: 'Month', value: 'month' },
        { label: 'Week', value: 'week' },
        { label: 'Day', value: 'day' },
        { label: 'Day by resource', value: 'resource-day' },
        { label: 'Year', value: 'year' },
        { label: 'Agenda', value: 'agenda' },
        { label: 'Timeline, day', value: 'timeline-day' },
        { label: 'Timeline, week', value: 'timeline-week' },
        { label: 'Timeline, month', value: 'timeline-month' }
    ]
    const hourItems = [
        { label: '7 AM to 8 PM', value: 'work' },
        { label: 'The whole day', value: 'all' }
    ]

    const code = `<Scheduler view="week" dayStartHour={7} dayEndHour={20} bind:events />

<Button label="Print" onclick={() => window.print()} />

<style>
    @page {
        size: landscape;
        margin: 10mm;
    }
</style>`
</script>

<div
    class="mx-auto max-w-[1600px] space-y-8 px-4 py-8 sm:px-6 lg:px-8 print:m-0 print:max-w-none print:space-y-0 print:p-0"
>
    <div class="space-y-6 print:hidden">
        <PageHeader
            icon="lucide:printer"
            badge="Customization"
            title="Printing"
            description="Print the page as it is. The view grows to its whole range, prints in light colours with its title, and leaves the controls on the screen. Rows and events are not cut by the end of a page."
        />
        <div class="flex flex-wrap items-end gap-6">
            <FormField label="View" class="w-56">
                <Select items={viewItems} bind:value={view} />
            </FormField>
            <FormField label="Hours" class="w-48">
                <Select items={hourItems} bind:value={hours} />
            </FormField>
            <Button label="Print" icon="lucide:printer" onclick={() => window.print()} />
        </div>
    </div>
    <div
        class="h-[680px] overflow-hidden rounded-xl border border-outline-variant/60 print:h-auto print:overflow-visible print:rounded-none print:border-0"
    >
        <Scheduler
            creatable={false}
            bind:events
            bind:view
            {resources}
            {timeZone}
            {calendars}
            dayStartHour={hours === 'work' ? 7 : 0}
            dayEndHour={hours === 'work' ? 20 : 24}
            sidebar
            class="h-full"
        />
    </div>
    <div class="overflow-hidden rounded-xl border border-outline-variant/60 print:hidden">
        <CodeBlock {code} />
    </div>
</div>

<style>
    @page {
        size: landscape;
        margin: 10mm;
    }
</style>

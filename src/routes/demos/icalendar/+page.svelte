<script lang="ts">
    import { Alert, Badge, Button, Card, FileUpload } from 'sv5ui'
    import { Scheduler, type EventInput } from '$lib/index.js'
    import {
        parseICalendar,
        toICalendar,
        type ICalendarSource,
        type ParsedICalendar
    } from '$lib/ical/index.js'
    import DemoCard from '../../../demo/DemoCard.svelte'
    import PageHeader from '../../../demo/PageHeader.svelte'
    import { calendars, dayAt, teamEvents, timeZone } from '../../../demo/data.js'

    const MAX_FILE_SIZE = 5 * 1024 * 1024
    const reasons = {
        invalid: 'cannot be read',
        unsupported: 'uses something the scheduler has no field for',
        cancelled: 'is cancelled',
        end: 'has no end, so it lasts 30 minutes',
        id: 'has no id, so one was made',
        'time-zone': 'names an unknown time zone, so yours was used',
        'occurrence-length': 'has an extra date of another length'
    }

    let events = $state.raw<EventInput<ICalendarSource>[]>(
        teamEvents().map((event) => ({ ...event, data: undefined }))
    )
    let result = $state.raw<ParsedICalendar<ICalendarSource> | null>(null)
    let refused = $state(false)

    const notes = $derived(
        [...(result?.skipped ?? []), ...(result?.adjusted ?? [])].sort((a, b) => a.line - b.line)
    )

    function calendarOf({ categories }: ICalendarSource): string {
        const names = categories.map((name) => name.toLowerCase())
        return calendars.find(({ title }) => names.includes(title.toLowerCase()))?.id ?? 'personal'
    }

    function importText(text: string) {
        result = parseICalendar<ICalendarSource>(text, {
            timeZone,
            map: (source) => ({ calendarId: calendarOf(source), data: source })
        })
        const imported = new Set(result.events.map(({ id }) => id))
        events = [...events.filter(({ id }) => !imported.has(id)), ...result.events]
    }

    async function importFiles(files: File[]) {
        refused = false
        for (const file of files) importText(await file.text())
    }

    function exportFile() {
        const text = toICalendar(events, {
            name: 'Team calendar',
            timeZone,
            map: ({ calendarId, data }) => ({
                description: data?.description,
                location: data?.location,
                categories: calendars
                    .filter(({ id }) => id === calendarId)
                    .map(({ title }) => title)
            })
        })
        const url = URL.createObjectURL(new Blob([text], { type: 'text/calendar' }))
        const link = Object.assign(document.createElement('a'), {
            href: url,
            download: 'team-calendar.ics'
        })
        link.click()
        URL.revokeObjectURL(url)
    }

    function sampleFile(): string {
        const day = (offset: number) => dayAt(offset).replaceAll('-', '')
        const lines = [
            ['UID:sample-review', 'SUMMARY:Review with the Tokyo office', 'CATEGORIES:Work'],
            ['UID:sample-review', 'SUMMARY:Review (moved to Thursday)', 'CATEGORIES:Work'],
            ['UID:sample-trip', 'SUMMARY:Trade fair', 'CATEGORIES:Travel'],
            ['UID:sample-call', 'SUMMARY:Call without an end'],
            ['UID:sample-backup', 'SUMMARY:Hourly backup'],
            ['UID:sample-broken', 'SUMMARY:Broken event']
        ]
        const times = [
            [`DTSTART:${day(-10)}T080000Z`, 'DURATION:PT1H', 'RRULE:FREQ=WEEKLY'],
            [
                `RECURRENCE-ID:${day(4)}T080000Z`,
                `DTSTART:${day(3)}T060000Z`,
                `DTEND:${day(3)}T070000Z`
            ],
            [`DTSTART;VALUE=DATE:${day(1)}`, `DTEND;VALUE=DATE:${day(3)}`],
            [`DTSTART:${day(2)}T160000`],
            [`DTSTART:${day(2)}T160000`, 'DURATION:PT5M', 'RRULE:FREQ=HOURLY'],
            ['DTSTART:20260230T090000']
        ]
        return [
            'BEGIN:VCALENDAR',
            'VERSION:2.0',
            ...lines.flatMap((text, index) => [
                'BEGIN:VEVENT',
                ...text,
                ...times[index],
                'END:VEVENT'
            ]),
            'END:VCALENDAR'
        ].join('\r\n')
    }

    const code = `import { parseICalendar, toICalendar } from '@sv5ui/scheduler/ical'

const { events, skipped, adjusted } = parseICalendar(await file.text(), {
    timeZone: 'Europe/London',
    map: ({ categories }) => ({ calendarId: categories[0] })
})

const text = toICalendar(events, {
    name: 'Team calendar',
    timeZone: 'Europe/London'
})`
</script>

<div class="mx-auto max-w-[1600px] space-y-10 px-4 py-8 sm:px-6 lg:px-8">
    <PageHeader
        icon="lucide:calendar-sync"
        badge="Data"
        title="Import and export"
        description="Read the .ics files of other calendars and write your own, with recurring events, their exceptions and time zones."
    />

    <DemoCard
        title="iCalendar files"
        description="Drop a file, or load the sample. Export writes everything in this calendar, ready to be opened elsewhere or dropped here again."
        {code}
        height="h-[760px]"
    >
        {#snippet controls()}
            <Button
                label="Load the sample"
                icon="lucide:file-input"
                variant="outline"
                onclick={() => importText(sampleFile())}
            />
            <Button label="Export" icon="lucide:download" onclick={exportFile} />
        {/snippet}
        {#snippet aside()}
            <Card variant="soft" class="h-full overflow-y-auto">
                <div class="space-y-4">
                    <FileUpload
                        accept=".ics,text/calendar"
                        maxSize={MAX_FILE_SIZE}
                        icon="lucide:calendar-plus"
                        label="Drop an .ics file"
                        description="Up to 5 MB. It stays in this page."
                        onValueChange={importFiles}
                        onReject={() => (refused = true)}
                    />
                    {#if refused}
                        <Alert
                            color="error"
                            variant="soft"
                            title="Only .ics files of up to 5 MB can be read."
                        />
                    {/if}
                    {#if result}
                        <p class="text-sm text-on-surface" role="status">
                            {result.events.length} read, {result.skipped.length} left out
                        </p>
                        <ul class="space-y-3">
                            {#each notes as note, index (index)}
                                <li class="space-y-1 text-sm">
                                    <Badge label="Line {note.line}" variant="soft" size="sm" />
                                    <p class="text-on-surface">
                                        {note.title ?? 'An event'}
                                        {reasons[note.reason]}
                                    </p>
                                    {#if note.detail}
                                        <code
                                            class="block font-mono text-[11px] break-all text-on-surface-variant"
                                        >
                                            {note.detail}
                                        </code>
                                    {/if}
                                </li>
                            {/each}
                        </ul>
                    {/if}
                </div>
            </Card>
        {/snippet}
        <Scheduler creatable={false} bind:events {timeZone} {calendars} class="h-full" />
    </DemoCard>
</div>

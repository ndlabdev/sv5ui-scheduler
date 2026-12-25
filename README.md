<h1 align="center">@sv5ui/scheduler</h1>

<p align="center">
  <strong>The scheduler and calendar component for Svelte 5.</strong><br/>
  Month, week, day, year, agenda and resource timeline views, drag and drop, recurring events and an optimistic save pipeline, built on <a href="https://github.com/ndlabdev/sv5ui">sv5ui</a> and Tailwind CSS 4.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Svelte-5-ff3e00?style=flat-square&logo=svelte&logoColor=white" alt="Svelte 5" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-4-06b6d4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS 4" />
  <img src="https://img.shields.io/badge/TypeScript-strict-3178c6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <a href="https://www.npmjs.com/package/@sv5ui/scheduler"><img src="https://img.shields.io/npm/v/@sv5ui/scheduler?style=flat-square&colorA=18181b&colorB=ff3e00" alt="npm version" /></a>
  <a href="https://ko-fi.com/ndlabdev"><img src="https://img.shields.io/badge/Ko--fi-donate-ff3e00?style=flat-square&colorA=18181b&logo=kofi&logoColor=white" alt="donate on Ko-fi" /></a>
</p>

<p align="center">
  <a href="CONTRIBUTING.md"><strong>Contributing</strong></a> &middot;
  <a href="CHANGELOG.md"><strong>Changelog</strong></a> &middot;
  <a href="SECURITY.md"><strong>Security</strong></a>
</p>

---

Bind an array of events and you have a working calendar. Every change the user makes is written back into that array; pass one async function to persist it and the scheduler handles queueing, rollback and conflicts.

```svelte
<script lang="ts">
    import { Scheduler, type EventInput } from '@sv5ui/scheduler'

    let events = $state<EventInput[]>([
        { id: 'standup', title: 'Standup', start: '2026-09-14T09:00', end: '2026-09-14T09:15' },
        {
            id: 'offsite',
            title: 'Team offsite',
            start: '2026-09-17',
            end: '2026-09-19',
            allDay: true
        }
    ])
</script>

<Scheduler bind:events view="week" timeZone="Europe/London" onMutate={api.save} height="80dvh" />
```

## Quick start

```sh
pnpm add @sv5ui/scheduler sv5ui
```

In the stylesheet your app already imports:

```css
@import 'sv5ui/theme.css';
@import '@sv5ui/scheduler/theme.css';
```

The second line lets Tailwind see the classes inside the package; it needs Tailwind imported by the same stylesheet, which `sv5ui/theme.css` does. Add `<ThemeMode />` from `sv5ui` to your root layout for dark mode, as sv5ui describes.

```svelte
<div class="flex h-dvh flex-col">
    <header>Your app header</header>
    <Scheduler bind:events class="min-h-0 flex-1" />
</div>
```

The scheduler fills the height its layout gives it and scrolls inside. Without a bounded height it grows with its content; `height={640}` or `height="70dvh"` fixes it.

## What you get

- **One source of truth.** `events` is a plain bindable array. Push into it and the calendar updates; drag a chip and the array updates.
- **Saving is one function.** `onMutate` receives every change. The UI updates first; a failed save slides back, and you decide who wins a conflict.
- **Correct time.** Every date is a `ZonedDateTime`. Events land on the right instant in any time zone and keep their length across DST changes.
- **Accessible.** One tab stop per grid, keyboard for every action, every change announced, right to left layouts.
- **Works on a phone.** Below `compactBreakpoint` (640px of scheduler width) the toolbar fits one row, the week shows `compactDays` days (3), details open in a slide-over and month cells drop secondary detail. `compactBreakpoint={0}` keeps the desktop layout everywhere.
- **Extensible.** Views, layouts, interactions and store middleware are registered per instance through the interfaces the built-in features use.

## Events

| Field           | Type                                                                                                 | Notes                                                                                                                      |
| --------------- | ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `id`            | `string`                                                                                             | Unique and stable                                                                                                          |
| `title`         | `string`                                                                                             |                                                                                                                            |
| `start`, `end`  | `string` or `ZonedDateTime`                                                                          | Naive ISO strings are read in `timeZone`, `Z` or an offset are instants, date-only strings are all-day. `end` is exclusive |
| `allDay`        | `boolean`                                                                                            | Shown in the all-day row and month cells                                                                                   |
| `calendarId`    | `string`                                                                                             | Groups the event under one of `calendars`                                                                                  |
| `resourceId`    | `string`                                                                                             | The room, person or machine the event belongs to. See [Resources](#resources)                                              |
| `color`         | `'primary'`, `'secondary'`, `'tertiary'`, `'success'`, `'warning'`, `'error'`, `'info'`, `'surface'` | Overrides the calendar colour                                                                                              |
| `background`    | `boolean`                                                                                            | Drawn behind other events, never editable                                                                                  |
| `editable`      | `boolean`                                                                                            | `false` locks this event                                                                                                   |
| `recurrence`    | `RecurrenceRuleInput`                                                                                | See [Recurring events](#recurring-events)                                                                                  |
| `originalStart` | `string` or `ZonedDateTime`                                                                          | With `seriesId`, replaces one occurrence. See [Changing one occurrence](#changing-one-occurrence)                          |
| `data`          | `T`                                                                                                  | Your own payload, typed through `EventInput<T>`, handed to every snippet                                                   |

A change to any field, `recurrence` included, reaches the calendar. `data` is compared by reference, so assign a new object rather than editing it in place. Events the scheduler hands back carry `ZonedDateTime` values: send `event.start.toAbsoluteString()` to an API that stores UTC.

### Recurring events

`recurrence` follows the grammar of RFC 5545 for daily and longer frequencies, and series are expanded for the visible range only:

```ts
// Tuesdays and Thursdays, six times
{ freq: 'weekly', byDay: [2, 4], count: 6 }

// The second Tuesday of every month
{ freq: 'monthly', byDay: [{ day: 2, ordinal: 2 }] }

// The last working day of every month
{ freq: 'monthly', byDay: [1, 2, 3, 4, 5], bySetPos: [-1] }

// The 1st and the 15th, plus one extra date and without another
{ freq: 'monthly', byMonthDay: [1, 15], rDates: ['2026-10-20T09:00'], exDates: ['2026-11-01T09:00'] }
```

| Field                                 | Notes                                                                                     |
| ------------------------------------- | ----------------------------------------------------------------------------------------- |
| `interval`, `count`, `until`          | `count` includes dates removed by `exDates`; neither `count` nor `until` affects `rDates` |
| `byDay`                               | Week days, or `{ day, ordinal }` in monthly and yearly rules                              |
| `byMonthDay`, `byYearDay`, `byWeekNo` | Negative values count from the end. The last two are for yearly rules                     |
| `byMonth`, `bySetPos`                 | Limit the months, or pick the nth date of each period                                     |
| `rDates`, `exDates`                   | Extra and removed occurrences                                                             |

A date has to match every `by*` field. Days a month does not have are skipped, and an event whose own start does not match its rule is not shown there. A field its frequency does not allow is reported once in development and ignored. A series given as a `ZonedDateTime` repeats in its own zone, and `until`, `exDates` and `rDates` written as strings are read in that zone.

### Changing one occurrence

Moving, resizing, editing or deleting an occurrence asks what the change applies to: this event, this and following events, or all events. `occurrenceEdit` sets a fixed answer, takes a function that decides per change, or keeps occurrences read only with `false`.

```svelte
<Scheduler
    bind:events
    occurrenceEdit={({ series }) => (series.calendarId === 'shifts' ? 'occurrence' : 'ask')}
/>
```

Each answer reaches `onMutate` as one mutation. Other events it changes are in `mutation.related`, and all of them have to be saved together; a failure restores all of them.

| Choice             | Editing                                                  | Deleting                                           |
| ------------------ | -------------------------------------------------------- | -------------------------------------------------- |
| This event         | `create` of an event with `seriesId` and `originalStart` | `update` of the series, with the date in `exDates` |
| This and following | `create` of a new series; `related` ends the old one     | `update` of the series, which now ends earlier     |
| All events         | `update`, `move` or `resize` of the series               | `delete` of the series                             |

- An event with `seriesId` and `originalStart` replaces the occurrence that would start at `originalStart`. Store both fields and return them with the event. It can then be changed like any other event; deleting it also excludes its date from the series.
- When a series moves, ends or is deleted, the events that replace its occurrences are in `related` as well. If the server gives a new series its own id, return the series with that id and store the same id as the `seriesId` of the related events.
- "All events" and "this and following" are offered only when the rule can follow the change. The second Tuesday can move to another time, but not to a Wednesday.

### Resources

`resources` lists rooms, people or machines, and events name theirs in `resourceId`. The `resource-day` view draws a day with one column for each:

```svelte
<Scheduler
    bind:events
    view="resource-day"
    resources={[
        { id: 'ground', title: 'Ground floor' },
        { id: 'a', title: 'Room A', parentId: 'ground', order: 1 },
        { id: 'b', title: 'Room B', parentId: 'ground', order: 2 }
    ]}
/>
```

- Dragging an event to another column, or moving it there with M and the arrow keys, is a `move` whose `after.resourceId` changed. Save that field together with the times.
- Events drawn in a column are created with its `resourceId`; `onSelectSlot` and `createPanel` receive it too.
- Events that name none of the resources share a last column while there are any. `unassigned={false}` leaves them out.
- A resource others name as `parentId` is a header above its children. `order` sorts siblings.
- The view switcher offers the view only while `resources` is set. A view of your own that uses the `time-grid` layout is split the same way with `byResource: 'columns'`.

#### Timelines

`timeline-day`, `timeline-week` and `timeline-month` turn the grid on its side: time runs along the top and every resource has a row, which grows with the events that share its time.

```svelte
<Scheduler bind:events bind:collapsedResources view="timeline-week" height={600} {resources} />
```

- Dragging along a row changes the time, dragging to another row changes `resourceId`. The keyboard does the same with M and the arrow keys.
- `timelineSlotMinutes` sets the slot of the day and week timelines, an hour by default. The month timeline moves and creates in whole days, keeps the clock times of the events, and draws the full day whatever `dayStartHour` and `dayEndHour` are.
- A resource with children has a row of its own and a button that collapses it. A collapsed row shows when its children are busy. `collapsedResources` holds the ids of the collapsed resources and is bindable.
- An event dropped on the row of a parent is assigned to the parent.
- Only the rows near the visible ones are in the page, so hundreds of resources stay fast. This needs a height: set `height`, or give the scheduler a parent that has one.
- A view of your own gets the rows with `byResource: 'rows'` and the `timeline` or `timeline-days` layout.

## Saving changes

```svelte
<Scheduler
    bind:events
    onMutate={async (mutation) => api.save(mutation)}
    onConflict={(mutation, server) => 'keep-server'}
    onError={(mutation, error) => toast.error(String(error))}
/>
```

- `mutation.kind` is `create`, `update`, `move`, `resize` or `delete`, with `before` and `after`.
- Return nothing to confirm, or return the server's version. When it differs from `after`, `onConflict` picks `'keep-server'` or `'keep-local'`. A new `id` or new `data` from the server is adopted without a conflict. An answer that cannot be read rolls back like a rejection.
- Changes to different events run in parallel; changes to the same event run in order. A confirmed save survives a refetch of `events` that lands while it is in flight.
- A change made while an earlier save of the same event is in flight stays on screen, and is sent with the `id` and `data` the server answered with.

### Placement rules

Refuse a place while the user is still dragging, instead of rolling back after the drop:

```svelte
<Scheduler
    bind:events
    businessHours={{ start: '09:00', end: '18:00', days: [1, 2, 3, 4, 5] }}
    allowOverlap={false}
    withinBusinessHours
    canPlace={({ event, overlapping }) => event.calendarId !== 'visits' || overlapping.length < 2}
/>
```

- `allowOverlap={false}` keeps events from sharing time. Events that only touch are fine, background events never block, all-day events block only all-day events, and events block each other only within the same `resourceId`.
- `withinBusinessHours` keeps timed events inside `businessHours` and off holidays. All-day events are not restricted.
- `canPlace` is your own rule, asked after the other two. It receives `{ kind, event, before, start, end, allDay, overlapping }` and answers at once.

The rules cover dragging, resizing, creating, the keyboard, drag sources, and `create` and `update` from your panels, which return `false` when refused. A refused place is drawn in the error colour; dropping there sends no mutation and the reason is announced. An event that is already in a refused place stays there until it is moved.

The rules know only the events that are loaded, hidden ones included, and check a recurring event in the visible range. Keep the server as the authority and reject in `onMutate`.

### Undo and redo

`historyLimit` sets how many of the user's changes can be taken back. It is off by default, because every undo is saved like any other change:

```svelte
<script lang="ts">
    let scheduler = $state<ReturnType<typeof Scheduler>>()
</script>

<Scheduler bind:this={scheduler} bind:events historyLimit={50} onMutate={api.save} />

<Button label="Undo" onclick={() => scheduler?.undo()} />
```

- `undo()` and `redo()` are on the component, and the `toolbar` and `toolbarActions` snippets receive them with `canUndo` and `canRedo`. In the grid, Ctrl or Cmd + Z undoes and Shift adds redo.
- `mutation.origin` is `'user'`, `'undo'` or `'redo'`. The undo of a create is a `delete`, the undo of a delete is a `create` with the event as it was, and the other kinds go back as themselves.
- Only the fields the change touched go back. When one of them was changed elsewhere since, or `allowOverlap` or `canPlace` refuses the earlier place, the undo is left out and the reason is announced.
- A save that fails leaves nothing to undo, and an undo that fails can be tried again.
- An undo outside the visible range moves the scheduler there. Changes your application makes to `events` are not recorded, and another `source` clears the history.

### Your own editor

Pass `createPanel` and a panel opens inside the calendar after a drag over empty slots or Enter on a focused slot. A plain click only reports through `onSelectSlot`. `draft` is bindable, so your own button can open the panel.

```svelte
<Scheduler bind:events bind:draft createPanel={form} />

{#snippet form({ start, end, allDay, close, create })}
    <Input bind:value={title} />
    <Button label="Save" onclick={() => create({ title, start, end, allDay })} />
    <Button label="Cancel" variant="ghost" onclick={close} />
{/snippet}
```

`create` saves through the same pipeline as drag and drop. It returns `false` and keeps the panel open when a placement rule refuses the event. To use your own dialog instead, leave `createPanel` out and listen to `onSelectSlot` and `onEventClick` with `detail={false}`.

### Details in a panel

`detail="slideover"` opens an event in a panel inside the calendar instead of a popover. `eventPanel` replaces its body and receives `update` and `remove`, both going through the pipeline:

```svelte
<Scheduler bind:events detail="slideover" eventPanel={panel} />

{#snippet panel({ event, close, remove, update, deletable })}
    <Input bind:value={title} />
    <Button label="Save" onclick={() => update({ title })} />
    {#if deletable}<Button label="Delete" color="error" onclick={remove} />{/if}
{/snippet}
```

## Import and export

`@sv5ui/scheduler/ical` reads and writes iCalendar (`.ics`) files, the format mail clients and calendar apps exchange. It is an entry of its own, so an app that does not import it does not load it.

```ts
import { parseICalendar, toICalendar } from '@sv5ui/scheduler/ical'

const { events, skipped, adjusted } = parseICalendar(await file.text(), {
    timeZone: 'Europe/London',
    map: ({ categories }) => ({ calendarId: categories[0] })
})

const text = toICalendar(events, { name: 'Team calendar', timeZone: 'Europe/London' })
```

Both are plain functions that also run on the server. Opening a file and offering a download stay with your app.

- Recurring events, their changed and excluded occurrences, all-day events and time zones survive a round trip. A weekly event keeps its clock time when the clocks change.
- `timeZone` applies to all-day events, and to times without a zone unless the file names one for the whole calendar. Use the one the scheduler shows.
- Nothing in a file makes the parser throw. `skipped` lists the events left out, with the line and the reason: `invalid`, `unsupported` (hourly rules, for example) or `cancelled`. `adjusted` lists the events that are returned with an assumption, such as 30 minutes for one without an end.
- `limit` stops reading after 10000 events unless you set another number, and `truncated` says so.
- `map` fills what the format has no field for. When reading it gets the description, location, link, categories and calendar name; when writing it supplies them. `resourceId`, `calendarId`, `color`, `editable`, `background` and `data` are not in the file otherwise.
- The text in a file comes from outside. Escape a description before rendering it as HTML, and check a link before using it.
- When a file holds several versions of one event, the latest is read, and a changed occurrence that a later version of its series excludes is left out. An event that replaces an occurrence gets the id the occurrence had.

## Loading on demand

Pass `source` instead of `events` and the scheduler asks only for the range on screen. Held ranges are not requested again, stale requests are aborted, a slow request shows a thin progress bar, and `onLoadError` reports failures. To fetch again, pass a new function. Besides the events in the range, return every series that reaches it and every event whose `originalStart` is in it, wherever that event is now.

```svelte
<Scheduler
    source={async ({ range, timeZone, signal }) => {
        const response = await fetch(`/api/events?from=${range.start}&to=${range.end}`, { signal })
        return response.json()
    }}
/>
```

## Printing

`window.print()` prints the view that is on the screen, with nothing to set up. The calendar grows to its whole range, drops its scroll bars, controls, sidebar and open panels, and keeps its title and event colours. A dark calendar prints in the light colours of your theme. The month prints every event, and the timelines print every row.

```svelte
<Scheduler view="week" dayStartHour={7} dayEndHour={20} bind:events />

<Button label="Print" onclick={() => window.print()} />

<style>
    @page {
        size: landscape;
        margin: 10mm;
    }
</style>
```

- Landscape suits every view except the agenda. Set it with `@page`, or in the print dialog.
- The day and week views are made to fit one sheet. `dayStartHour` and `dayEndHour` leave out the night, so that the hours that matter get the room.
- Weeks of the month, months of the year, timeline rows and agenda entries are never cut in two. Weekday names, timeline headers and agenda days appear again on the next sheet.
- The scheduler styles itself only. Hide the rest of the page with `print:hidden`, and let its wrappers grow: a parent with a fixed height or `overflow: hidden` cuts the calendar off, so give it `print:h-auto print:overflow-visible`.
- Resource columns share the width of the sheet. For more than about a dozen, `timeline-day` is easier to read.
- Events drawn by your own snippets print as they are. A view of your own finds `printing` on its `scheduler` context while the page is printed.

## Props

| Prop                                               | Default         |                                                                                                                                             |
| -------------------------------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `view`                                             | `'week'`        | `month`, `week`, `day`, `resource-day`, `year`, `agenda`, `timeline-day`, `timeline-week`, `timeline-month` or a registered view. Bindable  |
| `date`                                             | today           | Date the visible range is computed from. Bindable                                                                                           |
| `days`                                             |                 | Number of days the week view shows, for example `3` or `14`                                                                                 |
| `weekStartsOn`                                     | `1`             | `0` is Sunday                                                                                                                               |
| `hiddenDays`                                       | `[]`            | Week days left out of the week and month views, for example `[0, 6]`                                                                        |
| `dayStartHour`, `dayEndHour`                       | `0`, `24`       | Hours the week and day views and their timelines draw                                                                                       |
| `allDayRow`, `allDayMaxRows`                       | `'always'`, `3` | `'auto'` shows the row above the time slots only while it holds something, `false` hides it. More rows collapse behind +N; `null` shows all |
| `slotMinutes`, `slotHeight`                        | `30`, `24`      | Size of a time slot                                                                                                                         |
| `weekNumbers`                                      | `false`         | ISO 8601 week numbers                                                                                                                       |
| `businessHours`                                    |                 | `{ start: '09:00', end: '18:00', days: [1, 2, 3, 4, 5] }`; other time is shaded                                                             |
| `holidays`                                         | `[]`            | `{ date, title }`; tinted and named in every view                                                                                           |
| `timeZone`                                         | device zone     | Any IANA zone; changes at runtime without a refetch. Set it when rendering on the server                                                    |
| `locale`, `hour12`, `labels`, `dir`                |                 | BCP 47 locale, 12 or 24 hour clock, a label pack, `rtl`                                                                                     |
| `creatable`                                        | `true`          | Create by dragging over empty slots or pressing Enter                                                                                       |
| `editable`                                         | `true`          | Move, resize and delete. `false` locks every event                                                                                          |
| `occurrenceEdit`                                   | `'ask'`         | What a change to one occurrence applies to, see [Changing one occurrence](#changing-one-occurrence)                                         |
| `allowOverlap`, `withinBusinessHours`, `canPlace`  | `true`, `false` | Where events may be placed, see [Placement rules](#placement-rules)                                                                         |
| `historyLimit`                                     | `0`             | How many changes can be undone, see [Undo and redo](#undo-and-redo)                                                                         |
| `detail`                                           | `'popover'`     | `'popover'`, `'slideover'` or `false`                                                                                                       |
| `calendars`, `hiddenCalendars`, `search`, `filter` |                 | Group, colour and filter events. `hiddenCalendars` and `search` are bindable                                                                |
| `resources`, `unassigned`                          | none, `true`    | Columns of the `resource-day` view and rows of the timelines, see [Resources](#resources)                                                   |
| `collapsedResources`, `timelineSlotMinutes`        | `[]`, `60`      | Collapsed resources and slot size of the [timelines](#timelines). `collapsedResources` is bindable                                          |
| `sidebar`                                          | `false`         | Date navigator, search, calendar list and drag list; a slide-over below `sidebarBreakpoint`                                                 |
| `dragSources`                                      | `[]`            | Items the sidebar lists; dropping one on the grid creates an event                                                                          |
| `toolbar`                                          | `true`          | `false` hides it; a snippet replaces it                                                                                                     |
| `height`                                           |                 | Pixels or any CSS length                                                                                                                    |
| `compactBreakpoint`, `compactDays`                 | `640`, `3`      | The phone layout switch and its week length                                                                                                 |
| `onEventClick`, `onSelectSlot`                     |                 | A click on an event, a click or Enter on an empty slot                                                                                      |

Label packs: `ar`, `de`, `en`, `es`, `fr`, `it`, `ja`, `ko`, `nl`, `pt`, `ru`, `vi`, `zh` from `@sv5ui/scheduler/locales`. Partial packs fall back to English.

Any element can be a drag source:

```svelte
<button {@attach dragSource(() => ({ title: 'Write release notes', durationMinutes: 60 }))}>
    Write release notes
</button>
```

## Custom rendering

| Snippet          | Receives                                                                                                                       |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `event`          | `{ event, position, view, isDragging, isResizing, isSelected }`, everywhere an event is drawn                                  |
| `cell`           | `{ date, view, isToday, isAnchor, isWeekend, isHoliday, isBusinessHours, isOutside, resource }`, timed columns and month cells |
| `header`         | `{ date, view, label, isToday, isAnchor, holiday }`, week headers and the day title                                            |
| `resourceHeader` | `{ resource, date }`, above each column of the `resource-day` view                                                             |
| `resourceLabel`  | `{ resource, depth, expanded, toggle }`, at the start of each row of a timeline                                                |
| `eventDetail`    | `{ event, close }`, under the default details in the popover or slide-over                                                     |
| `eventPanel`     | `{ event, close, remove, update, deletable }`, the body of the details slide-over                                              |
| `createPanel`    | `{ start, end, allDay, resourceId, close, create }`, the panel that creates an event                                           |
| `empty`          | `{ view, range }`, the message of an empty week, day or agenda                                                                 |
| `toolbar`        | `{ title, date, range, view, views, step, today, navigate, setView, toggleSidebar, compact }`                                  |
| `toolbarActions` | The same as `toolbar`; extra controls at the end of the built-in toolbar                                                       |
| `sidebar`        | `{ date, view, range, events, navigate, close, docked }`, plus `sidebarHeader` and `sidebarFooter`                             |

A custom event keeps the behaviour of the default chip: a click reports `onEventClick`, opens the configured `detail` and selects the event. Render a `button` inside it for keyboard users.

`DateNavigator`, `CalendarList`, `SearchBox`, `DragSourceList` and `EventChip` are also exported on their own.

## Extending

| Prop           | Interface           | What it adds                                                                    |
| -------------- | ------------------- | ------------------------------------------------------------------------------- |
| `views`        | `ViewDefinition`    | A name, a range, a step, a layout and a component that receives `ViewProps`     |
| `layouts`      | `LayoutStrategy`    | Turns events into placements for a view                                         |
| `interactions` | `InteractionPlugin` | Attachments for the grid and each event, with an `InteractionContext` to commit |
| `middleware`   | `StoreMiddleware`   | Wraps every patch that reaches the event store                                  |

```ts
const workWeek: ViewDefinition = {
    name: 'workweek',
    label: 'Work week',
    layout: 'time-grid',
    range: (anchor) => ({
        start: startOfWeek(anchor, 'en-GB'),
        end: startOfWeek(anchor, 'en-GB').add({ days: 5 })
    }),
    step: (anchor, direction) => anchor.add({ weeks: direction }),
    component: WeekView
}
```

## Theming

Drawn with sv5ui theme tokens, so it follows your theme and dark mode. Adjust a part through its slot, per instance or once for all:

```svelte
<Scheduler bind:events ui={{ root: 'rounded-2xl border', toolbar: 'bg-surface-container-low' }} />
```

```ts
// src/scheduler.config.ts, imported once from your root layout next to sv5ui.config
import { defineSchedulerConfig } from '@sv5ui/scheduler'

defineSchedulerConfig({ scheduler: { slots: { root: 'rounded-2xl border' } } })
```

Configurable: `scheduler`, `eventChip`, `dateNavigator`, `calendarList`, `searchBox`, `dragSourceList`. Inside the calendar each view picks the chip `size` and `variant` that fit its cells; `defaultVariants` apply to components you render yourself.

## Keyboard

| Keys               | Action                                                                |
| ------------------ | --------------------------------------------------------------------- |
| Arrow keys         | Move between slots and columns; past the edge the view steps a period |
| Up, Down           | From the first slot, Up enters the all-day row; Down leaves it        |
| Home, End          | First or last slot of the day, or start or end of the week            |
| Page Up, Page Down | Previous or next period                                               |
| Enter              | Create an event at the focused slot, or report it to `onSelectSlot`   |
| Space              | Select the event at the focused slot; again for the next one          |
| M                  | Move the selected event, or the event that has the focus              |
| R, Shift + R       | Change its end, or its start                                          |
| Escape             | Cancel a drag, a move or a resize, or clear the selection             |
| Delete             | Delete the selected event; a locked one announces why it stays        |
| Ctrl or Cmd + Z    | Undo the last change, with Shift redo it. Needs `historyLimit`        |

After M or R, the arrow keys, Home, End, Page Up and Page Down change the event, Enter saves it as one change and Escape puts it back. Over a place the placement rules refuse, Enter says why and the event stays in hand. In the month view the arrow keys go by day and week and the event keeps its time. A click or Tab also cancels.

## Requirements

| Peer          | Version               |
| ------------- | --------------------- |
| `svelte`      | `^5.34.0`             |
| `tailwindcss` | `^4.0.0`              |
| `sv5ui`       | `^2.12.1` or `^3.0.0` |

`@internationalized/date`, `tailwind-variants` and `tailwind-merge` come with the package. Add `@internationalized/date` to your own dependencies only if your code builds or types `ZonedDateTime` values; under pnpm a transitive package cannot be imported.

Every change is tested in Chromium, Firefox and WebKit, the engine of Safari. The oldest browsers it runs in are those of Tailwind CSS 4: Chrome 111, Safari 16.4 and Firefox 128.

## Contributing

```sh
pnpm install
pnpm dev      # demo site
pnpm test     # vitest, node and browser
pnpm check    # svelte-check
pnpm lint     # prettier and eslint
pnpm build    # package build and publint
```

Open an issue first, branch from `dev`, open the pull request against `dev`. See [CONTRIBUTING.md](CONTRIBUTING.md). Report a vulnerability privately through [SECURITY.md](SECURITY.md).

## Support

Free and developed in the open. If it saves you time, a coffee helps keep it maintained. Starring the repository or sending a pull request helps just as much.

<p>
  <a href="https://ko-fi.com/ndlabdev"><img src="https://img.shields.io/badge/Ko--fi-Support%20this%20project-ff3e00?style=for-the-badge&logo=kofi&logoColor=white&colorA=18181b" alt="Support this project on Ko-fi" /></a>
</p>

## License

[MIT](LICENSE) &copy; [ndlabdev](https://github.com/ndlabdev)

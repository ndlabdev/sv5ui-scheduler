# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- **Scheduler**: a readable page from `window.print()`. Every view prints its whole range in light colours with its title, without scroll bars, controls, sidebar or open panels. The month prints every event, the timelines print every row, and headers appear again on the next sheet. The `printTitle` slot styles the title on paper. ([#99](https://github.com/ndlabdev/sv5ui-scheduler/pull/99))
- **Views**: `printing` on the `scheduler` context is `true` while the page is printed, for views of your own. ([#99](https://github.com/ndlabdev/sv5ui-scheduler/pull/99))
- **Scheduler**: undo and redo. `historyLimit` sets how many of the user's changes are kept, `undo()` and `redo()` are on the component, and Ctrl or Cmd + Z works in the grid, with Shift for redo. An undo is saved through `onMutate` like any other change, puts back only the fields the change touched and never overwrites a newer change from elsewhere. Off by default. ([#98](https://github.com/ndlabdev/sv5ui-scheduler/pull/98))
- **Mutations**: `origin` tells an undo or a redo from a change the user made. ([#98](https://github.com/ndlabdev/sv5ui-scheduler/pull/98))
- **Snippets**: `toolbar` receives `undo`, `redo`, `canUndo` and `canRedo`, and `toolbarActions` now receives the same argument as `toolbar`. ([#98](https://github.com/ndlabdev/sv5ui-scheduler/pull/98))
- **Interactions**: `InteractionContext` has `undo` and `redo`. ([#98](https://github.com/ndlabdev/sv5ui-scheduler/pull/98))
- **Labels**: `announce.undone`, `announce.redone` and `announce.outdated`, translated in every label pack. A complete label object written by hand has to add them. ([#98](https://github.com/ndlabdev/sv5ui-scheduler/pull/98))
- **iCalendar**: `@sv5ui/scheduler/ical` reads and writes `.ics` files with `parseICalendar` and `toICalendar`, including recurring events, their exceptions and time zones. Events that cannot be read are listed in `skipped` and do not stop the rest. It is a separate entry, so the main one does not grow. ([#97](https://github.com/ndlabdev/sv5ui-scheduler/pull/97))
- **Scheduler**: the `timeline-day`, `timeline-week` and `timeline-month` views, where time runs sideways and every resource has a row. Events are created, moved to another time or row and resized by pointer, touch and keyboard. Rows grow with the events that share their time, and only the rows near the visible ones are drawn, so hundreds of resources stay fast. ([#96](https://github.com/ndlabdev/sv5ui-scheduler/pull/96))
- **Scheduler**: resources with children can be collapsed in the timelines, and their row then shows when the children are busy. `collapsedResources` holds the collapsed ids and is bindable. `timelineSlotMinutes` sets the slot size, and the `resourceLabel` snippet draws the start of a row. ([#96](https://github.com/ndlabdev/sv5ui-scheduler/pull/96))
- **Views**: `byResource: 'rows'` gives a view of your own one row per resource, with the `timeline` and `timeline-days` layouts. Views, layouts and interactions receive the `rows`. ([#96](https://github.com/ndlabdev/sv5ui-scheduler/pull/96))
- **Labels**: `timelineDay`, `timelineWeek` and `timelineMonth`, translated in every label pack. A complete label object written by hand has to add them. ([#96](https://github.com/ndlabdev/sv5ui-scheduler/pull/96))
- **Scheduler**: `resources` and the `resource-day` view, a day with one column per room, person or machine. Events are created in a column and moved between columns by pointer, touch and keyboard, and `resourceId` reaches `onMutate`. Resources with children become headers above them, events without a known resource get a column of their own unless `unassigned` is `false`, and many columns scroll sideways while the hours and headers stay in place. ([#95](https://github.com/ndlabdev/sv5ui-scheduler/pull/95))
- **Scheduler**: the `resourceHeader` snippet draws the header of a resource. `onSelectSlot`, `draft` and `createPanel` carry the `resourceId` of the picked column. ([#95](https://github.com/ndlabdev/sv5ui-scheduler/pull/95))
- **Views**: `ViewDefinition` has `byResource`. `'columns'` splits a view of your own that uses the `time-grid` layout, and views, layouts and interactions receive the `columns`. ([#95](https://github.com/ndlabdev/sv5ui-scheduler/pull/95))
- **Labels**: `resourceDay` and `unassigned`, translated in every label pack. A complete label object written by hand has to add them. ([#95](https://github.com/ndlabdev/sv5ui-scheduler/pull/95))
- **Scheduler**: one occurrence of a recurring event can be moved, resized, edited and deleted. The scheduler asks whether the change applies to this event, to this and following events, or to all events; `occurrenceEdit` answers in advance, decides per change or turns it off. An event with `seriesId` and `originalStart` replaces one occurrence. ([#92](https://github.com/ndlabdev/sv5ui-scheduler/pull/92))
- **Mutations**: `related` lists the other events a change has to be saved with. They are applied, saved and rolled back together. ([#92](https://github.com/ndlabdev/sv5ui-scheduler/pull/92))
- **Labels**: `recurring`, translated in every label pack. A complete label object written by hand has to add it. ([#92](https://github.com/ndlabdev/sv5ui-scheduler/pull/92))
- **Scheduler**: recurring events support `byMonth`, `byMonthDay`, `byYearDay`, `byWeekNo`, `bySetPos`, `rDates` and week days with an ordinal, such as the second Tuesday or the last working day of the month. The development warning now names only fields that the frequency does not allow. ([#91](https://github.com/ndlabdev/sv5ui-scheduler/pull/91))
- **Scheduler**: placement rules. `allowOverlap={false}` refuses events that share time, `withinBusinessHours` refuses timed events outside `businessHours`, and `canPlace` is a rule of your own. They apply to dragging, resizing, creating, the keyboard, drag sources and both panels. A refused place turns the ghost to the error colour, sends no mutation and is announced with the reason. ([#90](https://github.com/ndlabdev/sv5ui-scheduler/pull/90))
- **Interactions**: `InteractionContext` has `checkPlacement`, and its `commit` returns `false` for a refused change. `InteractionPreview` has `valid` for views of your own. ([#90](https://github.com/ndlabdev/sv5ui-scheduler/pull/90))
- **Labels**: `announce.refused`, translated in every label pack. A complete label object written by hand has to add it. ([#90](https://github.com/ndlabdev/sv5ui-scheduler/pull/90))
- **Scheduler**: events can be moved and resized from the keyboard in the week, day and month views. M moves the selected or focused event, R changes its end and Shift + R its start; the arrow keys and Page Up, Page Down change it, Enter saves one change and Escape puts it back. Each step is announced. ([#88](https://github.com/ndlabdev/sv5ui-scheduler/pull/88))
- **Labels**: `announce` has `moveStarted`, `resizeStarted` and `resizedStart`, translated in every label pack. A complete label object written by hand has to add them. ([#88](https://github.com/ndlabdev/sv5ui-scheduler/pull/88))
- **WeekView**, **DayView**: dragging across the all-day row, or Enter on one of its cells, creates an all-day event. Arrow Up on the first slot enters the row. ([#89](https://github.com/ndlabdev/sv5ui-scheduler/pull/89))
- **Scheduler**: `allDayMaxRows` limits the rows of all-day events, `3` by default and at most `2` in the compact layout. The rest collapse behind a +N link that lists the day. ([#89](https://github.com/ndlabdev/sv5ui-scheduler/pull/89))
- **Scheduler**: `allDayRow` accepts `'always'`, `'auto'` and `false`. ([#89](https://github.com/ndlabdev/sv5ui-scheduler/pull/89))

### Changed

- **Package**: `sv5ui` 2.12.1 or later is required, for the keyboard and screen reader fixes in its tooltip and popover. ([#104](https://github.com/ndlabdev/sv5ui-scheduler/pull/104))
- **Types**: `PositionedEvent`, which layouts return and the `event` snippet receives as `position`, has a third kind, `timeline`. Code that handles every kind has to add it. ([#96](https://github.com/ndlabdev/sv5ui-scheduler/pull/96))
- **Mutations**: a `move` can change `resourceId` in a view split by resource. A handler that sends only the times of a moved event has to send this field too. ([#95](https://github.com/ndlabdev/sv5ui-scheduler/pull/95))
- **Scheduler**: occurrences are no longer read only. `onMutate` can now receive a `create` with `seriesId` and `originalStart`, which the server has to store and return, and changes with `related`. Set `occurrenceEdit={false}` to keep occurrences read only. ([#92](https://github.com/ndlabdev/sv5ui-scheduler/pull/92))
- **Source**: a `source` has to return events whose `originalStart` is in the requested range, also when they were moved out of it. ([#92](https://github.com/ndlabdev/sv5ui-scheduler/pull/92))
- **Mutations**: changes to one series and to the events that replace its occurrences are saved one after another. ([#92](https://github.com/ndlabdev/sv5ui-scheduler/pull/92))
- **Scheduler**: `create` in `createPanel` and `update` in `eventPanel` return whether the change was made. The create panel stays open after a refusal. ([#90](https://github.com/ndlabdev/sv5ui-scheduler/pull/90))
- **WeekView**, **DayView**: the all-day row is always drawn, so an event can be dropped there at any time. Set `allDayRow="auto"` to draw it only while it holds an event or one is dragged. ([#89](https://github.com/ndlabdev/sv5ui-scheduler/pull/89))
- **Scheduler**: a move or resize that changes the day is announced with the date, and an all-day event with its date instead of midnight. The focused slot is scrolled into view when the arrow keys leave the visible hours. ([#88](https://github.com/ndlabdev/sv5ui-scheduler/pull/88))
- **Scheduler**: recurring events are expanded once per range and kept while the series stays the same, so changing one event no longer redraws the occurrences of every series. The first view of a year with many series is several times faster. ([#87](https://github.com/ndlabdev/sv5ui-scheduler/pull/87))

### Fixed

- **Scheduler**: its icons are part of the package, so they are in the server HTML and on the first paint. They used to load from the Iconify API after hydration, which made them pop in and left them out offline. The `sv5ui` peer range now starts at `^2.13.0`.
- **Scheduler**: an event held at the edge of the grid scrolls it at the same speed on every screen. A 120 Hz screen used to scroll twice as fast as a 60 Hz one, and a slow machine far slower. ([#108](https://github.com/ndlabdev/sv5ui-scheduler/pull/108))
- **iCalendar**: files made by more programs are read as they were meant. Times without a zone use the zone the file names for the whole calendar, a zone described from a day on is understood, a `COUNT` of -1 means no limit, blank lines inside a folded line are skipped, and a changed occurrence is left out when a later version of its series excludes it or ends before it. ([#106](https://github.com/ndlabdev/sv5ui-scheduler/pull/106))
- **Views**: Firefox draws thin hour lines in the week, day, resource and timeline views. It used to fill the whole grid with the line colour. ([#104](https://github.com/ndlabdev/sv5ui-scheduler/pull/104))
- **Scheduler**: changing `view` while the grid has the focus no longer leaves a focused slot behind in Firefox and Safari. ([#104](https://github.com/ndlabdev/sv5ui-scheduler/pull/104))
- **Scheduler**: on a phone, the view menu shows the whole name of the view, so the three timelines can be told apart. ([#104](https://github.com/ndlabdev/sv5ui-scheduler/pull/104))
- **Accessibility**: the event popover and the list behind the +N link have a name for screen readers, and each button of the popover is one tab stop instead of two. ([#104](https://github.com/ndlabdev/sv5ui-scheduler/pull/104))
- **Scheduler**: with an array as `source`, a change made by the user was lost after going to another range and back. ([#101](https://github.com/ndlabdev/sv5ui-scheduler/pull/101))
- **Scheduler**: the focus stays on the event or in the grid after a change. It used to be lost when an event was deleted or moved to another day, and the next key did nothing. ([#98](https://github.com/ndlabdev/sv5ui-scheduler/pull/98))
- **Scheduler**: an event held at the edge of the grid keeps scrolling it while the pointer is over the scrollbar. ([#95](https://github.com/ndlabdev/sv5ui-scheduler/pull/95))
- **Scheduler**: a drag goes on when `events` is refreshed meanwhile, and is saved once, where the pointer is released. It used to end and be saved half way. ([#94](https://github.com/ndlabdev/sv5ui-scheduler/pull/94))
- **Scheduler**: a drag that is taken away, by `pointercancel`, by a change of view or by removing the scheduler, puts the event back and saves nothing. ([#94](https://github.com/ndlabdev/sv5ui-scheduler/pull/94))
- **WeekView**, **DayView**: refreshing `events` no longer scrolls the hours back when the props are passed as one object. ([#94](https://github.com/ndlabdev/sv5ui-scheduler/pull/94))
- **WeekView**, **DayView**: `businessHours` that end at `24:00` no longer shade the last hour of the day. ([#90](https://github.com/ndlabdev/sv5ui-scheduler/pull/90))
- **WeekView**, **DayView**: the time slots stay under the pointer when the all-day row grows or shrinks during a drag. ([#89](https://github.com/ndlabdev/sv5ui-scheduler/pull/89))
- **Scheduler**: on a day the clocks change, a timed event dropped on the other side of the change lands on the slot under the pointer instead of an hour away. ([#88](https://github.com/ndlabdev/sv5ui-scheduler/pull/88))
- **MonthView**: resizing the end of a timed event that ends at midnight starts from the last day it covers, so it no longer shrinks as soon as it is grabbed. ([#88](https://github.com/ndlabdev/sv5ui-scheduler/pull/88))
- **Scheduler**: a drag keeps the details of an event that was refreshed meanwhile, and saves nothing when the event was deleted or locked. ([#88](https://github.com/ndlabdev/sv5ui-scheduler/pull/88))
- **Scheduler**: changing `view` while the grid has the focus no longer throws `state_unsafe_mutation`. ([#88](https://github.com/ndlabdev/sv5ui-scheduler/pull/88))
- **WeekView**, **DayView**: an event that ends at midnight is drawn down to the bottom of its day instead of being left out. ([#75](https://github.com/ndlabdev/sv5ui-scheduler/pull/75))
- **Scheduler**: returning to a loaded range aborts the `source` request of the range left behind, so its late answer no longer clears the calendar. ([#75](https://github.com/ndlabdev/sv5ui-scheduler/pull/75))
- **Scheduler**: a change made while a create waits for its server id keeps the event on screen and is saved, or rolled back, under that id. ([#75](https://github.com/ndlabdev/sv5ui-scheduler/pull/75))
- **Scheduler**: `data` returned by `onMutate` is kept when nothing else differs, so a version or etag stored there stays current. It does not count as a conflict. ([#75](https://github.com/ndlabdev/sv5ui-scheduler/pull/75))
- **Scheduler**: a late answer to an earlier save no longer replaces a newer change of the same event. If the newer change fails, the event returns to what the server last answered. ([#75](https://github.com/ndlabdev/sv5ui-scheduler/pull/75))
- **Scheduler**: events that cannot be read, such as one with an `end` equal to its `start`, stay in the bound `events` array when another event changes. ([#75](https://github.com/ndlabdev/sv5ui-scheduler/pull/75))
- **Scheduler**: a timed event of a day or longer keeps its times when it is moved along the all-day row, and a timed event ending at midnight covers one day, not two, when dropped there. ([#75](https://github.com/ndlabdev/sv5ui-scheduler/pull/75))
- **Scheduler**: Enter and Space act on the clock time of the focused slot on days the clocks change. ([#75](https://github.com/ndlabdev/sv5ui-scheduler/pull/75))
- **Scheduler**: `byDay` limits daily recurrence and repeats monthly and yearly recurrence on every listed weekday. It was ignored outside weekly rules. ([#75](https://github.com/ndlabdev/sv5ui-scheduler/pull/75))
- **Scheduler**: a recurring event with a `count` above 1000 shows all of its occurrences. ([#75](https://github.com/ndlabdev/sv5ui-scheduler/pull/75))
- **MonthView**: an event in the list behind the +N link opens its details popover. ([#75](https://github.com/ndlabdev/sv5ui-scheduler/pull/75))
- **Package**: development warnings no longer throw in apps bundled without `import.meta.env`. ([#75](https://github.com/ndlabdev/sv5ui-scheduler/pull/75))

## [0.1.2] - 2026-12-18

### Changed

- **Package**: the `sv5ui` peer range is `^2.7.0 || ^3.0.0-0`, so the scheduler installs next to sv5ui 3 and its release candidates without a peer conflict. The scheduler uses neither of the two things sv5ui 3.0.0 is set to remove, the `sv5ui/editor` subpath and the `mode-watcher` dependency.
- **Docs**: the README sets up dark mode with `<ThemeMode />` from `sv5ui` instead of `<ModeWatcher />` from `mode-watcher`, which sv5ui 3 no longer installs.

## [0.1.1] - 2026-11-02

### Changed

- **Package**: the `svelte` peer range is now `^5.34.0`. Earlier versions never worked: below 5.29 the components do not compile, and up to 5.33 rendering on the server fails. ([#52](https://github.com/ndlabdev/sv5ui-scheduler/pull/52))
- **Scheduler**, **DateNavigator**: the `timeZone` documentation says the default is the zone of the machine that renders, and to set it when rendering on the server. ([#47](https://github.com/ndlabdev/sv5ui-scheduler/pull/47))

### Fixed

- **Package**: the components ship as plain JavaScript, so apps on Svelte 5.35 to 5.56 can build them. ([#52](https://github.com/ndlabdev/sv5ui-scheduler/pull/52))
- **Scheduler**: events sharing an `id` are no longer dropped silently. The last one is kept and a development warning names the id, for `events` and `source` alike. ([#32](https://github.com/ndlabdev/sv5ui-scheduler/pull/32))
- **Scheduler**: an unknown `view` name draws the week view with a development warning instead of throwing, on the server too. The bound `view` is left as given. ([#33](https://github.com/ndlabdev/sv5ui-scheduler/pull/33))
- **Scheduler**: changing one event redraws only the chips whose event or place changed, not every chip in view. ([#35](https://github.com/ndlabdev/sv5ui-scheduler/pull/35))
- **Scheduler**: an event popover is mounted the first time it opens, and one media query serves them all, so a week of 500 events mounts about 30% faster. ([#37](https://github.com/ndlabdev/sv5ui-scheduler/pull/37))
- **Scheduler**: a custom view named like an object method, such as `constructor`, shows its name instead of function source. ([#39](https://github.com/ndlabdev/sv5ui-scheduler/pull/39))
- **Scheduler**: unmounting the scheduler or replacing `source` aborts the request in flight. ([#41](https://github.com/ndlabdev/sv5ui-scheduler/pull/41))
- **Scheduler**: the current time line moves at the start of every minute instead of up to 59 seconds late. ([#43](https://github.com/ndlabdev/sv5ui-scheduler/pull/43))
- **DateNavigator**, **YearView**: finding the days that carry an event is about 20 times faster. ([#45](https://github.com/ndlabdev/sv5ui-scheduler/pull/45))

## [0.1.0] - 2026-09-19

### Added

- **Scheduler**: one component with month, week, day, year and agenda views. `bind:events` keeps a plain array as the single source of truth; every change made through the UI is written back into it, and a change to any field of an event in the array, its `recurrence` included, reaches the calendar. `view` and `date` are bindable.
- **Scheduler**: saving through `onMutate`. Changes show immediately, run in order per event and in parallel across events, and animate back with `onError` when a save fails. `onConflict` picks `keep-server` or `keep-local` when the server answers with a different version, an id assigned by the server is adopted, a confirmed save survives a refetch of `events` that lands while it is in flight, and an answer that cannot be read rolls back like a rejection.
- **Scheduler**: `source` loads events for the visible range only. Covered ranges are not requested again, stale requests are aborted, a slow request shows a thin progress bar, and `onLoadError` reports failures.
- **Scheduler**: `createPanel` and bindable `draft` open your own form inside the calendar after a drag over empty slots or Enter on a focused slot; `create` saves through the same pipeline as drag and drop. `onSelectSlot` and `onEventClick` let an app open its own dialog instead.
- **Scheduler**: event details with `detail="popover"`, `detail="slideover"` (a panel inside the calendar whose body `eventPanel` can replace, with `update` and `remove` going through the save pipeline) or `detail={false}`; `eventDetail` adds content to both. Popover actions carry tooltips, and with `eventPanel` set the popover gains an Open details button.
- **Scheduler**: `days` for custom week lengths, `weekStartsOn`, `hiddenDays`, `dayStartHour` and `dayEndHour`, `slotMinutes` and `slotHeight`, ISO 8601 `weekNumbers`, `businessHours` and `holidays`.
- **Scheduler**: `height` in pixels or any CSS length; without one the scheduler fills a bounded parent or grows with its content.
- **Scheduler**: a layout for phones below `compactBreakpoint` (640px of scheduler width): a one row toolbar with a view menu and short titles, `compactDays` days in the week view, month cells without week numbers and holiday names, details in a slide-over, and popovers kept inside the screen. `SchedulerContext.compact` exposes the switch to views.
- **Scheduler**: `timeZone` accepts any IANA zone and can change at runtime without a refetch. ISO strings with `Z` or an offset, naive strings, date-only strings and `ZonedDateTime` values are read; events that cannot be read are skipped with a development warning. The week and day views name the zone, and event details name it when it differs from the device zone.
- **Scheduler**: `locale`, `hour12`, `dir="rtl"` and label packs for ar, de, en, es, fr, it, ja, ko, nl, pt, ru, vi and zh through `@sv5ui/scheduler/locales`. Partial `labels` fall back to English.
- **Scheduler**: recurring events with `freq`, `interval`, `byDay`, `count`, `until` and `exDates`, expanded for the visible range only. A series given as a `ZonedDateTime` keeps its zone, for `until` and `exDates` written as plain strings as well. Other RFC 5545 fields are accepted, reported once in development and ignored.
- **Scheduler**: `calendars` with colours, bindable `hiddenCalendars` and `search`, and a `filter` predicate.
- **Scheduler**: `sidebar` with a date navigator, search, calendar list and drag list, docked at `sidebarSide` or opened as a slide-over below `sidebarBreakpoint`. `sidebarOpen` is bindable; `sidebarHeader`, `sidebarFooter` or a `sidebar` snippet customise it.
- **Scheduler**: snippets for `event`, `cell`, `header`, `eventDetail`, `eventPanel`, `createPanel`, `empty`, `toolbar` and `toolbarActions`; `toolbar={false}` hides the toolbar. The `event` snippet is used in every place an event is drawn, including the all-day row and the `+N` list, keeps the click behaviour of the default chip (`onEventClick` once per opening click, the configured `detail` and selection), and tells a move from a resize through `isDragging` and `isResizing`. The `header` snippet also covers the day view title.
- **Scheduler**: per instance extension points `views`, `layouts`, `interactions` and `middleware`, used by the built-in features as well.
- **Interactions**: select, drag to create, move, resize from both ends and across days, drop a timed event on the all-day row, and move month events to another day keeping their time. Touch drags start after a short press so the page still scrolls. `creatable` and `editable` switch creation and editing off, and `editable: false` locks a single event.
- **Interactions**: `dragSource` turns any element into something that can be dropped on the grid to create an event.
- **Keyboard and screen readers**: the grid is a single named tab stop with arrow, Home, End, Page Up, Page Down, Enter, Space, Escape and Delete keys; Space selects the event at the focused slot and cycles through overlapping ones. Delete on an event that may not be edited, a locked one or an occurrence of a series, announces why nothing happened. Moves, creations, deletions, rollbacks and conflicts are announced.
- **DateNavigator**, **CalendarList**, **SearchBox**, **DragSourceList**, **EventChip**: exported for layouts of your own, together with the five views. Each forwards HTML attributes to its root element.
- **Package**: the manifest now carries the description, license, author, homepage, repository and issue tracker, so the npm page describes the package and links back to the repository.
- **Package**: `@internationalized/date` is accepted in the same range as sv5ui asks for, so one copy serves both packages.
- **Theming**: `@sv5ui/scheduler/theme.css` tells Tailwind where the classes of the package live, so an app imports it next to `sv5ui/theme.css` instead of writing a path into its own stylesheet.
- **Theming**: drawn with sv5ui theme tokens, including dark mode. `ui` slots per instance and `defineSchedulerConfig` for defaults across instances. Rendering on the server never touches `window`.

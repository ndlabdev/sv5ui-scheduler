<script lang="ts" module>
    import type { SchedulerProps } from './scheduler.types.js'
    import { registerIcons } from 'sv5ui'
    import { schedulerIcons } from '../shared/scheduler.icons.js'

    registerIcons(schedulerIcons)

    export type Props<T = unknown> = SchedulerProps<T>
</script>

<script lang="ts" generics="T">
    import { getLocalTimeZone, type ZonedDateTime } from '@internationalized/date'
    import type { Attachment } from 'svelte/attachments'
    import { Progress, ScrollArea, Slideover, useMediaQuery } from 'sv5ui'
    import { tick, untrack } from 'svelte'
    import { slide } from 'svelte/transition'
    import { getComponentConfig } from '../../config/config.js'
    import {
        announceConflict,
        announceRefused,
        announceReverted
    } from '../../core/a11y/announce.js'
    import { mergeLabels, viewLabel } from '../../core/i18n/labels.js'
    import { resourceColumns } from '../../core/layout/columns.js'
    import { resourceNodes, resourceRows } from '../../core/layout/resources.js'
    import { createPositionMemo } from '../../core/layout/stable.js'
    import { createRegistry, resolveView } from '../../core/registry/registry.js'
    import { EventStore } from '../../core/store/event-store.svelte.js'
    import { ChangeHistory } from '../../core/store/history.svelte.js'
    import { createEventFilter } from '../../core/store/filters.js'
    import { isEditable, normalizeEvent } from '../../core/store/normalize.js'
    import { MutationPipeline, type MutationRequest } from '../../core/store/mutations.svelte.js'
    import { checkPlacement, type PlacementRules } from '../../core/store/placement.js'
    import { createSourceLoader } from '../../core/store/sources.js'
    import { formatDayRange } from '../../core/time/format.js'
    import {
        normalizeHiddenDays,
        visibleColumns,
        visibleDays,
        visibleRange
    } from '../../core/time/hidden-days.js'
    import { eachDay, overlaps } from '../../core/time/range.js'
    import { createFittedTimeScale, createTimeScale } from '../../core/time/scale.js'
    import { slotSelection } from '../../interactions/engine/gesture.js'
    import { toZoned } from '../../core/time/zone.js'
    import { focusGrid } from '../../dom/targets.js'
    import { composeAttachments } from '../../interactions/engine/attachments.js'
    import { createBuiltinInteractions } from '../../interactions/plugins/builtin.js'
    import { captureEvent, playReturn } from '../../interactions/engine/motion.js'
    import type { SidebarSnippetProps, ToolbarSnippetProps } from '../../types/snippet.types.js'
    import type { PositionedEvent } from '../../types/layout.types.js'
    import type { SchedulerContext } from '../../types/context.types.js'
    import type { EventChanges, NewEventInput, SchedulerEvent } from '../../types/event.types.js'
    import type { SlotSelection } from '../../types/interaction.types.js'
    import type { StoreMiddleware } from '../../types/mutation.types.js'
    import type { ViewProps } from '../../types/view.types.js'
    import DefaultSidebar from '../sidebar/DefaultSidebar/DefaultSidebar.svelte'
    import Toolbar from './parts/Toolbar.svelte'
    import { syncBoundEvents } from './state/bound-events.svelte.js'
    import CreatePanel from '../event/CreatePanel/CreatePanel.svelte'
    import EventPanel from '../event/EventPanel/EventPanel.svelte'
    import OccurrenceQuestion from '../event/OccurrenceQuestion/OccurrenceQuestion.svelte'
    import { createBuiltinViews, DEFAULT_VIEW } from '../views/builtin.js'
    import { SchedulerClock } from './state/clock.svelte.js'
    import { InteractionState } from './state/interaction-state.svelte.js'
    import { LiveAnnouncer } from './state/live-announcer.svelte.js'
    import { OccurrenceEditing } from './state/occurrence-editing.svelte.js'
    import { PrintState } from './state/print-state.svelte.js'
    import { SidebarState } from './state/sidebar-state.svelte.js'
    import { SourceLoading } from './state/source-loading.svelte.js'
    import { UndoRedo } from './state/undo-redo.svelte.js'
    import { schedulerDefaults, schedulerVariants } from './scheduler.variants.js'

    const PRINTED_DAY_HEIGHT = 500

    const config = getComponentConfig('scheduler', schedulerDefaults)

    let {
        ref = $bindable(null),
        events = $bindable(),
        source,
        onLoadError,
        view = $bindable(DEFAULT_VIEW),
        date = $bindable(),
        timeZone = getLocalTimeZone(),
        locale = 'en-US',
        weekStartsOn = 1,
        days: dayCount,
        hour12,
        businessHours,
        holidays = [],
        weekNumbers = false,
        hiddenDays = [],
        calendars = [],
        resources,
        unassigned = true,
        collapsedResources = $bindable([]),
        hiddenCalendars = $bindable([]),
        search = $bindable(''),
        filter,
        labels: labelOverrides,
        slotMinutes = 30,
        slotHeight = 24,
        timelineSlotMinutes = 60,
        dayStartHour = 0,
        dayEndHour = 24,
        allDayRow = 'always',
        allDayMaxRows = 3,
        views = [],
        layouts = [],
        middleware = [],
        interactions = [],
        toolbar = true,
        creatable = true,
        editable = true,
        occurrenceEdit = 'ask',
        historyLimit = 0,
        allowOverlap = true,
        withinBusinessHours = false,
        canPlace,
        onEventClick,
        onSelectSlot,
        createPanel,
        draft = $bindable(null),
        sidebar = false,
        sidebarHeader,
        sidebarFooter,
        dragSources = [],
        sidebarOpen = $bindable(true),
        sidebarSide = 'start',
        sidebarBreakpoint = 1024,
        compactBreakpoint = 640,
        compactDays = 3,
        detail = 'popover',
        eventDetail,
        eventPanel,
        onMenu,
        toolbarActions,
        empty,
        onMutate,
        onConflict,
        onError,
        ui,
        class: className,
        dir,
        height,
        event: eventSnippet,
        cell,
        header,
        resourceHeader,
        resourceLabel,
        ...restProps
    }: Props<T> = $props()

    const clock = new SchedulerClock(() => timeZone)
    const announcer = new LiveAnnouncer()

    const mirrorToLoader: StoreMiddleware<T> = (next) => (patch) => {
        if (patch.type !== 'reset') loader?.apply(patch)
        next(patch)
    }
    const store = new EventStore<T>([...untrack(() => middleware), mirrorToLoader], () => ({
        weekStartsOn,
        timeZone,
        editable: occurrenceEdit !== false
    }))
    const interactionState: InteractionState<T> = new InteractionState<T>({
        root: () => ref,
        view: () => activeView,
        viewLabel: () => viewItems.find((item) => item.value === activeView)?.label ?? activeView,
        range: () => range,
        days: () => days,
        columns: () => columns,
        rows: () => rows,
        columnsPerRow: () => layoutContext.columnsPerRow,
        scale: () => scale,
        scheduler: () => context,
        slotMinutes: () => scale.slotMinutes,
        creatable: () => creatable,
        proposeCreate: () => createPanel !== undefined,
        selectSlot: (point) => onSelectSlot?.(slotSelection(point, scale.slotMinutes)),
        selectRange: proposeRange,
        findEvent: (eventId) => pipeline.find(eventId),
        isGone: (event) =>
            !source ||
            (!sourceLoading.pending && overlaps({ start: event.start, end: event.end }, range)),
        bookmark: () => {
            const from = date
            return () => (date = from)
        },
        events: () => visibleEvents,
        commit: commitPlaced,
        checkPlacement: refusalOf,
        undo: () => undoRedo.undo(),
        redo: () => undoRedo.redo(),
        step,
        navigate,
        announce: (message) => occurrences.announce(message)
    })
    const pipeline = new MutationPipeline<T>({
        store,
        timeZone: () => timeZone,
        handlers: () => ({ onMutate, onConflict, onError }),
        willRevert: (mutation) => {
            returnToPlace(mutation.eventId)
            const isCreated = !mutation.before && !mutation.after?.originalStart
            if (isCreated && interactionState.selectedEventId === mutation.eventId) {
                interactionState.selectedEventId = null
            }
            const subject = mutation.before ?? mutation.after
            if (subject) announcer.announce(announceReverted(subject, context))
        },
        willKeepServer: (mutation, server) => {
            returnToPlace(server.id)
            announcer.announce(announceConflict(server, context))
            history.overruled(mutation, server)
        },
        onRenamed: (from, to) => history.renamed(from, to),
        onDataReplaced: (replaced) => history.dataReplaced(replaced)
    })
    const history = new ChangeHistory<T>({
        limit: () => historyLimit,
        find: (eventId) => store.get(eventId) ?? loader?.find(eventId),
        replacements: (seriesId) => store.replacements(seriesId),
        start: (request) => pipeline.start(request)
    })
    const undoRedo = new UndoRedo<T>({
        history,
        isAllowed: () => editable,
        isBusy: () => interactionState.gesture.active || occurrences.open,
        refusalOf: (request) => refusalOf(request, { withinBusinessHours: false }),
        reveal,
        refused: (event, refusal) => announcer.announce(announceRefused(event, refusal, labels)),
        announce: (message) => announcer.announce(message),
        labels: () => labels
    })
    const occurrences: OccurrenceEditing<T> = new OccurrenceEditing<T>({
        mode: () => occurrenceEdit,
        store,
        weekStartsOn: () => weekStartsOn,
        newEventId: () => interactionState.nextEventId(),
        findEvent: (eventId) => pipeline.find(eventId),
        isPlaceable,
        save: (request, seen) => {
            keepFocus(request.eventId)
            history.commit(request, seen)
        },
        focusEvent: focusEventOrGrid,
        refuse: (event) => announcer.announce(labels.announce.notEditable(event)),
        setPreview: (preview) => interactionState.setPreview(preview),
        announce: (message) => announcer.announce(message),
        cancelledMessage: () => labels.announce.cancelled
    })
    syncBoundEvents({
        store,
        events: () => events,
        write: (next) => (events = next),
        timeZone: () => timeZone,
        enabled: () => !source
    })

    let inheritedDirection = $state<'ltr' | 'rtl'>('ltr')
    let rootWidth = $state(0)
    const print = new PrintState({
        root: () => ref,
        width: () => rootWidth,
        onEnd: () => (rootWidth = ref?.clientWidth ?? rootWidth)
    })
    const compact = $derived(print.width > 0 && print.width < compactBreakpoint)
    const detailMode = $derived(detail === 'popover' && compact ? 'slideover' : detail)

    const anchor = $derived(date ? toZoned(date, timeZone) : clock.today)
    const labels = $derived(mergeLabels(labelOverrides))
    const builtinViews = createBuiltinViews<T>()
    const builtinInteractions = createBuiltinInteractions<T>(interactionState.gesture)
    const customViews = $derived(views)
    const customLayouts = $derived(layouts)
    const customInteractions = $derived(interactions)
    const registry = $derived(
        createRegistry<T>({
            views: [...builtinViews, ...customViews],
            layouts: customLayouts,
            interactions: [...builtinInteractions, ...customInteractions]
        })
    )
    const definition = $derived(resolveView(registry, view, DEFAULT_VIEW))
    const activeView = $derived(definition.name)
    const View = $derived(definition.component)
    const isTimeline = $derived(definition.byResource === 'rows')
    const context: SchedulerContext = {
        get timeZone() {
            return timeZone
        },
        get locale() {
            return locale
        },
        get weekStartsOn() {
            return weekStartsOn
        },
        get dayCount() {
            return dayCount ?? (compact && compactDays ? compactDays : undefined)
        },
        get hour12() {
            return hour12
        },
        get businessHours() {
            return businessHours
        },
        get holidays() {
            return holidays
        },
        get calendars() {
            return calendars
        },
        get weekNumbers() {
            return weekNumbers
        },
        get hiddenDays() {
            return hidden
        },
        get allDayRow() {
            return allDayRow
        },
        get allDayMaxRows() {
            return allDayMaxRows
        },
        get editable() {
            return editable
        },
        get direction() {
            return dir === 'rtl' || dir === 'ltr' ? dir : inheritedDirection
        },
        get compact() {
            return compact
        },
        get printing() {
            return print.active
        },
        get labels() {
            return labels
        },
        get now() {
            return clock.now
        }
    }
    const range = $derived(definition.range(anchor, context))
    const hidden = $derived(normalizeHiddenDays(hiddenDays))
    const allDays = $derived(eachDay(range))
    const days = $derived(definition.layout === 'list' ? allDays : visibleDays(allDays, hidden))
    const scaleOptions = $derived({
        slotMinutes: isTimeline ? timelineSlotMinutes : slotMinutes,
        slotHeight,
        startHour: dayStartHour,
        endHour: dayEndHour
    })
    const scale = $derived(
        print.active
            ? createFittedTimeScale(scaleOptions, PRINTED_DAY_HEIGHT)
            : createTimeScale(scaleOptions)
    )
    const shownRange = $derived(visibleRange(range, days))
    const fullTitle = $derived(
        definition.title?.(anchor, shownRange, context) ?? formatDayRange(shownRange, locale)
    )
    const title = $derived(
        (compact ? definition.shortTitle?.(anchor, shownRange, context) : undefined) ?? fullTitle
    )
    const eventFilter = $derived(createEventFilter({ hiddenCalendars, search, locale, filter }))
    const visibleEvents = $derived(store.query(range).filter(eventFilter))
    const nodes = $derived(resourceNodes(resources ?? []))
    const leaves = $derived(nodes.filter(({ hasChildren }) => !hasChildren))
    const isSplit = $derived(definition.byResource === 'columns' && leaves.length > 0)
    const placeIds = $derived(
        new Set((isTimeline ? nodes : leaves).map(({ resource }) => resource.id))
    )
    const hasUnassigned = $derived(
        (isSplit || isTimeline) &&
            unassigned &&
            visibleEvents.some((event) => !placeIds.has(event.resourceId ?? ''))
    )
    const columns = $derived(
        isSplit ? resourceColumns({ days, leaves, unassigned: hasUnassigned }) : undefined
    )
    const rows = $derived(
        isTimeline
            ? resourceRows({
                  nodes,
                  collapsed: new Set(collapsedResources),
                  unassigned: hasUnassigned || nodes.length === 0
              })
            : undefined
    )
    const viewItems = $derived(
        registry.views
            .filter((v) => !v.byResource || resources !== undefined || v.name === activeView)
            .map((v) => ({ value: v.name, label: v.label ?? viewLabel(labels, v.name) }))
    )
    const loader = $derived(source ? createSourceLoader(source, () => timeZone) : null)
    const sourceLoading = new SourceLoading<T>({
        loader: () => loader,
        range: () => range,
        store,
        onError: (error) => onLoadError?.(error)
    })
    $effect(() => {
        void source
        return () => history.clear()
    })

    const layoutContext = $derived({
        scale,
        days,
        columns,
        rows,
        columnsPerRow: visibleColumns(definition.columnsPerRow, days.length, allDays.length),
        scheduler: context
    })
    const keepPositions = createPositionMemo<T>()
    const positioned = $derived(
        keepPositions(
            registry.layout(definition.layout).layout(visibleEvents, range, layoutContext)
        )
    )
    $effect(() => {
        void positioned
        interactionState.invalidateColumns()
    })
    const viewPreview = $derived(
        interactionState.preview
            ? {
                  ...interactionState.preview,
                  positioned: registry
                      .layout(definition.layout)
                      .layout([interactionState.preview.event], range, layoutContext)
              }
            : null
    )

    const readDirection: Attachment<HTMLElement> = (node) => {
        inheritedDirection = getComputedStyle(node).direction === 'rtl' ? 'rtl' : 'ltr'
    }

    const gridAttachment = $derived(
        composeAttachments(
            registry.interactions.map((plugin) => plugin.attach(interactionState.context))
        )
    )

    const eventAttachment = $derived((position: PositionedEvent<T>): Attachment<HTMLElement> =>
        composeAttachments(
            registry.interactions.flatMap((plugin) =>
                plugin.attachEvent ? [plugin.attachEvent(interactionState.context, position)] : []
            )
        )
    )

    const viewInteractions: ViewProps<T>['interactions'] = $derived({
        grid: gridAttachment,
        event: eventAttachment
    })

    const snippets: ViewProps<T>['snippets'] = $derived({
        event: eventSnippet,
        cell,
        header,
        resourceHeader,
        resourceLabel,
        empty,
        detail: eventDetail
    })

    function returnToPlace(eventId: string) {
        const root = ref
        if (!root) return
        const from = captureEvent(root, eventId)
        void tick().then(() => {
            if (ref === root) playReturn(root, eventId, from)
        })
    }

    const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
    const panel = new SidebarState({
        width: () => print.width,
        breakpoint: () => sidebarBreakpoint,
        open: () => sidebarOpen,
        setOpen: (open) => (sidebarOpen = open),
        reducedMotion: () => reducedMotion.matches
    })
    const allEvents = $derived.by(() => {
        void store.version
        return store.all().filter(eventFilter)
    })
    const toolbarProps: ToolbarSnippetProps = {
        get title() {
            return title
        },
        get date() {
            return anchor
        },
        get range() {
            return range
        },
        get view() {
            return activeView
        },
        get views() {
            return viewItems.map((item) => ({ name: item.value, label: item.label }))
        },
        get scheduler() {
            return context
        },
        get sidebarOpen() {
            return panel.expanded
        },
        get compact() {
            return compact
        },
        get canUndo() {
            return undoRedo.canUndo
        },
        get canRedo() {
            return undoRedo.canRedo
        },
        undo,
        redo,
        step,
        today: goToday,
        navigate,
        setView,
        toggleSidebar
    }
    const sidebarProps: SidebarSnippetProps<T> = {
        get date() {
            return anchor
        },
        get view() {
            return activeView
        },
        get range() {
            return range
        },
        get events() {
            return allEvents
        },
        get scheduler() {
            return context
        },
        get docked() {
            return panel.docked
        },
        navigate: (next, name) => {
            navigate(next, name)
            panel.afterNavigate()
        },
        close: () => panel.close()
    }
    const slideoverSide = $derived(
        (sidebarSide === 'start') === (context.direction === 'ltr') ? 'left' : 'right'
    )

    function toggleSidebar() {
        if (sidebar) panel.toggle()
        onMenu?.()
    }

    let panelEvent = $state.raw<SchedulerEvent<T> | null>(null)
    let panelOpen = $state(false)
    const currentPanelEvent = $derived(panelEvent ? findEvent(panelEvent.id) : null)
    const panelSide = $derived(context.direction === 'rtl' ? 'left' : 'right')

    function findEvent(eventId: string) {
        return visibleEvents.find((item) => item.id === eventId) ?? pipeline.find(eventId) ?? null
    }

    function selectEvent(eventId: string | null) {
        interactionState.selectedEventId = eventId
        const clicked = eventId === null ? null : findEvent(eventId)
        if (!clicked) return
        onEventClick?.(clicked)
        if (detailMode !== 'slideover') return
        panelEvent = clicked
        panelOpen = true
    }

    function closePanel() {
        panelOpen = false
    }

    function leavePanel(event: Event) {
        if (currentPanelEvent || !ref) return
        event.preventDefault()
        focusGrid(ref)
    }

    function openPanel(eventId: string) {
        const target = findEvent(eventId)
        if (!target) return
        panelEvent = target
        panelOpen = true
    }

    function proposeRange(selection: SlotSelection) {
        onSelectSlot?.(selection)
        if (createPanel) draft = selection
    }

    function closeDraft() {
        draft = null
    }

    function refusalOf(
        request: MutationRequest<T>,
        rules?: Partial<Pick<PlacementRules<T>, 'withinBusinessHours'>>
    ) {
        return checkPlacement(request, {
            rules: { allowOverlap, withinBusinessHours, canPlace, ...rules },
            timeZone,
            weekStartsOn,
            businessHours,
            holidays,
            range,
            query: (span) => store.query(span),
            replacements: (seriesId) => store.replacements(seriesId)
        })
    }

    export function undo(): boolean {
        return undoRedo.undo()
    }

    export function redo(): boolean {
        return undoRedo.redo()
    }

    function reveal(event: SchedulerEvent<T>, { eventId, after }: MutationRequest<T>) {
        if (after === null && interactionState.selectedEventId === eventId) {
            interactionState.selectedEventId = null
        }
        if (overlaps(event, range)) returnToPlace(eventId)
        else navigate(toZoned(event.start, timeZone))
    }

    function commitPlaced(request: MutationRequest<T>): boolean {
        return isPlaceable(request) && occurrences.commit(request)
    }

    function isPlaceable(request: MutationRequest<T>): boolean {
        const refusal = refusalOf(request)
        if (refusal && request.after) {
            announcer.announce(announceRefused(request.after, refusal, labels))
            return false
        }
        return true
    }

    function focusEvent(eventId: string) {
        const chip = ref?.querySelector<HTMLElement>(`[data-sch-event-id="${CSS.escape(eventId)}"]`)
        chip?.focus({ preventScroll: true })
    }

    function isFocusLost(): boolean {
        const page = ref?.ownerDocument
        return page !== undefined && page.activeElement === page.body
    }

    function focusEventOrGrid(eventId: string) {
        focusEvent(eventId)
        if (ref && isFocusLost()) focusGrid(ref)
    }

    function keepFocus(eventId: string) {
        void tick().then(() => {
            if (isFocusLost()) focusEventOrGrid(eventId)
        })
    }

    function createEvent(input: NewEventInput<T>): boolean {
        const after = normalizeEvent(
            { ...input, id: input.id ?? interactionState.nextEventId() },
            timeZone
        )
        if (!commitPlaced({ kind: 'create', eventId: after.id, before: null, after })) return false
        announcer.announce(labels.announce.created(after))
        return true
    }

    function updateEvent(eventId: string, changes: EventChanges<T>): boolean {
        const before = findEvent(eventId)
        if (!before || !isEditable(before, editable)) return false
        const after = normalizeEvent({ ...before, ...changes, id: eventId }, timeZone)
        if (!commitPlaced({ kind: 'update', eventId, before, after })) return false
        occurrences.announce(labels.announce.updated(after))
        return true
    }

    function deleteEvent(eventId: string) {
        const before = findEvent(eventId)
        if (!before || !isEditable(before, editable)) return
        if (!occurrences.commit({ kind: 'delete', eventId, before, after: null })) return
        const isSelected = interactionState.selectedEventId === eventId
        if (isSelected && !occurrences.open) interactionState.selectedEventId = null
        occurrences.announce(labels.announce.deleted(before))
    }

    function navigate(next: ZonedDateTime, name?: string) {
        date = next
        if (name && registry.hasView(name)) view = name
    }

    function step(direction: 1 | -1) {
        date = definition.step(anchor, direction, context)
    }

    function toggleResource(resourceId: string) {
        collapsedResources = collapsedResources.includes(resourceId)
            ? collapsedResources.filter((id) => id !== resourceId)
            : [...collapsedResources, resourceId]
    }

    function goToday() {
        date = clock.today
    }

    function setView(name: string) {
        if (registry.hasView(name)) view = name
    }

    const overrides = $derived(ui ?? {})

    const classes = $derived.by(() => {
        const slots = schedulerVariants()
        return {
            root: slots.root({
                class: [
                    config.slots.root,
                    className,
                    overrides.root,
                    print.active ? slots.printing() : ''
                ]
            }),
            customToolbar: slots.customToolbar(),
            printTitle: slots.printTitle({
                class: [config.slots.printTitle, overrides.printTitle]
            }),
            toolbar: slots.toolbar({ class: [config.slots.toolbar, overrides.toolbar] }),
            body: slots.body({
                class: [
                    config.slots.body,
                    overrides.body,
                    sidebarSide === 'end' ? slots.bodyReversed() : ''
                ]
            }),
            sidebar: slots.sidebar({
                class: [
                    config.slots.sidebar,
                    overrides.sidebar,
                    sidebarSide === 'end' ? slots.sidebarEnd() : ''
                ]
            }),
            sidebarScroll: slots.sidebarScroll({
                class: [config.slots.sidebarScroll, overrides.sidebarScroll]
            }),
            slideoverOverlay: slots.slideoverOverlay({
                class: [config.slots.slideoverOverlay, overrides.slideoverOverlay]
            }),
            slideover: slots.slideover({ class: [config.slots.slideover, overrides.slideover] }),
            detailPanel: slots.detailPanel({
                class: [config.slots.detailPanel, overrides.detailPanel]
            }),
            slideoverBody: slots.slideoverBody({
                class: [config.slots.slideoverBody, overrides.slideoverBody]
            }),
            view: slots.view({ class: [config.slots.view, overrides.view] }),
            loading: slots.loading({ class: [config.slots.loading, overrides.loading] })
        }
    })
</script>

<div
    bind:this={ref}
    {...restProps}
    {dir}
    {@attach readDirection}
    bind:clientWidth={rootWidth}
    class={classes.root}
    style:height={typeof height === 'number' ? `${height}px` : height}
    data-sch-scheduler
    data-sch-view={activeView}
    onscrollcapture={() => interactionState.invalidateColumns()}
>
    {#if toolbar === true}
        <Toolbar
            {title}
            view={activeView}
            views={viewItems}
            {labels}
            {compact}
            class={classes.toolbar}
            onToday={goToday}
            onStep={step}
            onView={setView}
            onMenu={sidebar || onMenu ? toggleSidebar : undefined}
            menuOpen={sidebar ? panel.expanded : undefined}
            actions={toolbarActions}
            actionProps={toolbarProps}
        />
    {:else if toolbar}
        <div class={classes.customToolbar}>{@render toolbar(toolbarProps)}</div>
    {/if}
    <h2 class={classes.printTitle} data-sch-print-title>{fullTitle}</h2>
    <div class={classes.body}>
        {#if sidebar && panel.docked && sidebarOpen}
            <aside
                class={classes.sidebar}
                data-sch-sidebar
                transition:slide={panel.transition()}
                onintroend={() => panel.settled()}
                onoutroend={() => panel.settled()}
            >
                <ScrollArea class={classes.sidebarScroll} dir={context.direction}>
                    {@render sidebarContent()}
                </ScrollArea>
            </aside>
        {/if}
        <div class={classes.view}>
            <View
                view={activeView}
                {anchor}
                {range}
                {days}
                {columns}
                {rows}
                onToggleResource={toggleResource}
                columnsPerRow={layoutContext.columnsPerRow}
                events={visibleEvents}
                scheduler={context}
                {scale}
                {positioned}
                {snippets}
                preview={print.active ? null : viewPreview}
                focus={print.active ? null : interactionState.focus}
                selectedEventId={print.active ? null : interactionState.selectedEventId}
                onSelectEvent={selectEvent}
                detailPopover={detailMode === 'popover'}
                onDeleteEvent={deleteEvent}
                onOpenEvent={eventPanel && detailMode === 'popover' ? openPanel : undefined}
                {navigate}
                interactions={viewInteractions}
                loading={sourceLoading.pending}
            />
            {#if sourceLoading.loading}
                <div class={classes.loading} aria-busy="true">
                    <Progress size="xs" />
                </div>
            {/if}
        </div>
    </div>
    {#if sidebar && !panel.docked}
        <Slideover
            bind:open={panel.overlayOpen}
            side={slideoverSide}
            title={labels.sidebar}
            portal={false}
            preventScroll={false}
            ui={{
                overlay: classes.slideoverOverlay,
                content: classes.slideover,
                body: classes.slideoverBody
            }}
        >
            {#snippet body()}
                <div data-sch-sidebar>
                    {@render sidebarContent()}
                </div>
            {/snippet}
        </Slideover>
    {/if}
    {#if createPanel}
        <CreatePanel
            {draft}
            scheduler={context}
            side={panelSide}
            overlayClass={classes.slideoverOverlay}
            contentClass={classes.detailPanel}
            panel={createPanel}
            onClose={closeDraft}
            onCreate={createEvent}
        />
    {/if}
    {#if panelEvent && (detailMode === 'slideover' || eventPanel)}
        <EventPanel
            event={currentPanelEvent ?? panelEvent}
            open={panelOpen && currentPanelEvent !== null}
            scheduler={context}
            side={panelSide}
            overlayClass={classes.slideoverOverlay}
            contentClass={classes.detailPanel}
            detail={eventDetail}
            panel={eventPanel}
            onClose={closePanel}
            onReturnFocus={leavePanel}
            onDelete={deleteEvent}
            onUpdate={updateEvent}
        />
    {/if}
    {#if occurrences.question}
        <OccurrenceQuestion
            open={occurrences.open}
            deletes={occurrences.question.request.after === null}
            eventTitle={occurrences.question.request.before.title}
            scopes={occurrences.question.scopes}
            scheduler={context}
            onAnswer={(scope) => occurrences.answer(scope)}
            onCancel={() => occurrences.cancel()}
            onClosed={() => occurrences.closed()}
        />
    {/if}
    <div class="sr-only" aria-live="polite" aria-atomic="true">{announcer.message}</div>
</div>

{#snippet sidebarContent()}
    {#if sidebar === true}
        <DefaultSidebar
            sidebar={sidebarProps}
            {calendars}
            bind:hiddenCalendars
            bind:search
            {dragSources}
            header={sidebarHeader}
            footer={sidebarFooter}
        />
    {:else if sidebar}
        {@render sidebar(sidebarProps)}
    {/if}
{/snippet}

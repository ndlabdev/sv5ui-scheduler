import { tv } from 'tailwind-variants'

export const timelineGridVariants = tv({
    slots: {
        root: [
            'bg-surface text-on-surface flex h-full min-h-0 flex-col overflow-hidden',
            'print:block print:h-auto print:overflow-visible',
            'data-[sch-gesture=move]:**:cursor-grabbing data-[sch-gesture=move]:cursor-grabbing',
            'data-sch-refused:cursor-not-allowed! data-sch-refused:**:cursor-not-allowed!'
        ],
        surface: 'group/surface relative min-h-0 flex-1 select-none',
        scroll: 'h-full print:h-auto',
        content: 'relative print:table print:w-full print:min-w-0! print:table-fixed',
        headerGroup: 'contents print:table-header-group print:break-inside-avoid',
        bodyGroup: 'contents print:table-row-group',
        header: 'border-outline-variant/60 bg-surface sticky top-0 z-40 flex border-b print:static',
        corner: [
            'border-outline-variant/60 bg-surface sticky start-0 z-10 flex shrink-0 items-end gap-2 print:static',
            'border-e px-3 pb-2'
        ],
        zoneName:
            'text-on-surface-variant max-w-full truncate text-[10px] leading-none tabular-nums',
        weekNumber: 'text-on-surface-variant text-[10px] font-medium tabular-nums',
        days: 'grid min-w-0 flex-1',
        dayHeader: 'border-outline-variant/60 min-w-0 border-e py-2',
        dayTitle: 'print:static sticky flex w-fit max-w-full items-center gap-1.5 px-2',
        dayTitleNarrow: 'mx-auto w-full flex-col gap-0.5 px-0 text-center',
        weekday: 'text-on-surface-variant text-[11px] font-medium uppercase',
        dayNumber:
            'text-on-surface flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs font-semibold',
        dayNumberToday: 'bg-primary text-on-primary',
        dayNumberAnchor: 'text-primary ring-primary ring-1 ring-inset',
        holidayTitle: 'text-tertiary truncate text-[10px] leading-none font-medium',
        ticks: 'relative mt-1 h-3',
        tick: 'text-on-surface-variant absolute top-0 ps-1 text-[10px] leading-3 whitespace-nowrap tabular-nums',
        body: 'relative focus-visible:outline-none print:h-auto!',
        backdrop: 'pointer-events-none absolute inset-y-0 end-0 grid',
        printedLines: 'stroke-outline-variant/35 absolute inset-0 size-full rtl:-scale-x-100',
        day: 'border-outline-variant/60 relative border-e',
        holiday: 'bg-surface-container-low/70',
        today: 'bg-primary/5',
        closed: 'bg-surface-container-low/60 absolute inset-y-0',
        overlay: 'pointer-events-none absolute inset-y-0 end-0',
        row: [
            'border-outline-variant/60 absolute inset-x-0 flex border-b',
            'print:relative print:top-auto! print:break-inside-avoid'
        ],
        label: [
            'border-outline-variant/60 bg-surface sticky start-0 z-30 shrink-0 overflow-hidden print:static',
            'border-e'
        ],
        labelContent: 'flex h-[43px] min-w-0 items-center gap-1 pe-2',
        labelTitle: 'text-on-surface min-w-0 truncate text-sm',
        labelParent: 'font-semibold',
        labelIcon: 'rtl:-scale-x-100',
        labelSpacer: 'size-7 shrink-0',
        lanes: 'relative min-w-0 flex-1',
        cell: 'absolute inset-y-0',
        background: [
            'bg-surface-container-highest/70 text-on-surface-variant pointer-events-none absolute inset-y-0',
            'truncate px-2 py-1 text-[11px] leading-none'
        ],
        busy: 'bg-secondary/35 pointer-events-none absolute rounded-sm',
        event: 'absolute min-w-0 cursor-pointer px-px **:cursor-pointer',
        eventDraggable: [
            'cursor-grab **:cursor-grab',
            'data-[sch-edge=x]:cursor-ew-resize data-[sch-edge=x]:**:cursor-ew-resize'
        ],
        chip: 'h-full overflow-clip',
        chipTitle: 'sticky start-54 print:static',
        chipTitleCompact: 'start-30',
        ghost: [
            'pointer-events-none absolute z-20 min-w-0 px-px',
            'transition-[top,inset-inline-start,width] duration-75 ease-out motion-reduce:transition-none'
        ],
        ghostChip: 'ring-primary h-full shadow-lg ring-2',
        focusRing: [
            'ring-primary pointer-events-none invisible absolute z-10 rounded-sm ring-2 ring-inset',
            'group-has-[[data-sch-focus-target]:focus-visible]/surface:visible print:hidden'
        ],
        now: 'bg-error absolute inset-y-0 z-20 w-px print:hidden',
        emptyLayer:
            'pointer-events-none absolute inset-0 z-10 flex items-center justify-center p-4',
        empty: 'bg-surface-container-high text-on-surface-variant rounded-full px-3 py-1 text-xs whitespace-nowrap',
        emptyCustom: 'max-h-full max-w-full'
    },
    variants: {
        refused: {
            true: {
                ghostChip: 'outline-error outline-2 outline-offset-1 outline-dashed ring-0'
            }
        }
    }
})

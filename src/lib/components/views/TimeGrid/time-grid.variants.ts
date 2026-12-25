import { tv } from 'tailwind-variants'

export const timeGridVariants = tv({
    slots: {
        root: [
            'bg-surface text-on-surface @container flex h-full min-h-0 flex-col overflow-hidden',
            'print:block print:h-auto print:break-inside-avoid print:overflow-visible',
            'data-[sch-gesture=move]:**:cursor-grabbing data-[sch-gesture=move]:cursor-grabbing',
            'data-sch-refused:cursor-not-allowed! data-sch-refused:**:cursor-not-allowed!'
        ],
        dayTitle:
            'border-outline-variant/60 flex shrink-0 flex-col gap-0.5 border-b px-4 py-3 sm:px-6',
        dayTitleWeekday: 'text-on-surface-variant text-xs font-medium tracking-wide uppercase',
        dayTitleRow: 'flex items-center gap-2',
        dayTitleDate: 'text-on-surface truncate text-xl font-semibold',
        dayTitleZone: 'text-on-surface-variant ms-auto text-xs tabular-nums',
        todayBadge: 'rounded-full',
        header: 'border-outline-variant/60 grid shrink-0 border-b',
        gutterSpacer: 'flex flex-col items-center justify-end gap-0.5 pb-2',
        zoneName:
            'text-on-surface-variant max-w-full truncate text-[10px] leading-none tabular-nums',
        dayHeader: [
            'border-outline-variant/60 flex min-w-0 flex-col items-center border-s px-2 py-2 text-center'
        ],
        holidayColumn: 'bg-surface-container-low/70',
        todayColumn: 'bg-primary/5',
        holidayTitle: 'text-tertiary mt-1 max-w-full truncate text-[10px] leading-none font-medium',
        weekNumber: 'text-on-surface-variant text-[10px] font-medium tabular-nums',
        weekday: 'text-on-surface-variant text-[11px] font-medium uppercase',
        dayNumber: [
            'text-on-surface mt-1 flex size-8 items-center justify-center rounded-full text-sm font-semibold',
            '@max-md:size-7 @max-md:text-xs'
        ],
        dayNumberToday: 'bg-primary text-on-primary',
        dayNumberAnchor: 'text-primary ring-primary ring-1 ring-inset',
        allDayRow:
            'border-outline-variant/60 bg-surface-container-low/40 grid shrink-0 border-b print:min-w-0!',
        allDayLabel: [
            'text-on-surface-variant flex items-center justify-end pe-2 text-[10px] font-medium tracking-wide uppercase'
        ],
        allDayMore: 'absolute inset-x-0.5 bottom-1.5 z-10 justify-center',
        allDayCells: 'relative grid',
        allDayCell: 'border-outline-variant/60 relative border-s',
        allDayEvents: 'pointer-events-none absolute inset-0 grid gap-y-1 py-1',
        allDayEvent: 'pointer-events-auto min-w-0 cursor-pointer px-0.5 **:cursor-pointer',
        allDayEventDraggable: [
            'cursor-grab **:cursor-grab',
            'data-[sch-edge=x]:cursor-ew-resize data-[sch-edge=x]:**:cursor-ew-resize'
        ],
        allDayEventLifted: 'invisible',
        allDayGhost: 'pointer-events-none z-20 min-w-0 px-0.5',
        resourceHeader: 'grid',
        resourceCorner: 'bg-surface sticky start-0 z-30 row-span-full print:static',
        resourceCell:
            'border-outline-variant/60 flex min-w-0 flex-col items-center justify-end border-s px-2 py-2 text-center print:px-0.5',
        resourceParent: 'border-outline-variant/60 border-b',
        resourceTitle: [
            'text-on-surface max-w-full truncate text-sm font-semibold',
            'print:text-xs print:wrap-anywhere print:whitespace-normal'
        ],
        resourceDay:
            'border-outline-variant/60 text-on-surface-variant truncate border-s px-2 pb-2 text-center text-[11px] font-medium',
        headerScroller:
            'border-outline-variant/60 shrink-0 overflow-hidden border-b print:overflow-visible print:*:min-w-0!',
        allDayScroller: 'shrink-0 overflow-hidden print:overflow-visible',
        unsplit: 'contents',
        pinnedLabel: 'bg-surface-container-low sticky start-0 z-30 print:static',
        pinnedGutter: 'bg-surface sticky start-0 z-30 print:relative',
        surface: 'group/surface flex min-h-0 flex-1 flex-col select-none print:block',
        body: 'relative min-h-0 flex-1',
        scroll: 'h-full print:h-auto',
        bodyGrid: 'grid pb-2 print:min-w-0!',
        gutter: 'relative',
        hourLabel:
            'text-on-surface-variant absolute end-2 -translate-y-1/2 text-[11px] leading-none tabular-nums select-none',
        hourStrong: 'text-on-surface-variant font-medium',
        hourFaint: 'text-outline',
        columns: 'relative grid focus-visible:outline-none',
        printedLines: 'stroke-outline-variant/45 absolute inset-0 size-full',
        column: 'border-outline-variant/60 relative border-s',
        offHours: 'bg-surface-container-low/60 pointer-events-none absolute inset-x-0',
        background: [
            'bg-surface-container-highest/70 text-on-surface-variant pointer-events-none absolute inset-x-0',
            'truncate px-2 py-1 text-[11px] leading-none'
        ],
        events: 'absolute inset-0',
        event: 'absolute min-w-0 cursor-pointer px-0.5 pb-0.5 **:cursor-pointer',
        eventDraggable: [
            'cursor-grab **:cursor-grab',
            'data-[sch-edge=y]:cursor-ns-resize data-[sch-edge=y]:**:cursor-ns-resize'
        ],
        ghost: [
            'pointer-events-none absolute z-20 min-w-0 px-0.5 pb-0.5',
            'transition-[top,height,inset-inline-start,width] duration-75 ease-out motion-reduce:transition-none'
        ],
        ghostChip: 'ring-primary shadow-lg ring-2',
        focusRing: [
            'ring-primary pointer-events-none invisible absolute inset-x-0 z-10 scroll-ms-16 rounded-sm ring-2 ring-inset',
            'group-has-[[role=application]:focus-visible]/surface:visible print:hidden'
        ],
        nowLine: 'pointer-events-none absolute inset-x-0 z-20 flex items-center print:hidden',
        nowDot: 'bg-error -ms-1 size-2 shrink-0 rounded-full',
        nowRule: 'bg-error h-px flex-1',
        nowLabel: [
            'text-error absolute end-2 z-20 -translate-y-1/2 text-[10px] leading-none font-semibold tabular-nums print:hidden'
        ],
        emptyLayer:
            'pointer-events-none absolute inset-0 z-10 flex items-center justify-center p-4 ps-20',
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

export type TimeGridSlots = keyof ReturnType<typeof timeGridVariants>

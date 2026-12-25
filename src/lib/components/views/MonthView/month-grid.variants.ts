import { tv } from 'tailwind-variants'

export const monthGridVariants = tv({
    slots: {
        root: [
            'bg-surface text-on-surface @container flex h-full min-h-0 flex-col overflow-hidden',
            'print:table print:h-auto print:w-full print:table-fixed print:overflow-visible',
            'data-[sch-gesture=move]:**:cursor-grabbing data-[sch-gesture=move]:cursor-grabbing',
            'data-sch-refused:cursor-not-allowed! data-sch-refused:**:cursor-not-allowed!'
        ],
        headerGroup: 'contents print:table-header-group print:break-inside-avoid',
        bodyGroup: 'contents print:table-row-group',
        header: 'border-outline-variant/60 grid shrink-0 border-b',
        weekday: [
            'text-on-surface-variant truncate px-3 py-2 text-start text-[11px] font-semibold tracking-wider uppercase',
            '@max-md:px-1 @max-md:text-center @max-md:text-[10px]'
        ],
        body: 'relative grid min-h-0 flex-1 overflow-y-auto select-none focus-visible:outline-none print:overflow-visible',
        row: 'relative grid min-h-0 print:break-inside-avoid',
        cells: 'grid min-h-0',
        cell: 'border-outline-variant/60 relative flex min-w-0 flex-col overflow-hidden border-e border-b p-1.5',
        cellLast: 'border-e-0',
        cellHoliday: 'bg-surface-container-low/70',
        cellTodayColumn: 'bg-primary/5',
        cellFocus:
            'ring-primary ring-inset [[role=application]:focus-visible_&]:ring-2 print:ring-0!',
        cellHeader: 'relative z-10 flex shrink-0 items-start justify-between gap-1',
        cellLead: 'flex min-w-0 items-center gap-1',
        weekNumber:
            'text-on-surface-variant shrink-0 text-[10px] leading-6 font-medium tabular-nums',
        holidayTitle: 'text-tertiary truncate text-[10px] leading-6 font-medium',
        dayNumber: 'text-on-surface inline-flex px-1 text-xs leading-6 font-semibold tabular-nums',
        dayNumberOutside: 'text-on-surface-variant font-normal',
        dayNumberAnchor: [
            'text-primary ring-primary flex size-6 items-center justify-center rounded-full px-0 ring-1 ring-inset'
        ],
        dayNumberToday: [
            'bg-primary text-on-primary flex size-6 items-center justify-center rounded-full px-0'
        ],
        cellHeaderCompact: 'static',
        moreCompact: 'absolute inset-x-1 bottom-1 z-10 justify-center',
        events: 'pointer-events-none absolute inset-x-0 grid',
        event: 'pointer-events-auto min-w-0 cursor-pointer px-1.5 pt-1 **:cursor-pointer',
        eventDraggable: [
            'cursor-grab **:cursor-grab',
            'data-[sch-edge=x]:cursor-ew-resize data-[sch-edge=x]:**:cursor-ew-resize'
        ],
        eventLifted: 'invisible',
        ghost: [
            'pointer-events-none absolute z-20 min-w-0 px-1.5 pt-1',
            'transition-[top,inset-inline-start,width] duration-75 ease-out motion-reduce:transition-none'
        ],
        ghostChip: 'ring-primary shadow-lg ring-2'
    },
    variants: {
        refused: {
            true: {
                ghostChip: 'outline-error outline-2 outline-offset-1 outline-dashed ring-0'
            }
        }
    }
})

export type MonthGridSlots = keyof ReturnType<typeof monthGridVariants>

import { tv } from 'tailwind-variants'

export const agendaListVariants = tv({
    slots: {
        root: 'bg-surface text-on-surface @container h-full min-h-0 print:h-auto',
        scroll: 'h-full print:h-auto',
        list: 'pb-6 print:pb-0',
        group: 'print:table print:w-full print:table-fixed',
        headerGroup: 'contents print:table-header-group print:break-inside-avoid',
        rowGroup: 'contents print:table-row-group',
        item: 'print:break-inside-avoid',
        empty: 'flex h-full items-center justify-center p-8',
        groupHeader: [
            'bg-surface/95 border-outline-variant/60 sticky top-0 z-10 flex flex-wrap items-center gap-x-3 gap-y-1',
            'border-b px-4 py-2.5 backdrop-blur sm:px-6 print:static print:backdrop-blur-none'
        ],
        groupDate: 'text-on-surface text-sm font-bold tracking-wide uppercase',
        todayBadge: 'rounded-full',
        groupHoliday: 'text-tertiary text-xs font-medium',
        groupMeta: 'text-on-surface-variant text-xs',
        rows: 'divide-outline-variant/40 divide-y',
        row: [
            'hover:bg-surface-container-low/60 flex w-full items-stretch gap-4 px-4 py-3 text-start sm:px-6',
            'focus-visible:ring-primary transition-colors focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset'
        ],
        rowSelected: 'bg-surface-container',
        time: 'w-20 shrink-0 pt-0.5 text-end',
        start: 'text-on-surface block text-sm font-semibold whitespace-nowrap tabular-nums',
        end: 'text-on-surface-variant block text-xs whitespace-nowrap tabular-nums',
        arrow: 'inline-block rtl:-scale-x-100',
        bar: 'w-1 shrink-0 rounded-full',
        body: 'min-w-0 flex-1',
        title: 'text-on-surface truncate text-sm font-semibold'
    }
})

export type AgendaListSlots = keyof ReturnType<typeof agendaListVariants>

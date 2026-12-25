import { tv } from 'tailwind-variants'

export const schedulerVariants = tv({
    slots: {
        root: [
            'bg-surface text-on-surface relative flex h-full min-h-0 flex-col overflow-clip',
            'print:block print:h-auto! print:max-h-none! print:overflow-visible',
            '[-webkit-print-color-adjust:exact] [print-color-adjust:exact]'
        ],
        printing: '**:transition-none!',
        toolbar: [
            'border-outline-variant flex shrink-0 flex-wrap items-center gap-2 border-b px-3 py-2',
            'print:hidden'
        ],
        customToolbar: 'contents print:hidden',
        printTitle:
            'text-on-surface hidden pb-3 text-lg font-semibold print:block print:break-after-avoid',
        body: 'flex min-h-0 flex-1 print:block',
        bodyReversed: 'flex-row-reverse',
        sidebar: [
            'bg-surface-container-lowest border-outline-variant/60 flex w-72 shrink-0 flex-col',
            'border-e print:hidden'
        ],
        sidebarScroll: 'min-h-0 w-72 flex-1',
        sidebarEnd: 'border-s border-e-0',
        slideoverOverlay: 'absolute print:hidden',
        slideover: 'absolute w-80 max-w-full print:hidden',
        slideoverBody: 'p-0 sm:p-0',
        detailPanel: 'absolute w-96 max-w-full print:hidden',
        view: 'relative min-h-0 min-w-0 flex-1',
        loading: 'pointer-events-none absolute inset-x-0 top-0 z-20 print:hidden'
    }
})

export type SchedulerSlots = Exclude<
    keyof ReturnType<typeof schedulerVariants>,
    'bodyReversed' | 'sidebarEnd' | 'printing' | 'customToolbar'
>

export const schedulerDefaults = {
    defaultVariants: {},
    slots: {} as Partial<Record<SchedulerSlots, string>>
}

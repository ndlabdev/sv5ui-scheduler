import { tv } from 'tailwind-variants'

export const eventOverflowVariants = tv({
    slots: {
        trigger: 'inline-flex print:hidden',
        more: [
            'bg-on-surface/5 text-on-surface-variant hover:bg-on-surface/10 active:bg-on-surface/10 cursor-pointer rounded-full',
            'px-1.5 py-0.5 text-[10px] leading-none font-semibold',
            'focus-visible:ring-primary focus-visible:ring-2 focus-visible:outline-none'
        ],
        panel: 'w-60 max-w-[calc(100vw-1rem)] p-2 print:hidden',
        title: [
            'text-on-surface-variant px-1 pb-1.5 text-[11px] font-semibold tracking-wider uppercase'
        ],
        list: 'flex flex-col gap-1'
    }
})

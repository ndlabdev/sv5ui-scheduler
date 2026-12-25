import { tv } from 'tailwind-variants'

export const occurrenceQuestionVariants = tv({
    slots: {
        overlay: 'print:hidden',
        content: 'print:hidden',
        footer: 'justify-end'
    }
})

import type { SchedulerLabels } from '../../types/labels.types.js'
import { en } from '../../locales/en.js'

export type PartialLabels = Partial<Omit<SchedulerLabels, 'announce' | 'recurring'>> & {
    recurring?: Partial<SchedulerLabels['recurring']>
    announce?: Partial<SchedulerLabels['announce']>
}

export const defaultLabels: SchedulerLabels = en

export function mergeLabels(overrides: PartialLabels | undefined): SchedulerLabels {
    if (!overrides) return defaultLabels
    const { announce, recurring, ...rest } = overrides
    return {
        ...defaultLabels,
        ...rest,
        recurring: { ...defaultLabels.recurring, ...recurring },
        announce: { ...defaultLabels.announce, ...announce }
    }
}

export function viewLabel(labels: SchedulerLabels, view: string): string {
    const known = new Map([
        ['month', labels.month],
        ['week', labels.week],
        ['day', labels.day],
        ['agenda', labels.agenda],
        ['year', labels.year],
        ['resource-day', labels.resourceDay],
        ['timeline-day', labels.timelineDay],
        ['timeline-week', labels.timelineWeek],
        ['timeline-month', labels.timelineMonth]
    ])
    return known.get(view) ?? view
}

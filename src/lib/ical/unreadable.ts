import type { ICalendarSkipReason } from './ical.types.js'

export class UnreadableError extends Error {
    constructor(
        readonly reason: ICalendarSkipReason,
        readonly detail?: string
    ) {
        super(detail ?? reason)
    }
}

import type { AnnounceContext } from '../../core/a11y/announce.js'
import type { InteractionContext } from '../../types/interaction.types.js'

export function announceContextOf<T>({
    scheduler,
    columns
}: Pick<InteractionContext<T>, 'scheduler' | 'columns'>): AnnounceContext {
    const { labels, locale, hour12 } = scheduler
    if (!columns) return { labels, locale, hour12 }
    const resourceName = (resourceId: string | null | undefined) =>
        columns.find(({ resource }) => resource !== null && resource.id === resourceId)?.resource
            ?.title ?? labels.unassigned
    return { labels, locale, hour12, resourceName }
}

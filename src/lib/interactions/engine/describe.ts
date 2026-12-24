import type { AnnounceContext } from '../../core/a11y/announce.js'
import type { InteractionContext } from '../../types/interaction.types.js'

export function announceContextOf<T>({
    scheduler,
    columns,
    rows
}: Pick<InteractionContext<T>, 'scheduler' | 'columns' | 'rows'>): AnnounceContext {
    const { labels, locale, hour12 } = scheduler
    const places = rows ?? columns
    if (!places) return { labels, locale, hour12 }
    const resourceName = (resourceId: string | null | undefined) =>
        places.find(({ resource }) => resource !== null && resource.id === resourceId)?.resource
            ?.title ?? labels.unassigned
    return { labels, locale, hour12, resourceName }
}

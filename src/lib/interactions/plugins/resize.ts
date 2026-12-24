import { useEventListener } from 'sv5ui'
import type { HitTarget, InteractionPlugin } from '../../types/interaction.types.js'
import { isEditable } from '../../core/store/normalize.js'
import type { ResizeEdge } from '../engine/gesture.js'
import type { GestureController } from '../engine/controller.svelte.js'
import { forEvent } from '../engine/timeline-hit.js'
import {
    edgeAt,
    edgeAxis,
    isPrimaryButton,
    pointerDrag,
    type PointerDrag
} from '../engine/pointer.svelte.js'

export function resizeInteraction<T>(controller: GestureController<T>): InteractionPlugin<T> {
    let current: PointerDrag | null = null
    return {
        name: 'resize',
        attach: () => () => () => current?.cancel(),
        attachEvent: (context, position) => (node) => {
            const options = () => ({ node, position, rtl: context.scheduler.direction === 'rtl' })
            let pending: { edge: ResizeEdge; hit: HitTarget } | null = null
            const drag = pointerDrag(node, {
                onStart: ({ event }) => {
                    if (
                        !isPrimaryButton(event) ||
                        !isEditable(position.event, context.scheduler.editable)
                    )
                        return false
                    const edge = edgeAt(options(), event)
                    const hit = edge && context.hitTest(event.clientX, event.clientY)
                    if (!edge || !hit) return false
                    pending = { edge, hit }
                    current = drag
                    return true
                },
                onMove: ({ x, y }) => {
                    if (pending && !controller.active) {
                        const hit = forEvent(pending.hit, position.event, context)
                        controller.beginResize(position.event, pending.edge, hit)
                    }
                    pending = null
                    if (!controller.active) return
                    const hit = context.hitTest(x, y)
                    if (hit) controller.update(forEvent(hit, position.event, context))
                },
                onEnd: () => {
                    pending = null
                    controller.commit()
                },
                onCancel: () => {
                    pending = null
                    controller.abandon()
                }
            })
            useEventListener(node, 'pointermove', (event) => {
                if (controller.active) return
                if (edgeAt(options(), event)) node.dataset.schEdge = edgeAxis(position)
                else delete node.dataset.schEdge
            })
            useEventListener(node, 'pointerleave', () => {
                delete node.dataset.schEdge
            })
            return drag.release
        }
    }
}

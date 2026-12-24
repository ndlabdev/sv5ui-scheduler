import type { HitTarget, InteractionPlugin } from '../../types/interaction.types.js'
import { isEditable } from '../../core/store/normalize.js'
import type { GestureController } from '../engine/controller.svelte.js'
import { forEvent } from '../engine/timeline-hit.js'
import { edgeAt, isPrimaryButton, pointerDrag, type PointerDrag } from '../engine/pointer.svelte.js'

export function moveInteraction<T>(controller: GestureController<T>): InteractionPlugin<T> {
    let current: PointerDrag | null = null
    return {
        name: 'move',
        attach: () => () => () => current?.cancel(),
        attachEvent: (context, position) => (node) => {
            let anchor: HitTarget | null = null
            const drag = pointerDrag(node, {
                onStart: ({ event }) => {
                    const rtl = context.scheduler.direction === 'rtl'
                    if (!isPrimaryButton(event) || edgeAt({ node, position, rtl }, event)) {
                        return false
                    }
                    if (!isEditable(position.event, context.scheduler.editable)) return false
                    anchor = context.hitTest(event.clientX, event.clientY)
                    if (!anchor) return false
                    context.select(position.event.id)
                    current = drag
                    return true
                },
                onMove: ({ x, y }) => {
                    if (anchor && !controller.active) {
                        controller.beginMove(
                            position.event,
                            forEvent(anchor, position.event, context)
                        )
                    }
                    anchor = null
                    if (!controller.active) return
                    const hit = context.hitTest(x, y)
                    if (hit) controller.update(forEvent(hit, position.event, context))
                },
                onEnd: () => {
                    anchor = null
                    controller.commit()
                },
                onCancel: () => {
                    anchor = null
                    controller.abandon()
                }
            })
            return drag.release
        }
    }
}

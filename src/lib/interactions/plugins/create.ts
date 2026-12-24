import type { HitTarget, InteractionPlugin } from '../../types/interaction.types.js'
import type { GestureController } from '../engine/controller.svelte.js'
import { minutesOfDay } from '../engine/gesture.js'
import { eventIdAt, isInteractiveTarget, isScrollbar } from '../../dom/targets.js'
import { isPrimaryButton, pointerDrag } from '../engine/pointer.svelte.js'

export function createInteraction<T>(controller: GestureController<T>): InteractionPlugin<T> {
    return {
        name: 'create',
        attach: (context) => (node) => {
            let anchor: HitTarget | null = null
            const pick = (hit: HitTarget) => {
                if (hit.keepsTime) context.navigate(hit.date)
                context.selectSlot(hit)
            }
            const drag = pointerDrag(node, {
                onStart: ({ event }) => {
                    if (controller.active || !isPrimaryButton(event)) return false
                    if (!isEmptySpot(event.target, node)) return false
                    anchor = context.hitTest(event.clientX, event.clientY)
                    if (!anchor) return false
                    context.select(null)
                    context.setFocus({
                        dayIndex: anchor.dayIndex,
                        resourceId: anchor.resourceId,
                        minutes: anchor.allDay ? null : minutesOfDay(anchor.date)
                    })
                    return true
                },
                onMove: ({ x, y }) => {
                    if (anchor && !controller.active) controller.beginCreate(anchor)
                    anchor = null
                    if (!controller.active) return
                    const hit = context.hitTest(x, y)
                    if (hit) controller.update(hit)
                },
                onEnd: () => {
                    if (anchor) pick(anchor)
                    anchor = null
                    controller.commit()
                },
                onCancel: () => {
                    anchor = null
                    controller.abandon()
                },
                onTap: (event) => {
                    if (!isEmptySpot(event.target, node)) return
                    const hit = context.hitTest(event.clientX, event.clientY)
                    if (hit) pick(hit)
                }
            })
            return () => {
                drag.cancel()
                drag.release()
            }
        }
    }
}

function isEmptySpot(target: EventTarget | null, node: HTMLElement): boolean {
    return !eventIdAt(target) && !isInteractiveTarget(target, node) && !isScrollbar(target)
}

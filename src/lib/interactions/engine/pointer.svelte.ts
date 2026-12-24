import { useEventListener, usePointerDrag, type PointerDragContext } from 'sv5ui'
import type { PositionedEvent } from '../../types/layout.types.js'
import { createAutoScroller } from './autoscroll.js'
import type { ResizeEdge } from './gesture.js'

export interface PointerDragOptions {
    onStart: (context: PointerDragContext) => boolean
    onMove: (context: PointerDragContext) => void
    onEnd: (context: PointerDragContext) => void
    onCancel: () => void
    onTap?: (event: PointerEvent) => void
    moveThreshold?: number
    longPressMs?: number
}

export interface PointerDrag {
    readonly cancel: () => void
    readonly release: () => void
}

const DEFAULT_THRESHOLD = 3
const DEFAULT_LONG_PRESS = 300
const EDGE_SIZE = 6
const held = new WeakSet<Event>()

export function pointerDrag(node: HTMLElement, options: PointerDragOptions): PointerDrag {
    const threshold = options.moveThreshold ?? DEFAULT_THRESHOLD
    let running = false
    let released = false
    let moved = false
    let last: PointerDragContext | null = null
    let drag: ReturnType<typeof usePointerDrag> | undefined
    let press: ReturnType<typeof longPress> | undefined
    const scroller = createAutoScroller(node.ownerDocument.defaultView ?? window, () => {
        if (last) options.onMove(last)
    })

    function start(context: PointerDragContext): boolean {
        moved = false
        running = options.onStart(context)
        return running
    }

    function move(context: PointerDragContext): void {
        if (isTakenAway(context)) return
        if (!moved && Math.hypot(context.dx, context.dy) < threshold) return
        moved = true
        last = context
        scroller.track(context)
        options.onMove(context)
    }

    function finish(settle: () => void): void {
        if (!running) return
        running = false
        last = null
        scroller.stop()
        settle()
        if (released) close()
    }

    function drop(context: PointerDragContext): void {
        if (moved) swallowNextClick(node)
        options.onEnd(context)
    }

    const close = $effect.root(() => {
        const handle = usePointerDrag({
            throttle: false,
            onStart: start,
            onMove: move,
            onEnd: (context) =>
                finish(isTakenAway(context) ? options.onCancel : () => drop(context))
        })
        const hold = longPress(node, {
            delay: options.longPressMs ?? DEFAULT_LONG_PRESS,
            threshold,
            isActive: () => running,
            onTap: (event) => options.onTap?.(event)
        })
        useEventListener(node, 'pointerdown', (event) => {
            if (event.pointerType !== 'touch' || held.has(event)) {
                handle.handlers.onpointerdown(event)
            } else hold.begin(event)
        })
        useEventListener(node, 'pointermove', handle.handlers.onpointermove)
        useEventListener(node, 'pointerup', handle.handlers.onpointerup)
        useEventListener(node, 'pointercancel', handle.handlers.onpointercancel)
        drag = handle
        press = hold
    })

    return {
        cancel() {
            press?.cancel()
            finish(options.onCancel)
            drag?.cancel()
        },
        release() {
            press?.cancel()
            if (running) released = true
            else close()
        }
    }
}

function isTakenAway({ event }: PointerDragContext): boolean {
    return event.type === 'pointercancel'
}

interface LongPressOptions {
    delay: number
    threshold: number
    isActive: () => boolean
    onTap: (event: PointerEvent) => void
}

function longPress(node: HTMLElement, options: LongPressOptions) {
    let pending: PointerEvent | null = null
    let timer = 0

    function begin(event: PointerEvent): void {
        cancel()
        pending = event
        timer = window.setTimeout(fire, options.delay)
    }

    function fire(): void {
        const event = pending
        cancel()
        if (!event) return
        const replay = new PointerEvent('pointerdown', event)
        held.add(replay)
        node.dispatchEvent(replay)
    }

    function cancel(): void {
        window.clearTimeout(timer)
        timer = 0
        pending = null
    }

    useEventListener(node, 'pointermove', (event) => {
        if (!pending || event.pointerId !== pending.pointerId) return
        const distance = Math.hypot(
            event.clientX - pending.clientX,
            event.clientY - pending.clientY
        )
        if (distance >= options.threshold) cancel()
    })
    useEventListener(node, 'pointerup', (event) => {
        const tapped = pending !== null && event.pointerId === pending.pointerId
        cancel()
        if (tapped) options.onTap(event)
    })
    useEventListener(node, 'pointercancel', cancel)
    useEventListener(
        node,
        'touchmove',
        (event) => {
            if (options.isActive()) event.preventDefault()
        },
        { passive: false }
    )
    useEventListener(node, 'contextmenu', (event) => {
        if (pending || options.isActive()) event.preventDefault()
    })

    return { begin, cancel }
}

export interface EdgeOptions {
    readonly node: HTMLElement
    readonly position: PositionedEvent
    readonly rtl: boolean
}

export function edgeAt(
    options: EdgeOptions,
    point: { clientX: number; clientY: number },
    size = EDGE_SIZE
): ResizeEdge | null {
    const rect = options.node.getBoundingClientRect()
    if (options.position.kind === 'time') return verticalEdge(rect, point.clientY, size)
    const edge = horizontalEdge(rect, point.clientX, size, options.rtl)
    if (edge === 'start' && options.position.continuesBefore) return null
    if (edge === 'end' && options.position.continuesAfter) return null
    return edge
}

function verticalEdge(rect: DOMRect, clientY: number, size: number): ResizeEdge | null {
    if (rect.height < size * 3) return null
    if (clientY - rect.top <= size) return 'start'
    if (rect.bottom - clientY <= size) return 'end'
    return null
}

function horizontalEdge(
    rect: DOMRect,
    clientX: number,
    size: number,
    rtl: boolean
): ResizeEdge | null {
    if (rect.width < size * 3) return null
    if (clientX - rect.left <= size) return rtl ? 'end' : 'start'
    if (rect.right - clientX <= size) return rtl ? 'start' : 'end'
    return null
}

export function edgeAxis(position: PositionedEvent): 'x' | 'y' {
    return position.kind === 'span' ? 'x' : 'y'
}

export function isPrimaryButton(event: PointerEvent): boolean {
    return event.button === 0 && event.isPrimary
}

function swallowNextClick(node: HTMLElement): void {
    const swallow = (event: Event) => {
        event.stopPropagation()
        event.preventDefault()
    }
    node.addEventListener('click', swallow, { capture: true, once: true })
    setTimeout(() => node.removeEventListener('click', swallow, { capture: true }), 0)
}

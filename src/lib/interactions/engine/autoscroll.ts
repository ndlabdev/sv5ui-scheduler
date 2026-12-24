import { pinnedSize } from '../../dom/pinned.js'

const EDGE = 48
const MAX_STEP = 14
const SCROLLS = ['auto', 'scroll']

export interface AutoScrollTarget {
    readonly x: number
    readonly y: number
}

export interface AutoScroller {
    track: (target: AutoScrollTarget) => void
    stop: () => void
}

interface Axis {
    readonly position: 'scrollTop' | 'scrollLeft'
    readonly scrolls: (node: HTMLElement) => boolean
    readonly delta: (container: HTMLElement, target: AutoScrollTarget) => number
}

const AXES: readonly Axis[] = [
    {
        position: 'scrollTop',
        scrolls: (node) =>
            SCROLLS.includes(getComputedStyle(node).overflowY) &&
            node.scrollHeight > node.clientHeight,
        delta: (container, { y }) => {
            const { top, bottom } = container.getBoundingClientRect()
            return velocity(y - top, bottom - top, pinnedSize(container).height)
        }
    },
    {
        position: 'scrollLeft',
        scrolls: (node) =>
            node.matches('[data-sch-scroll-x]') && node.scrollWidth > node.clientWidth,
        delta: (container, { x }) => {
            const { left, right } = container.getBoundingClientRect()
            const pinned = pinnedSize(container).width
            const isRtl = getComputedStyle(container).direction === 'rtl'
            return isRtl
                ? -velocity(right - x, right - left, pinned)
                : velocity(x - left, right - left, pinned)
        }
    }
]

export function createAutoScroller(
    view: Window,
    onScrolled: (target: AutoScrollTarget) => void
): AutoScroller {
    let last: AutoScrollTarget | null = null
    let frame = 0
    let isScrolling = false

    function step(): void {
        frame = 0
        if (!last) return
        const target = last
        const under = view.document
            .elementsFromPoint(target.x, target.y)
            .filter((node) => node instanceof HTMLElement)
        const scrolled = AXES.map((axis) => scrollAlong(axis, under, target))
        const wasScrolling = isScrolling
        isScrolling = scrolled.includes(true)
        if (isScrolling || wasScrolling) onScrolled(target)
        if (isScrolling) frame = view.requestAnimationFrame(step)
    }

    return {
        track(target) {
            last = target
            if (!frame) frame = view.requestAnimationFrame(step)
        },
        stop() {
            last = null
            isScrolling = false
            if (frame) view.cancelAnimationFrame(frame)
            frame = 0
        }
    }
}

function scrollAlong(axis: Axis, under: HTMLElement[], target: AutoScrollTarget): boolean {
    const container = under.find(axis.scrolls)
    if (!container) return false
    const before = container[axis.position]
    container[axis.position] += axis.delta(container, target)
    return Math.abs(container[axis.position] - before) >= 1
}

function velocity(at: number, length: number, pinned: number): number {
    if (at < 0 || at > length) return 0
    const fromStart = Math.max(at - pinned, 0)
    if (fromStart < EDGE) return -Math.ceil(((EDGE - fromStart) / EDGE) * MAX_STEP)
    if (length - at < EDGE) return Math.ceil(((EDGE - (length - at)) / EDGE) * MAX_STEP)
    return 0
}

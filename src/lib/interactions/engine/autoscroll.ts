import { pinnedSize } from '../../dom/pinned.js'

const EDGE = 48
const MAX_SPEED = 0.8
const USUAL_FRAME = 1000 / 60
const LONGEST_FRAME = 100
const MAX_ROUNDING = 4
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
    readonly speed: (container: HTMLElement, target: AutoScrollTarget) => number
}

const AXES: readonly Axis[] = [
    {
        position: 'scrollTop',
        scrolls: (node) =>
            SCROLLS.includes(getComputedStyle(node).overflowY) &&
            node.scrollHeight > node.clientHeight,
        speed: (container, { y }) => {
            const { top, bottom } = container.getBoundingClientRect()
            return velocity(y - top, bottom - top, pinnedSize(container).height)
        }
    },
    {
        position: 'scrollLeft',
        scrolls: (node) =>
            node.matches('[data-sch-scroll-x]') && node.scrollWidth > node.clientWidth,
        speed: (container, { x }) => {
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
    let drawnAt: number | null = null
    let isScrolling = false
    const scrollers = AXES.map(createAxisScroller)

    function step(now: number): void {
        frame = 0
        if (!last) return
        const target = last
        const elapsed = drawnAt === null ? USUAL_FRAME : Math.min(now - drawnAt, LONGEST_FRAME)
        const under = view.document
            .elementsFromPoint(target.x, target.y)
            .filter((node) => node instanceof HTMLElement)
        const scrolled = scrollers.map((scroll) => scroll(under, target, elapsed))
        const wasScrolling = isScrolling
        isScrolling = scrolled.includes(true)
        drawnAt = isScrolling ? now : null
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
            drawnAt = null
            if (frame) view.cancelAnimationFrame(frame)
            frame = 0
        }
    }
}

function createAxisScroller({ position, scrolls, speed }: Axis) {
    let rest = 0

    return (under: HTMLElement[], target: AutoScrollTarget, elapsed: number): boolean => {
        const container = under.find(scrolls)
        const distance = container ? speed(container, target) * elapsed : 0
        if (!container || distance === 0) {
            rest = 0
            return false
        }
        const before = container[position]
        const wanted = rest + distance
        container[position] = before + wanted
        rest = wanted - (container[position] - before)
        if (Math.abs(rest) < MAX_ROUNDING) return true
        rest = 0
        return false
    }
}

function velocity(at: number, length: number, pinned: number): number {
    if (at < 0 || at > length) return 0
    const fromStart = Math.max(at - pinned, 0)
    if (fromStart < EDGE) return -((EDGE - fromStart) / EDGE) * MAX_SPEED
    if (length - at < EDGE) return ((EDGE - (length - at)) / EDGE) * MAX_SPEED
    return 0
}

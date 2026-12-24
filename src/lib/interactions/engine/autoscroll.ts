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
            return velocity(y, top, bottom)
        }
    },
    {
        position: 'scrollLeft',
        scrolls: (node) =>
            node.matches('[data-sch-scroll-x]') && node.scrollWidth > node.clientWidth,
        delta: (container, { x }) => {
            const { left, right } = container.getBoundingClientRect()
            const pinned = pinnedWidth(container)
            const isRtl = getComputedStyle(container).direction === 'rtl'
            return isRtl ? velocity(x, left, right - pinned) : velocity(x, left + pinned, right)
        }
    }
]

export function createAutoScroller(
    view: Window,
    onScrolled: (target: AutoScrollTarget) => void
): AutoScroller {
    let last: AutoScrollTarget | null = null
    let frame = 0

    function step(): void {
        frame = 0
        if (!last) return
        const target = last
        const under = view.document
            .elementsFromPoint(target.x, target.y)
            .filter((node) => node instanceof HTMLElement)
        const scrolled = AXES.map((axis) => scrollAlong(axis, under, target))
        if (!scrolled.includes(true)) return
        onScrolled(target)
        frame = view.requestAnimationFrame(step)
    }

    return {
        track(target) {
            last = target
            if (!frame) frame = view.requestAnimationFrame(step)
        },
        stop() {
            last = null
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

function velocity(at: number, start: number, end: number): number {
    if (at < start || at > end) return 0
    if (at - start < EDGE) return -Math.ceil(((EDGE - (at - start)) / EDGE) * MAX_STEP)
    if (end - at < EDGE) return Math.ceil(((EDGE - (end - at)) / EDGE) * MAX_STEP)
    return 0
}

function pinnedWidth(container: HTMLElement): number {
    return container.querySelector<HTMLElement>('[data-sch-pinned]')?.offsetWidth ?? 0
}

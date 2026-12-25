import { useResizeObserver } from 'sv5ui'

export class ScreenSize {
    #width = $state(0)
    #height = $state(0)

    constructor(target: () => HTMLElement | null) {
        const measure = (element: Element) => {
            this.#width = element.clientWidth
            this.#height = element.clientHeight
        }
        $effect(() => {
            const element = target()
            if (element) measure(element)
        })
        useResizeObserver(target, ([entry]) => measure(entry.target))
    }

    get width(): number {
        return this.#width
    }

    get height(): number {
        return this.#height
    }
}

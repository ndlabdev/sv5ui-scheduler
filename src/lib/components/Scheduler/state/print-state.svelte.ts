import { flushSync } from 'svelte'
import { applyLightTheme } from '../../../dom/light-theme.js'
import { rememberScroll } from '../../../dom/scroll-memory.js'

export interface PrintStateOptions {
    readonly root: () => HTMLElement | null
    readonly width: () => number
    readonly onEnd: () => void
}

export class PrintState {
    #active = $state(false)
    #screenWidth = $state(0)
    readonly #options: PrintStateOptions
    #restore: (() => void) | null = null

    constructor(options: PrintStateOptions) {
        this.#options = options
        $effect(() => {
            const media = window.matchMedia('print')
            const start = () => this.#start()
            const end = () => this.#end()
            const follow = () => (media.matches ? start() : end())
            window.addEventListener('beforeprint', start)
            window.addEventListener('afterprint', end)
            media.addEventListener('change', follow)
            if (media.matches) queueMicrotask(start)
            return () => {
                window.removeEventListener('beforeprint', start)
                window.removeEventListener('afterprint', end)
                media.removeEventListener('change', follow)
                this.#restore = null
            }
        })
    }

    get active(): boolean {
        return this.#active
    }

    get width(): number {
        return this.#active ? this.#screenWidth : this.#options.width()
    }

    #start(): void {
        const root = this.#options.root()
        if (this.#active || !root) return
        const restoreScroll = rememberScroll(root)
        flushSync(() => {
            this.#screenWidth = this.#options.width()
            this.#active = true
        })
        const restoreTheme = applyLightTheme(root)
        this.#restore = () => {
            restoreTheme()
            flushSync(() => {
                this.#options.onEnd()
                this.#active = false
            })
            restoreScroll()
        }
    }

    #end(): void {
        const restore = this.#restore
        this.#restore = null
        restore?.()
    }
}

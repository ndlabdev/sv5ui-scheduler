import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createAutoScroller, type AutoScroller } from '../../lib/interactions/engine/autoscroll.js'

const SIZE = 400
const LONG = 20000

describe('scrolling at the edge', () => {
    let clock = 0
    let queued: FrameRequestCallback | null = null
    let area: HTMLElement
    let scroller: AutoScroller
    const onScrolled = vi.fn()

    beforeEach(() => {
        clock = 1000
        queued = null
        vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
            queued = callback
            return 1
        })
        vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {
            queued = null
        })
        area = document.createElement('div')
        area.dataset.schScrollX = ''
        area.style.cssText = `position:fixed;top:0;left:0;width:${SIZE}px;height:${SIZE}px;overflow:auto;scrollbar-width:none`
        const content = document.createElement('div')
        content.style.cssText = `width:${LONG}px;height:${LONG}px`
        area.append(content)
        document.body.append(area)
        onScrolled.mockClear()
        scroller = createAutoScroller(window, onScrolled)
    })

    afterEach(() => {
        scroller.stop()
        area.remove()
        vi.restoreAllMocks()
    })

    function draw(interval: number): void {
        clock += interval
        const callback = queued
        queued = null
        callback?.(clock)
    }

    function hold(fps: number, ms: number): void {
        for (let i = 0; i < Math.round((ms * fps) / 1000); i++) draw(1000 / fps)
    }

    const middle = SIZE / 2
    const bottom = { x: middle, y: SIZE - 6 }

    it.each([15, 30, 60, 120, 240])('covers the same distance at %i frames a second', (fps) => {
        scroller.track(bottom)
        hold(fps, 1000)
        expect(area.scrollTop).toBeGreaterThan(650)
        expect(area.scrollTop).toBeLessThan(750)
        expect(area.scrollLeft).toBe(0)
    })

    it.each(['zoom: 0.67', 'zoom: 0.9', 'zoom: 1.1', 'scale: 0.67', 'scale: 0.9', 'scale: 1.1'])(
        'loses nothing to rounding with %s',
        (style) => {
            area.style.cssText += `;transform-origin:0 0;${style}`
            const { bottom: end, width } = area.getBoundingClientRect()
            scroller.track({ x: width / 2, y: end - 6 })
            hold(240, 1000)
            expect(area.scrollTop).toBeGreaterThan(650)
            expect(area.scrollTop).toBeLessThan(750)
        }
    )

    it.each([60, 240])('keeps moving slowly far from the edge at %i frames a second', (fps) => {
        scroller.track({ x: middle, y: SIZE - 46 })
        hold(fps, 1000)
        expect(area.scrollTop).toBeGreaterThan(25)
        expect(area.scrollTop).toBeLessThan(45)
    })

    it('does not jump after a long pause', () => {
        scroller.track(bottom)
        hold(60, 100)
        const before = area.scrollTop
        draw(5000)
        expect(area.scrollTop - before).toBeLessThan(100)
    })

    it('scrolls both ways and back at the same speed', () => {
        scroller.track({ x: SIZE - 6, y: SIZE - 6 })
        hold(120, 1000)
        const { scrollLeft, scrollTop } = area
        expect(Math.abs(scrollLeft - scrollTop)).toBeLessThanOrEqual(1)
        scroller.track({ x: 6, y: 6 })
        hold(120, 500)
        expect(area.scrollLeft).toBeCloseTo(scrollLeft / 2, -1.5)
        expect(area.scrollTop).toBeCloseTo(scrollTop / 2, -1.5)
    })

    it.each([60, 240])('stops asking for frames at the end at %i frames a second', (fps) => {
        area.scrollTop = LONG
        scroller.track(bottom)
        hold(fps, 100)
        expect(queued).toBeNull()
    })

    it('stops when the pointer leaves the edge and reports the last position', () => {
        scroller.track(bottom)
        hold(60, 100)
        scroller.track({ x: middle, y: middle })
        hold(60, 100)
        expect(queued).toBeNull()
        const calls = onScrolled.mock.calls.length
        expect(onScrolled).toHaveBeenLastCalledWith({ x: middle, y: middle })
        hold(60, 100)
        expect(onScrolled).toHaveBeenCalledTimes(calls)
    })
})

import { describe, expect, it, onTestFinished } from 'vitest'
import { page } from 'vitest/browser'
import { gridLines } from '../../lib/components/views/TimeGrid/time-grid.js'
import { slotLines } from '../../lib/components/views/TimelineGrid/timeline-grid.js'
import { createTimeScale } from '../../lib/core/time/scale.js'

const WIDTH = 480
const HEIGHT = 480
const MOST_PAINTED = 0.1
const scale = createTimeScale({ slotMinutes: 30, slotHeight: 24, startHour: 8, endHour: 18 })

async function paintedShare(background: string | undefined): Promise<number> {
    const box = document.createElement('div')
    box.style.width = `${WIDTH}px`
    box.style.height = `${HEIGHT}px`
    box.style.backgroundColor = 'white'
    box.style.backgroundImage = background ?? ''
    document.body.append(box)
    onTestFinished(() => box.remove())
    const base64 = await page.screenshot({ element: box, save: false })
    const image = new Image()
    image.src = `data:image/png;base64,${base64}`
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.width
    canvas.height = image.height
    const context = canvas.getContext('2d')!
    context.drawImage(image, 0, 0)
    const { data } = context.getImageData(0, 0, image.width, image.height)
    const pixels = data.length / 4
    let painted = 0
    for (let i = 0; i < data.length; i += 4) if (data[i] < 250) painted += 1
    return painted / pixels
}

describe('grid lines', () => {
    it.each([
        ['time grid', gridLines(scale)],
        ['timeline', slotLines(scale, 'slot', false)],
        ['timeline from right to left', slotLines(scale, 'slot', true)]
    ])('are thin lines and leave the slots of the %s clear', async (_, background) => {
        const share = await paintedShare(background)
        expect(share).toBeGreaterThan(0)
        expect(share).toBeLessThan(MOST_PAINTED)
    })
})

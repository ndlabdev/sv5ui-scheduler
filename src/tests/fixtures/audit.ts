import axe from 'axe-core'
import { frame, wait } from './dom.js'

const running = () =>
    document
        .getAnimations()
        .filter(({ playState }) => playState === 'running')
        .filter(({ effect }) => effect?.getComputedTiming().endTime !== Infinity)

async function atRest(): Promise<void> {
    await wait(60)
    for (let moving = running(); moving.length > 0; moving = running()) {
        await Promise.allSettled(moving.map(({ finished }) => finished))
        await frame()
    }
}

export async function audit(target: Element) {
    await atRest()
    const { violations } = await axe.run(target, {
        resultTypes: ['violations'],
        rules: { region: { enabled: false } }
    })
    return violations.map(({ id, impact, nodes }) => ({
        id,
        impact,
        nodes: nodes.slice(0, 3).map((node) => ({
            html: node.html.slice(0, 200),
            why: node.failureSummary
        }))
    }))
}

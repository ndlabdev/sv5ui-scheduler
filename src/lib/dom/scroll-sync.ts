export type ScrollSync = (node: HTMLElement) => () => void

export function createScrollSync(): ScrollSync {
    const members = new Set<HTMLElement>()
    return (node) => {
        const [leader] = members
        if (leader) node.scrollLeft = leader.scrollLeft
        members.add(node)
        const share = () => {
            for (const member of members) {
                if (member.scrollLeft !== node.scrollLeft) member.scrollLeft = node.scrollLeft
            }
        }
        node.addEventListener('scroll', share, { passive: true })
        return () => {
            node.removeEventListener('scroll', share)
            members.delete(node)
        }
    }
}

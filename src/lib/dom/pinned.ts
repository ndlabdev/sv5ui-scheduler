export function pinnedSize(container: Element): { width: number; height: number } {
    const side = container.querySelector<HTMLElement>('[data-sch-pinned]')
    const head = container.querySelector<HTMLElement>('[data-sch-pinned-top]')
    return { width: side?.offsetWidth ?? 0, height: head?.offsetHeight ?? 0 }
}

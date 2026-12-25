const ACCENTS = ['primary', 'secondary', 'tertiary', 'error', 'success', 'warning', 'info']

const TOKENS = [
    ...ACCENTS.flatMap((name) => [name, `on-${name}`, `${name}-container`, `on-${name}-container`]),
    'surface',
    'on-surface',
    'on-surface-variant',
    'surface-container-lowest',
    'surface-container-low',
    'surface-container',
    'surface-container-high',
    'surface-container-highest',
    'surface-dim',
    'surface-bright',
    'outline',
    'outline-variant',
    'inverse-surface',
    'inverse-on-surface',
    'inverse-primary'
].map((name) => `--color-${name}`)

const PROPERTIES = [...TOKENS, 'color-scheme']

export function applyLightTheme(node: HTMLElement): () => void {
    const values = lightValues(node)
    const previous = values.map(([name]) => ({
        name,
        value: node.style.getPropertyValue(name),
        priority: node.style.getPropertyPriority(name)
    }))
    for (const [name, value] of values) node.style.setProperty(name, value)
    return () => {
        for (const { name, value, priority } of previous) {
            node.style.setProperty(name, value, priority)
        }
    }
}

function lightValues(node: HTMLElement): [string, string][] {
    const dark = darkAncestors(node)
    if (dark.length === 0) return []
    const classNames = dark.map((element) => element.className)
    for (const element of dark) element.classList.remove('dark')
    const style = getComputedStyle(node)
    const values = PROPERTIES.map((name): [string, string] => [name, style.getPropertyValue(name)])
    for (const [index, element] of dark.entries()) element.className = classNames[index]
    return values
}

function darkAncestors(node: HTMLElement): HTMLElement[] {
    const found: HTMLElement[] = []
    let element = node.closest<HTMLElement>('.dark')
    while (element) {
        found.push(element)
        element = element.parentElement?.closest<HTMLElement>('.dark') ?? null
    }
    return found
}

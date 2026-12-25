export function isSameData(a: unknown, b: unknown, seen = new WeakSet<object>()): boolean {
    if (Object.is(a, b)) return true
    if (!isPlain(a) || !isPlain(b) || Array.isArray(a) !== Array.isArray(b)) return false
    if (seen.has(a)) return true
    seen.add(a)
    const values = new Map(Object.entries(b))
    const entries = Object.entries(a)
    return (
        entries.length === values.size &&
        entries.every(([key, value]) => values.has(key) && isSameData(value, values.get(key), seen))
    )
}

function isPlain(value: unknown): value is object {
    if (typeof value !== 'object' || value === null) return false
    const prototype = Object.getPrototypeOf(value)
    return prototype === Object.prototype || prototype === null || Array.isArray(value)
}

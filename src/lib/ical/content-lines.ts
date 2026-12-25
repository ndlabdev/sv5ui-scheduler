export interface ContentLine {
    readonly name: string
    readonly params: ReadonlyMap<string, string>
    readonly value: string
    readonly line: number
}

const BYTE_ORDER_MARK = '\uFEFF'
const LINE_BREAK = /\r\n|\n|\r/
const LINE_BREAKS = /\r\n|\r/g
const CONTINUED = /^[ \t]/
const ESCAPED = /\\(.)/gs
const SPECIAL = /[\\;,]/g
const CONTROL = /[^\P{Cc}\t\n]/gu
const MAX_OCTETS = 75

export function* contentLines(text: string): Generator<ContentLine> {
    const source = text.startsWith(BYTE_ORDER_MARK) ? text.slice(1) : text
    let parts: string[] = []
    let first = 1
    let line = 0
    for (const raw of source.split(LINE_BREAK)) {
        line += 1
        if (raw === '') continue
        if (parts.length > 0 && CONTINUED.test(raw)) {
            parts.push(raw.slice(1))
            continue
        }
        yield* readLine(parts.join(''), first)
        parts = [raw]
        first = line
    }
    yield* readLine(parts.join(''), first)
}

function* readLine(text: string, line: number): Generator<ContentLine> {
    const [colon = text.indexOf(':')] = unquoted(text, ':', 1)
    if (colon < 1) return
    const [name, ...rest] = splitUnquoted(text.slice(0, colon), ';')
    const params = new Map<string, string>()
    for (const param of rest) {
        const equals = param.indexOf('=')
        if (equals < 1) continue
        params.set(
            param.slice(0, equals).toUpperCase(),
            param.slice(equals + 1).replaceAll('"', '')
        )
    }
    yield { name: name.trim().toUpperCase(), params, value: text.slice(colon + 1), line }
}

function unquoted(text: string, separator: string, limit = Infinity): number[] {
    const found: number[] = []
    let quoted = false
    for (let i = 0; i < text.length && found.length < limit; i++) {
        if (text[i] === '"') quoted = !quoted
        else if (!quoted && text[i] === separator) found.push(i)
    }
    return found
}

function splitUnquoted(text: string, separator: string): string[] {
    const ends = [...unquoted(text, separator), text.length]
    return ends.map((end, index) => text.slice(index === 0 ? 0 : ends[index - 1] + 1, end))
}

export function readText(value: string): string {
    return value.replace(ESCAPED, (_, char: string) => (char.toLowerCase() === 'n' ? '\n' : char))
}

export function readTextList(value: string): string[] {
    const items: string[] = []
    let from = 0
    for (let i = 0; i <= value.length; i++) {
        if (value[i] === '\\') i += 1
        else if (i === value.length || value[i] === ',') {
            items.push(readText(value.slice(from, i)).trim())
            from = i + 1
        }
    }
    if (from < value.length) items.push(readText(value.slice(from)).trim())
    return items.filter((item) => item !== '')
}

export function writeText(text: string): string {
    return text
        .replace(LINE_BREAKS, '\n')
        .replace(CONTROL, '')
        .replace(SPECIAL, '\\$&')
        .replaceAll('\n', '\\n')
}

export function writeUri(uri: string): string {
    return uri.replace(/[\p{Cc}\s]/gu, '')
}

export function foldLine(line: string): string {
    const lines: string[] = []
    let current = ''
    let octets = 0
    for (const char of line) {
        const size = octetsOf(char)
        if (octets + size > MAX_OCTETS) {
            lines.push(current)
            current = ' '
            octets = 1
        }
        current += char
        octets += size
    }
    return [...lines, current].join('\r\n')
}

function octetsOf(char: string): number {
    const code = char.codePointAt(0) ?? 0
    if (code < 0x80) return 1
    if (code < 0x800) return 2
    return code < 0x10000 ? 3 : 4
}

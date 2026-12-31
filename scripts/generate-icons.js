import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { getIconData } from '@iconify/utils'
import lucide from '@iconify-json/lucide/icons.json' with { type: 'json' }

const source = resolve(import.meta.dirname, '../src/lib')
const output = join(source, 'components/shared/scheduler.icons.ts')

const iconLiteral = /(['"`])lucide:([a-z0-9-]+)\1/g
const commentLine = /^\s*(\*|\/\*|\/\/|<!--)/

function isScanned(file) {
    return /\.(svelte|ts)$/.test(file) && !/\.(spec|types)\.ts$/.test(file) && file !== output
}

function hardCodedNames(file) {
    return readFileSync(file, 'utf8')
        .split('\n')
        .filter((line) => !commentLine.test(line))
        .flatMap((line) => [...line.matchAll(iconLiteral)].map((match) => match[2]))
}

function pickIcon(name) {
    const data = getIconData(lucide, name)

    if (!data) throw new Error(`Icon "lucide:${name}" does not exist in @iconify-json/lucide`)

    const { body, width = 16, height = 16, left, top, rotate, hFlip, vFlip } = data
    const transform = { left, top, rotate, hFlip, vFlip }

    return {
        body,
        width,
        height,
        ...Object.fromEntries(Object.entries(transform).filter(([, value]) => value))
    }
}

const files = readdirSync(source, { recursive: true, encoding: 'utf8' })
    .map((file) => join(source, file))
    .filter(isScanned)
const names = [...new Set(files.flatMap(hardCodedNames))].sort()
const icons = Object.fromEntries(names.map((name) => [`lucide:${name}`, pickIcon(name)]))

writeFileSync(
    output,
    `import type { IconDataMap } from 'sv5ui'\n\nexport const schedulerIcons: IconDataMap = ${JSON.stringify(icons)}\n`
)

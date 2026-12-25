import { describe, expect, it } from 'vitest'
import {
    contentLines,
    foldLine,
    readText,
    readTextList,
    writeText,
    writeUri
} from './content-lines.js'

const read = (text: string) => [...contentLines(text)]
const octets = (text: string) => new TextEncoder().encode(text).length

describe('contentLines', () => {
    it('joins folded lines and keeps the number of the first', () => {
        const lines = read('A:1\r\nSUMMARY:Long \r\n title\r\n\tgoes on\r\nB:2\r\n')
        expect(lines.map(({ name, value, line }) => [name, value, line])).toEqual([
            ['A', '1', 1],
            ['SUMMARY', 'Long titlegoes on', 2],
            ['B', '2', 5]
        ])
    })

    it.each(['\n', '\r', '\r\n'])('accepts %j as the end of a line', (end) => {
        expect(read(`A:1${end}B:2`).map(({ value }) => value)).toEqual(['1', '2'])
    })

    it('skips a byte order mark and lines without a name', () => {
        expect(read('\uFEFFA:1\n\n:no name\nno colon\nB:2').map(({ name }) => name)).toEqual([
            'A',
            'B'
        ])
    })

    it('reads parameters, also with separators in quotes', () => {
        const [line] = read('dtstart;tzid="Zone: a;b";VALUE=DATE-TIME:20260101T000000')
        expect(line.name).toBe('DTSTART')
        expect(line.value).toBe('20260101T000000')
        expect([...line.params]).toEqual([
            ['TZID', 'Zone: a;b'],
            ['VALUE', 'DATE-TIME']
        ])
    })

    it('reads a line whose quote is never closed', () => {
        expect(read('X;P="open:value')[0].value).toBe('value')
    })
})

describe('text', () => {
    const text = 'a, b; c\\d\nnext "quoted": ünï 🍲'

    it('comes back as it was written', () => {
        expect(writeText(text)).toBe('a\\, b\\; c\\\\d\\nnext "quoted": ünï 🍲')
        expect(readText(writeText(text))).toBe(text)
    })

    it('cannot start a line of its own', () => {
        expect(writeText('x\r\nEND:VEVENT\rBEGIN:X\u0000\u0007')).toBe('x\\nEND:VEVENT\\nBEGIN:X')
        expect(writeUri('https://example.com/a\r\nX:1')).toBe('https://example.com/aX:1')
    })

    it('splits a list at commas that are not escaped', () => {
        expect(readTextList('One,Two\\, three,, Four \\\\,Five')).toEqual([
            'One',
            'Two, three',
            'Four \\',
            'Five'
        ])
        expect(readTextList('ends escaped\\,')).toEqual(['ends escaped,'])
        expect(readTextList('')).toEqual([])
    })
})

describe('blank lines', () => {
    it('do not end a folded line', () => {
        const lines = read('A:one\r\r\n two\r\r\nB:x')
        expect(lines.map(({ name, value, line }) => [name, value, line])).toEqual([
            ['A', 'onetwo', 1],
            ['B', 'x', 5]
        ])
    })
})

describe('foldLine', () => {
    it.each(['x'.repeat(300), 'ü'.repeat(150), '🍲'.repeat(80), `a${'漢'.repeat(100)}`])(
        'keeps every line within 75 octets and every character whole',
        (text) => {
            const folded = foldLine(text)
            const lines = folded.split('\r\n')
            expect(Math.max(...lines.map(octets))).toBeLessThanOrEqual(75)
            expect(lines.every((line) => !line.includes('\uFFFD'))).toBe(true)
            expect(read(`X:${folded}`)[0].value).toBe(text)
        }
    )

    it('leaves a line of 75 octets alone', () => {
        expect(foldLine('x'.repeat(75))).toBe('x'.repeat(75))
        expect(foldLine('x'.repeat(76))).toBe(`${'x'.repeat(75)}\r\n x`)
    })
})

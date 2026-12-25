import { describe, expect, it } from 'vitest'
import { isSameData } from './same-data.js'

class Money {
    constructor(readonly amount: number) {}
}

describe('isSameData', () => {
    it('compares plain objects and lists by content', () => {
        expect(isSameData({ a: [1, { b: 2 }] }, { a: [1, { b: 2 }] })).toBe(true)
        expect(isSameData({ a: [1, { b: 2 }] }, { a: [1, { b: 3 }] })).toBe(false)
        expect(isSameData({ a: 1 }, { a: 1, b: 2 })).toBe(false)
        expect(isSameData({ a: undefined }, { b: undefined })).toBe(false)
        expect(isSameData([], {})).toBe(false)
        expect(isSameData(NaN, NaN)).toBe(true)
        expect(isSameData(null, {})).toBe(false)
        expect(isSameData(undefined, undefined)).toBe(true)
    })

    it('only trusts identity for anything it cannot look into', () => {
        const money = new Money(1)
        expect(isSameData({ money }, { money })).toBe(true)
        expect(isSameData({ at: new Date(1) }, { at: new Date(2) })).toBe(false)
        expect(isSameData(new Map([[1, 1]]), new Map([[1, 2]]))).toBe(false)
    })

    it('ends on data that contains itself', () => {
        const a: { self?: object; n: number } = { n: 1 }
        const b: { self?: object; n: number } = { n: 1 }
        a.self = a
        b.self = b
        expect(isSameData(a, b)).toBe(true)
        b.n = 2
        expect(isSameData(a, b)).toBe(false)
    })
})

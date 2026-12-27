import { beforeAll, describe, expect, it } from 'vitest';

import { newWasmModule, type WasmModule } from '../../../src/engine/wasm-module.js';
import { fails, HOLDS, thrownBy } from './support.js';

let wasm: WasmModule;

beforeAll(async () => {
    wasm = await newWasmModule();
});

async function answerTo(statement: string): Promise<string> {
    return await thrownBy(wasm, statement);
}

describe('expect of the guest: corpus of properties, sizes and flags', () => {
    describe('property', () => {
        it.each([
            ['an own property', 'mandor.expect({ a: 1 }).to.have.property("a")', HOLDS],
            [
                'an inherited property counts',
                'mandor.expect(Object.create({ a: 1 })).to.have.property("a")',
                HOLDS,
            ],
            [
                'a property that is not there',
                'mandor.expect({ a: 1 }).to.have.property("b")',
                fails('expected {"a":1} to have property "b"'),
            ],
            [
                'a property with its value',
                'mandor.expect({ a: 1 }).to.have.property("a", 1)',
                HOLDS,
            ],
            [
                'a property with another value',
                'mandor.expect({ a: 1 }).to.have.property("a", 2)',
                fails('expected {"a":1} to have property "a" of 2'),
            ],
            [
                'a property that holds undefined',
                'mandor.expect({ a: undefined }).to.have.property("a", undefined)',
                HOLDS,
            ],
            ['a property of a string', 'mandor.expect("ab").to.have.property("length", 2)', HOLDS],
            [
                'null has none',
                'mandor.expect(null).to.have.property("a")',
                fails('expected null to have property "a" (property cannot judge it)'),
            ],
            [
                'undefined has none',
                'mandor.expect(undefined).to.have.property("a")',
                fails('expected undefined to have property "a" (property cannot judge it)'),
            ],
            ['not property', 'mandor.expect({ a: 1 }).to.not.have.property("b")', HOLDS],
        ])('%s', async (_name, statement, answer) => {
            expect(await answerTo(statement)).toBe(answer);
        });
    });

    describe('what follows a property is about its value', () => {
        it.each([
            [
                'the type of the value',
                'mandor.expect({ id: "x" }).to.have.property("id").that.is.a("string")',
                HOLDS,
            ],
            [
                'not the type of the object',
                'mandor.expect({ id: 5 }).to.have.property("id").that.is.an("object")',
                fails('expected 5 to be an "object"'),
            ],
            [
                'the value after one given',
                'mandor.expect({ a: 2 }).to.have.property("a", 2).and.above(1)',
                HOLDS,
            ],
            [
                'a property of the value',
                'mandor.expect({ a: { b: 1 } }).to.have.property("a").with.property("b", 2)',
                fails('expected {"b":1} to have property "b" of 2'),
            ],
            [
                'not after the value',
                'mandor.expect({ a: 1 }).to.have.property("a").and.not.equal(1)',
                fails('expected 1 not to equal 1'),
            ],
            [
                'not property stays on the object',
                'mandor.expect({ a: 1 }).to.not.have.property("b").and.eql({ a: 1 })',
                fails('expected {"a":1} not to deeply equal {"a":1}'),
            ],
        ])('%s', async (_name, statement, answer) => {
            expect(await answerTo(statement)).toBe(answer);
        });
    });

    describe('lengthOf, above and below', () => {
        it.each([
            ['the length of an array', 'mandor.expect([1, 2]).to.have.lengthOf(2)', HOLDS],
            ['the length of a string', 'mandor.expect("abc").to.have.lengthOf(3)', HOLDS],
            [
                'another length',
                'mandor.expect([1]).to.have.lengthOf(2)',
                fails('expected [1] to have length of 2'),
            ],
            [
                'an object with no length',
                'mandor.expect({}).to.have.lengthOf(0)',
                fails('expected {} to have length of 0 (lengthOf cannot judge it)'),
            ],
            [
                'null has no length',
                'mandor.expect(null).to.have.lengthOf(0)',
                fails('expected null to have length of 0 (lengthOf cannot judge it)'),
            ],
            ['above', 'mandor.expect(2).to.be.above(1)', HOLDS],
            [
                'not above the same',
                'mandor.expect(1).to.be.above(1)',
                fails('expected 1 to be above 1'),
            ],
            ['below', 'mandor.expect(1).to.be.below(2)', HOLDS],
            [
                'not below the same',
                'mandor.expect(1).to.be.below(1)',
                fails('expected 1 to be below 1'),
            ],
            [
                'NaN is neither',
                'mandor.expect(NaN).to.be.above(0)',
                fails('expected NaN to be above 0'),
            ],
            [
                'a string is no number',
                'mandor.expect("5").to.be.above(1)',
                fails('expected "5" to be above 1 (above cannot judge it)'),
            ],
        ])('%s', async (_name, statement, answer) => {
            expect(await answerTo(statement)).toBe(answer);
        });
    });

    describe('a value a word cannot judge fails, with not or without it', () => {
        it.each([
            ['include over undefined', 'undefined', 'include("x")', 'include "x"'],
            ['above over undefined', 'undefined', 'be.above(3)', 'be above 3'],
            ['below over a string', '"1"', 'be.below(3)', 'be below 3'],
            ['lengthOf over undefined', 'undefined', 'have.lengthOf(2)', 'have length of 2'],
            ['property over undefined', 'undefined', 'have.property("a")', 'have property "a"'],
        ])('%s', async (_name, value, chain, said) => {
            const verb = /(\w+)\(/u.exec(chain)?.[1] ?? '';

            expect(await answerTo(`mandor.expect(${value}).to.${chain}`)).toBe(
                fails(`expected ${value} to ${said} (${verb} cannot judge it)`),
            );
            expect(await answerTo(`mandor.expect(${value}).to.not.${chain}`)).toBe(
                fails(`expected ${value} not to ${said} (${verb} cannot judge it)`),
            );
        });
    });

    describe('what chai judges, judged as chai does', () => {
        it.each([
            ['the size of a Map', 'mandor.expect(new Map([[1, 2]])).to.have.lengthOf(1)', HOLDS],
            ['the size of a Set', 'mandor.expect(new Set([1, 2])).to.have.lengthOf(2)', HOLDS],
            ['an item of a Set', 'mandor.expect(new Set([1])).to.include(1)', HOLDS],
            ['a value of a Map', 'mandor.expect(new Map([["a", 1]])).to.include(1)', HOLDS],
            ['not an item of a Set', 'mandor.expect(new Set([1])).to.not.include(2)', HOLDS],
            ['a BigInt above', 'mandor.expect(2n).to.be.above(1)', HOLDS],
            ['a date below', 'mandor.expect(new Date(0)).to.be.below(new Date(1))', HOLDS],
            ['a type named in capitals', 'mandor.expect([]).to.be.an("Array")', HOLDS],
            ['a string named in capitals', 'mandor.expect("a").to.be.a("String")', HOLDS],
            ['a number against a pattern', 'mandor.expect(12).to.match(/1/)', HOLDS],
            [
                'an inherited pair',
                'mandor.expect(Object.create({ a: 1 })).to.include({ a: 1 })',
                HOLDS,
            ],
        ])('%s', async (_name, statement, answer) => {
            expect(await answerTo(statement)).toBe(answer);
        });
    });

    describe('the flags', () => {
        it.each([
            ['true', 'mandor.expect(true).to.be.true', HOLDS],
            ['true is no 1', 'mandor.expect(1).to.be.true', fails('expected 1 to be true')],
            ['false', 'mandor.expect(false).to.be.false', HOLDS],
            ['false is no 0', 'mandor.expect(0).to.be.false', fails('expected 0 to be false')],
            ['null', 'mandor.expect(null).to.be.null', HOLDS],
            [
                'null is no undefined',
                'mandor.expect(undefined).to.be.null',
                fails('expected undefined to be null'),
            ],
            ['undefined', 'mandor.expect(undefined).to.be.undefined', HOLDS],
            [
                'undefined is no null',
                'mandor.expect(null).to.be.undefined',
                fails('expected null to be undefined'),
            ],
            ['exist, for 0', 'mandor.expect(0).to.exist', HOLDS],
            ['exist, for an empty string', 'mandor.expect("").to.exist', HOLDS],
            [
                'null does not exist',
                'mandor.expect(null).to.exist',
                fails('expected null to exist'),
            ],
            ['not exist', 'mandor.expect(undefined).to.not.exist', HOLDS],
            [
                'not true',
                'mandor.expect(true).to.not.be.true',
                fails('expected true not to be true'),
            ],
        ])('%s', async (_name, statement, answer) => {
            expect(await answerTo(statement)).toBe(answer);
        });
    });
});

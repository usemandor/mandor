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
                fails("expected { a: 1 } to have property 'b'"),
            ],
            [
                'a property with its value',
                'mandor.expect({ a: 1 }).to.have.property("a", 1)',
                HOLDS,
            ],
            [
                'a property with another value',
                'mandor.expect({ a: 1 }).to.have.property("a", 2)',
                fails("expected { a: 1 } to have property 'a' of 2, but got 1"),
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
                fails('Target cannot be null or undefined.'),
            ],
            [
                'undefined has none',
                'mandor.expect(undefined).to.have.property("a")',
                fails('Target cannot be null or undefined.'),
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
                fails('expected 5 to be an object'),
            ],
            [
                'the value after one given',
                'mandor.expect({ a: 2 }).to.have.property("a", 2).and.above(1)',
                HOLDS,
            ],
            [
                'a property of the value',
                'mandor.expect({ a: { b: 1 } }).to.have.property("a").with.property("b", 2)',
                fails("expected { b: 1 } to have property 'b' of 2, but got 1"),
            ],
            [
                'not after the value',
                'mandor.expect({ a: 1 }).to.have.property("a").and.not.equal(1)',
                fails('expected 1 to not equal 1'),
            ],
            [
                'not property goes on about its value',
                'mandor.expect({ a: 1 }).to.not.have.property("b").and.eql(undefined)',
                fails('expected undefined to not deeply equal undefined'),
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
                fails('expected [ 1 ] to have a length of 2 but got 1'),
            ],
            [
                'an object with no length',
                'mandor.expect({}).to.have.lengthOf(0)',
                fails("expected {} to have property 'length'"),
            ],
            [
                'null has no length',
                'mandor.expect(null).to.have.lengthOf(0)',
                fails('Target cannot be null or undefined.'),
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
                fails('expected NaN to be above +0'),
            ],
            [
                'a string is no number',
                'mandor.expect("5").to.be.above(1)',
                fails("expected '5' to be a number or a date"),
            ],
        ])('%s', async (_name, statement, answer) => {
            expect(await answerTo(statement)).toBe(answer);
        });
    });

    describe('a value a word cannot judge fails, with not or without it', () => {
        const COMBINATION =
            'the given combination of arguments (undefined and string) is invalid for this assertion. ' +
            'You can use an array, a map, an object, a set, a string, or a weakset instead of a string';
        const NO_TARGET = 'Target cannot be null or undefined.';

        it.each([
            ['include over undefined', 'undefined', 'include("x")', COMBINATION],
            [
                'above over undefined',
                'undefined',
                'be.above(3)',
                'expected undefined to be a number or a date',
            ],
            ['below over a string', '"1"', 'be.below(3)', "expected '1' to be a number or a date"],
            ['lengthOf over undefined', 'undefined', 'have.lengthOf(2)', NO_TARGET],
            ['property over undefined', 'undefined', 'have.property("a")', NO_TARGET],
        ])('%s', async (_name, value, chain, message) => {
            expect(await answerTo(`mandor.expect(${value}).to.${chain}`)).toBe(fails(message));
            expect(await answerTo(`mandor.expect(${value}).to.not.${chain}`)).toBe(fails(message));
        });
    });

    describe('what chai judges, judged as chai does', () => {
        it.each([
            ['the size of a Map', 'mandor.expect(new Map([[1, 2]])).to.have.lengthOf(1)', HOLDS],
            ['the size of a Set', 'mandor.expect(new Set([1, 2])).to.have.lengthOf(2)', HOLDS],
            ['an item of a Set', 'mandor.expect(new Set([1])).to.include(1)', HOLDS],
            ['a value of a Map', 'mandor.expect(new Map([["a", 1]])).to.include(1)', HOLDS],
            ['not an item of a Set', 'mandor.expect(new Set([1])).to.not.include(2)', HOLDS],
            [
                'a BigInt above',
                'mandor.expect(2n).to.be.above(1)',
                fails('expected 2 to be a number or a date'),
            ],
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
            ['false is no 0', 'mandor.expect(0).to.be.false', fails('expected +0 to be false')],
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
            ['not true', 'mandor.expect(true).to.not.be.true', fails('expected true to be false')],
        ])('%s', async (_name, statement, answer) => {
            expect(await answerTo(statement)).toBe(answer);
        });
    });
});

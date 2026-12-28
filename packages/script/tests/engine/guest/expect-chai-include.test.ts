import { beforeAll, describe, expect, it } from 'vitest';

import { newWasmModule, type WasmModule } from '../../../src/engine/wasm-module.js';
import { thrownBy } from './support.js';

let wasm: WasmModule;

beforeAll(async () => {
    wasm = await newWasmModule();
});

/**
 * Each row: a statement and what chai 4, the one of Postman, answers to it. Here it is answered
 * by `expect-include-guest`.
 */
describe('expect of the guest against chai 4: include', () => {
    it.each([
        ['a part of a string', 'mandor.expect("hello").to.include("ell")', 'no'],
        [
            'what a string lacks',
            'mandor.expect("hello").to.include("z")',
            "AssertionError: expected 'hello' to include 'z'",
        ],
        [
            'includes, contain and contains',
            'mandor.expect([1]).to.includes(1); mandor.expect([1]).to.contain(1); mandor.expect([1]).to.contains(1)',
            'no',
        ],
        [
            'not include that fails',
            'mandor.expect([1, 2]).not.to.include(2)',
            'AssertionError: expected [ 1, 2 ] to not include 2',
        ],
        [
            'an array finds NaN',
            'mandor.expect([NaN]).to.include(NaN)',
            'AssertionError: expected [ NaN ] to include NaN',
        ],
        [
            'an array compares by reference',
            'mandor.expect([{}]).to.include({})',
            'AssertionError: expected [ {} ] to include {}',
        ],
        ['deep include by content', 'mandor.expect([{ a: 1 }]).to.deep.include({ a: 1 })', 'no'],
        [
            'deep include that fails',
            'mandor.expect([{ a: 1 }]).to.deep.include({ a: 2 })',
            'AssertionError: expected [ { a: 1 } ] to deep include { a: 2 }',
        ],
        [
            'not deep include that fails',
            'mandor.expect([{ a: 1 }]).to.not.deep.include({ a: 1 })',
            'AssertionError: expected [ { a: 1 } ] to not deep include { a: 1 }',
        ],
        ['a value of a map', 'mandor.expect(new Map([["k", 2]])).to.include(2)', 'no'],
        [
            'an item a set lacks',
            'mandor.expect(new Set([1])).to.include(2)',
            'AssertionError: expected Set{ 1 } to include 2',
        ],
        ['pairs of an object', 'mandor.expect({ a: 1, b: 2 }).to.include({ a: 1 })', 'no'],
        [
            'another value of a key',
            'mandor.expect({ a: 1 }).to.include({ a: 2 })',
            "AssertionError: expected { a: 1 } to have property 'a' of 2, but got 1",
        ],
        [
            'a key that is not there',
            'mandor.expect({ a: 1 }).to.include({ b: undefined })',
            "AssertionError: expected { a: 1 } to have property 'b'",
        ],
        [
            'not with one pair present',
            'mandor.expect({ a: 1, b: 2 }).not.to.include({ a: 1, b: 3 })',
            'no',
        ],
        [
            'not with every pair present',
            'mandor.expect({ a: 1, b: 2 }).not.to.include({ a: 1, b: 2 })',
            "AssertionError: expected { a: 1, b: 2 } to not have property 'a' of 1",
        ],
        [
            'deep include of pairs',
            'mandor.expect({ a: { b: 1 } }).to.deep.include({ a: { b: 1 } })',
            'no',
        ],
        [
            'own include',
            'mandor.expect(Object.create({ a: 1 })).to.own.include({ a: 1 })',
            "AssertionError: expected {} to have own property 'a'",
        ],
        [
            'nested include',
            'mandor.expect({ a: { b: ["x"] } }).to.nested.include({ "a.b[0]": "x" })',
            'no',
        ],
        [
            'a number cannot hold',
            'mandor.expect(12).to.include(1)',
            'AssertionError: the given combination of arguments (number and number) is invalid for this assertion. You can use an array, a map, an object, a set, a string, or a weakset instead of a number',
        ],
        [
            'undefined cannot hold',
            'mandor.expect(undefined).to.include("a")',
            'AssertionError: the given combination of arguments (undefined and string) is invalid for this assertion. You can use an array, a map, an object, a set, a string, or a weakset instead of a string',
        ],
        ['include as a chain word', 'mandor.expect([1, 2]).to.include.members([1])', 'no'],
        ['contain as a chain word', 'mandor.expect({ a: 1, b: 2 }).to.contain.keys("a")', 'no'],
        [
            'include goes on',
            'mandor.expect("abc").to.include("a").and.include("z")',
            "AssertionError: expected 'abc' to include 'z'",
        ],
        ['string of a string', 'mandor.expect("foobar").to.have.string("bar")', 'no'],
        [
            'string that is not there',
            'mandor.expect("foobar").to.have.string("baz")',
            "AssertionError: expected 'foobar' to contain 'baz'",
        ],
        [
            'not string that fails',
            'mandor.expect("foobar").to.not.have.string("bar")',
            "AssertionError: expected 'foobar' to not contain 'bar'",
        ],
        [
            'string over a number',
            'mandor.expect(1).to.have.string("1")',
            'AssertionError: expected 1 to be a string',
        ],
    ])('%s', async (_title, statement, answer) => {
        expect(await thrownBy(wasm, statement)).toBe(answer);
    });
});

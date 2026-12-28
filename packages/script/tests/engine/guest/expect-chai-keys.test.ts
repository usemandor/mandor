import { beforeAll, describe, expect, it } from 'vitest';

import { newWasmModule, type WasmModule } from '../../../src/engine/wasm-module.js';
import { thrownBy } from './support.js';

let wasm: WasmModule;

beforeAll(async () => {
    wasm = await newWasmModule();
});

/**
 * Each row: a statement and what chai 4, the one of Postman, answers to it. Here it is answered
 * by `expect-keys-guest`.
 */
describe('expect of the guest against chai 4: keys', () => {
    it.each([
        ['keys hold', 'mandor.expect({ a: 1, b: 2 }).to.have.keys("a", "b")', 'no'],
        [
            'keys of a list',
            'mandor.expect({ a: 1, b: 2 }).to.have.keys(["a"])',
            "AssertionError: expected { a: 1, b: 2 } to have key 'a'",
        ],
        [
            'keys of an object',
            'mandor.expect({ a: 1 }).to.have.keys({ b: 0 })',
            "AssertionError: expected { a: 1 } to have key 'b'",
        ],
        [
            'key alone',
            'mandor.expect({ a: 1 }).to.have.key("b")',
            "AssertionError: expected { a: 1 } to have key 'b'",
        ],
        [
            'all keys with an extra',
            'mandor.expect({ a: 1, b: 2 }).to.have.all.keys("a")',
            "AssertionError: expected { a: 1, b: 2 } to have key 'a'",
        ],
        ['any keys', 'mandor.expect({ a: 1 }).to.have.any.keys("z", "a")', 'no'],
        [
            'any keys that fail',
            'mandor.expect({ a: 1 }).to.have.any.keys("y", "z")',
            "AssertionError: expected { a: 1 } to have keys 'y', or 'z'",
        ],
        ['include keys', 'mandor.expect({ a: 1, b: 2 }).to.include.all.keys("a")', 'no'],
        [
            'contain keys that fail',
            'mandor.expect({ a: 1 }).to.contain.keys("a", "b", "c")',
            "AssertionError: expected { a: 1 } to contain keys 'a', 'b', and 'c'",
        ],
        [
            'not keys fails',
            'mandor.expect({ a: 1 }).to.not.have.keys("a")',
            "AssertionError: expected { a: 1 } to not have key 'a'",
        ],
        [
            'not any keys fails',
            'mandor.expect({ a: 1 }).to.not.have.any.keys("a", "b")',
            "AssertionError: expected { a: 1 } to not have keys 'a', or 'b'",
        ],
        [
            'keys of a map',
            'mandor.expect(new Map([["a", 1]])).to.have.keys("b")',
            "AssertionError: expected Map{} to have key 'b'",
        ],
        [
            'deep keys of a set',
            'mandor.expect(new Set([{ a: 1 }])).to.have.deep.keys({ a: 2 })',
            'AssertionError: expected Set{ { a: 1 } } to deeply have key { a: 2 }',
        ],
        ['keys of a list by index', 'mandor.expect([1, 2]).to.have.keys(0, 1)', 'no'],
        ['no keys', 'mandor.expect({ a: 1 }).to.have.keys()', 'AssertionError: keys required'],
        [
            'an empty list of keys',
            'mandor.expect({ a: 1 }).to.have.keys([])',
            'AssertionError: keys required',
        ],
        [
            'a list and a text',
            'mandor.expect({ a: 1 }).to.have.keys(["a"], "b")',
            'AssertionError: when testing keys against an object or an array you must give a single Array|Object|String argument or multiple String arguments',
        ],
        [
            'keys of null',
            'mandor.expect(null).to.have.keys("a")',
            'TypeError: Cannot convert undefined or null to object',
        ],
    ])('%s', async (_title, statement, answer) => {
        expect(await thrownBy(wasm, statement)).toBe(answer);
    });
});

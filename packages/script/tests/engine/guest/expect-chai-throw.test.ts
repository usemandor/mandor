import { beforeAll, describe, expect, it } from 'vitest';

import { newWasmModule, type WasmModule } from '../../../src/engine/wasm-module.js';
import { thrownBy } from './support.js';

let wasm: WasmModule;

beforeAll(async () => {
    wasm = await newWasmModule();
});

/**
 * Each row: a statement and what chai 4, the one of Postman, answers to it. Here it is answered
 * by `expect-throw-guest`.
 */
describe('expect of the guest against chai 4: throw', () => {
    it.each([
        ['throw holds', 'mandor.expect(() => { throw new Error("boom"); }).to.throw()', 'no'],
        [
            'throw of nothing thrown',
            'mandor.expect(() => 1).to.throw()',
            'AssertionError: expected [Function] to throw an error',
        ],
        [
            'not throw fails',
            'mandor.expect(() => { throw new TypeError("bad"); }).to.not.throw()',
            "AssertionError: expected [Function] to not throw an error but 'TypeError: bad' was thrown",
        ],
        [
            'throws and Throw',
            'mandor.expect(() => { throw 1; }).to.throws(); mandor.expect(() => 1).to.Throw()',
            'AssertionError: expected [Function] to throw an error',
        ],
        [
            'throw a class',
            'mandor.expect(() => { throw new TypeError("x"); }).to.throw(TypeError)',
            'no',
        ],
        [
            'throw another class',
            'mandor.expect(() => { throw new Error("x"); }).to.throw(TypeError)',
            "AssertionError: expected [Function] to throw 'TypeError' but 'Error: x' was thrown",
        ],
        [
            'not throw that class fails',
            'mandor.expect(() => { throw new TypeError("x"); }).to.not.throw(TypeError)',
            "AssertionError: expected [Function] to not throw 'TypeError' but 'TypeError: x' was thrown",
        ],
        [
            'not throw another class holds',
            'mandor.expect(() => { throw new Error("x"); }).to.not.throw(TypeError)',
            'no',
        ],
        [
            'throw a class with nothing thrown',
            'mandor.expect(() => 1).to.throw(TypeError)',
            'AssertionError: expected [Function] to throw TypeError',
        ],
        [
            'throw a message',
            'mandor.expect(() => { throw new Error("boom"); }).to.throw("oom")',
            'no',
        ],
        [
            'throw another message',
            'mandor.expect(() => { throw new Error("boom"); }).to.throw("bang")',
            "AssertionError: expected [Function] to throw error including 'bang' but got 'boom'",
        ],
        [
            'not throw that message fails',
            'mandor.expect(() => { throw new Error("boom"); }).to.not.throw("boom")',
            "AssertionError: expected [Function] to throw error not including 'boom'",
        ],
        [
            'not throw another message holds',
            'mandor.expect(() => { throw new Error("boom"); }).to.not.throw("bang")',
            'no',
        ],
        [
            'throw a pattern',
            'mandor.expect(() => { throw new Error("boom"); }).to.throw(/z/)',
            "AssertionError: expected [Function] to throw error matching /z/ but got 'boom'",
        ],
        [
            'throw a class and message',
            'mandor.expect(() => { throw new TypeError("boom"); }).to.throw(TypeError, "bang")',
            "AssertionError: expected [Function] to throw error including 'bang' but got 'boom'",
        ],
        [
            'not throw a class and message',
            'mandor.expect(() => { throw new TypeError("boom"); }).to.not.throw(TypeError, "boom")',
            "AssertionError: expected [Function] to not throw 'TypeError' but 'TypeError: boom' was thrown",
        ],
        [
            'throw the same instance',
            'const e = new Error("a"); mandor.expect(() => { throw e; }).to.throw(e)',
            'no',
        ],
        [
            'throw another instance',
            'mandor.expect(() => { throw new Error("b"); }).to.throw(new Error("a"))',
            "AssertionError: expected [Function] to throw 'Error: a' but 'Error: b' was thrown",
        ],
        [
            'not throw the instance fails',
            'const e = new Error("a"); mandor.expect(() => { throw e; }).to.not.throw(e)',
            "AssertionError: expected [Function] to not throw 'Error: a'",
        ],
        [
            'the thrown error is the subject',
            'mandor.expect(() => { throw new Error("boom"); }).to.throw().with.property("message", "bang")',
            "AssertionError: expected Error: boom to have property 'message' of 'bang', but got 'boom'",
        ],
        [
            'a thrown text',
            'mandor.expect(() => { throw "nope"; }).to.throw("yes")',
            "AssertionError: expected [Function] to throw error including 'yes' but got 'nope'",
        ],
        [
            'throw of no function',
            'mandor.expect(1).to.throw()',
            'AssertionError: expected 1 to be a function',
        ],
        [
            'a custom class',
            'class Lost extends Error {} mandor.expect(() => { throw new Lost("x"); }).to.throw(TypeError)',
            "AssertionError: expected [Function] to throw 'TypeError' but 'Error: x' was thrown",
        ],
    ])('%s', async (_title, statement, answer) => {
        expect(await thrownBy(wasm, statement)).toBe(answer);
    });
});

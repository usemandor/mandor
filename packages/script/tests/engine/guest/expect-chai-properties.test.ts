import { beforeAll, describe, expect, it } from 'vitest';

import { newWasmModule, type WasmModule } from '../../../src/engine/wasm-module.js';
import { thrownBy } from './support.js';

let wasm: WasmModule;

beforeAll(async () => {
    wasm = await newWasmModule();
});

/**
 * Each row: a statement and what chai 4, the one of Postman, answers to it. Here it is answered
 * by `expect-property-guest`.
 */
describe('expect of the guest against chai 4: properties', () => {
    it.each([
        ['property holds', 'mandor.expect({ a: 1 }).to.have.property("a")', 'no'],
        [
            'property fails',
            'mandor.expect({ a: 1 }).to.have.property("b")',
            "AssertionError: expected { a: 1 } to have property 'b'",
        ],
        [
            'not property fails',
            'mandor.expect({ a: 1 }).to.not.have.property("a")',
            "AssertionError: expected { a: 1 } to not have property 'a'",
        ],
        [
            'property with value',
            'mandor.expect({ a: 1 }).to.have.property("a", 2)',
            "AssertionError: expected { a: 1 } to have property 'a' of 2, but got 1",
        ],
        [
            'not property with its value',
            'mandor.expect({ a: 1 }).to.not.have.property("a", 1)',
            "AssertionError: expected { a: 1 } to not have property 'a' of 1",
        ],
        [
            'not property with another value',
            'mandor.expect({ a: 1 }).to.not.have.property("a", 2)',
            'no',
        ],
        [
            'property changes the subject',
            'mandor.expect({ a: { b: 1 } }).to.have.property("a").that.has.property("c")',
            "AssertionError: expected { b: 1 } to have property 'c'",
        ],
        [
            'that is a',
            'mandor.expect({ id: "x" }).to.have.property("id").which.is.a("number")',
            "AssertionError: expected 'x' to be a number",
        ],
        [
            'deep property',
            'mandor.expect({ a: { b: 1 } }).to.have.deep.property("a", { b: 1 })',
            'no',
        ],
        [
            'deep property that fails',
            'mandor.expect({ a: { b: 1 } }).to.have.deep.property("a", { b: 2 })',
            "AssertionError: expected { a: { b: 1 } } to have deep property 'a' of { b: 2 }, but got { b: 1 }",
        ],
        [
            'nested property',
            'mandor.expect({ a: { b: [{ c: 1 }] } }).to.have.nested.property("a.b[0].c", 1)',
            'no',
        ],
        [
            'nested property that fails',
            'mandor.expect({ a: {} }).to.have.nested.property("a.b")',
            "AssertionError: expected { a: {} } to have nested property 'a.b'",
        ],
        [
            'nested deep property',
            'mandor.expect({ a: { b: [1] } }).to.have.nested.deep.property("a.b", [2])',
            "AssertionError: expected { a: { b: [ 1 ] } } to have deep nested property 'a.b' of [ 2 ], but got [ 1 ]",
        ],
        [
            'own property',
            'mandor.expect(Object.create({ a: 1 })).to.have.own.property("a")',
            "AssertionError: expected {} to have own property 'a'",
        ],
        [
            'not own property fails',
            'mandor.expect({ a: 1 }).to.not.have.own.property("a")',
            "AssertionError: expected { a: 1 } to not have own property 'a'",
        ],
        [
            'ownProperty',
            'mandor.expect({}).to.have.ownProperty("a")',
            "AssertionError: expected {} to have own property 'a'",
        ],
        [
            'haveOwnProperty',
            'mandor.expect({ a: 2 }).to.haveOwnProperty("a", 1)',
            "AssertionError: expected { a: 2 } to have own property 'a' of 1, but got 2",
        ],
        [
            'inherited property',
            'mandor.expect(Object.create({ a: 1 })).to.have.property("a", 1)',
            'no',
        ],
        [
            'property of a string',
            'mandor.expect("ab").to.have.property("length", 3)',
            "AssertionError: expected 'ab' to have property 'length' of 3, but got 2",
        ],
        [
            'property of null',
            'mandor.expect(null).to.have.property("a")',
            'AssertionError: Target cannot be null or undefined.',
        ],
        [
            'property of undefined with not',
            'mandor.expect(undefined).to.not.have.property("a")',
            'AssertionError: Target cannot be null or undefined.',
        ],
        [
            'property named by a number',
            'mandor.expect([1]).to.have.property(1)',
            'AssertionError: expected [ 1 ] to have property 1',
        ],
        [
            'property named by an object',
            'mandor.expect({}).to.have.property({})',
            'AssertionError: the argument to property must be a string, number, or symbol',
        ],
        [
            'nested by a number',
            'mandor.expect({}).to.have.nested.property(1)',
            'AssertionError: the argument to property must be a string when using nested syntax',
        ],
        [
            'nested and own',
            'mandor.expect({}).to.have.nested.own.property("a")',
            'AssertionError: The "nested" and "own" flags cannot be combined.',
        ],
    ])('%s', async (_title, statement, answer) => {
        expect(await thrownBy(wasm, statement)).toBe(answer);
    });
});

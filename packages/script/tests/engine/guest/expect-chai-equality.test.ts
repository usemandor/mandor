import { beforeAll, describe, expect, it } from 'vitest';

import { newWasmModule, type WasmModule } from '../../../src/engine/wasm-module.js';
import { thrownBy } from './support.js';

let wasm: WasmModule;

beforeAll(async () => {
    wasm = await newWasmModule();
});

/** Each row: a statement and what chai 4, the one of Postman, answers to it. */
describe('expect of the guest against chai 4: equality', () => {
    it.each([
        ['equal holds', 'mandor.expect(1).to.equal(1)', 'no'],
        [
            'equals and eq are equal',
            'mandor.expect(1).to.equals(1); mandor.expect(1).to.eq(1)',
            'no',
        ],
        [
            'equal over another type',
            'mandor.expect("1").to.equal(1)',
            "AssertionError: expected '1' to equal 1",
        ],
        [
            'equal of NaN',
            'mandor.expect(NaN).to.equal(NaN)',
            'AssertionError: expected NaN to equal NaN',
        ],
        [
            'equal of two objects',
            'mandor.expect({}).to.equal({})',
            'AssertionError: expected {} to equal {}',
        ],
        [
            'not equal that fails',
            'mandor.expect("a").to.not.equal("a")',
            "AssertionError: expected 'a' to not equal 'a'",
        ],
        [
            'eq with its own message',
            'mandor.expect(1).to.eq(2, "count")',
            'AssertionError: count: expected 1 to equal 2',
        ],
        [
            'the message of expect',
            'mandor.expect(1, "count").to.equal(2)',
            'AssertionError: count: expected 1 to equal 2',
        ],
        [
            'the message of the word wins',
            'mandor.expect(1, "first").to.equal(2, "second")',
            'AssertionError: second: expected 1 to equal 2',
        ],
        ['eql holds', 'mandor.expect({ a: [1, 2] }).to.eql({ a: [1, 2] })', 'no'],
        [
            'eqls fails',
            'mandor.expect({ a: 1 }).to.eqls({ a: 2 })',
            'AssertionError: expected { a: 1 } to deeply equal { a: 2 }',
        ],
        [
            'not eql that fails',
            'mandor.expect([1]).not.to.eql([1])',
            'AssertionError: expected [ 1 ] to not deeply equal [ 1 ]',
        ],
        [
            'eql compares inherited keys',
            'mandor.expect(Object.create({ a: 1 })).to.eql({})',
            'AssertionError: expected {} to deeply equal {}',
        ],
        ['eql of two maps', 'mandor.expect(new Map([["a", 1]])).to.eql(new Map([["a", 1]]))', 'no'],
        [
            'eql of sets in another order',
            'mandor.expect(new Set([1, 2])).to.eql(new Set([2, 1]))',
            'no',
        ],
        ['eql of two errors', 'mandor.expect(new Error("a")).to.eql(new Error("a"))', 'no'],
        [
            'eql of -0 and 0',
            'mandor.expect(-0).to.eql(0)',
            'AssertionError: expected -0 to deeply equal +0',
        ],
        ['deep equal holds', 'mandor.expect({ a: { b: 1 } }).to.deep.equal({ a: { b: 1 } })', 'no'],
        [
            'deep equal fails',
            'mandor.expect([1, 2]).to.deep.equal([2, 1])',
            'AssertionError: expected [ 1, 2 ] to deeply equal [ 2, 1 ]',
        ],
        [
            'not deep equal fails',
            'mandor.expect({ a: 1 }).to.not.deep.equal({ a: 1 })',
            'AssertionError: expected { a: 1 } to not deeply equal { a: 1 }',
        ],
        [
            'deep holds along the chain',
            'mandor.expect([1]).to.deep.equal([1]).and.equal([1])',
            'no',
        ],
        [
            'a long value is cut',
            'mandor.expect({ alpha: 1, beta: 2, gamma: 3, delta: 4 }).to.equal(1)',
            'AssertionError: expected { alpha: 1, beta: 2, gamma: 3, …(1) } to equal 1',
        ],
        [
            'a long array is cut',
            'mandor.expect([100000, 200000, 300000, 400000, 500000, 600000]).to.equal(1)',
            'AssertionError: expected [ Array(6) ] to equal 1',
        ],
        [
            'a long string is cut',
            'mandor.expect("abcdefghijklmnopqrstuvwxyz abcdefghijklmnopqrstuvwxyz").to.equal("x")',
            "AssertionError: expected 'abcdefghijklmnopqrstuvwxyz abcdefghij…' to equal 'x'",
        ],
    ])('%s', async (_title, statement, answer) => {
        expect(await thrownBy(wasm, statement)).toBe(answer);
    });
});

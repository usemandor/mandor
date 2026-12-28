import { beforeAll, describe, expect, it } from 'vitest';

import { newWasmModule, type WasmModule } from '../../../src/engine/wasm-module.js';
import { thrownBy } from './support.js';

let wasm: WasmModule;

beforeAll(async () => {
    wasm = await newWasmModule();
});

/** Each row: a statement and what chai 4, the one of Postman, answers to it. */
describe('expect of the guest against chai 4: length', () => {
    it.each([
        ['lengthOf holds', 'mandor.expect([1, 2]).to.have.lengthOf(2)', 'no'],
        [
            'length fails',
            'mandor.expect("abc").to.have.length(2)',
            "AssertionError: expected 'abc' to have a length of 2 but got 3",
        ],
        [
            'not length fails',
            'mandor.expect([1]).to.not.have.length(1)',
            'AssertionError: expected [ 1 ] to not have a length of 1',
        ],
        [
            'size of a set',
            'mandor.expect(new Set([1])).to.have.lengthOf(2)',
            'AssertionError: expected Set{ 1 } to have a size of 2 but got 1',
        ],
        [
            'length of what has none',
            'mandor.expect({}).to.have.lengthOf(1)',
            "AssertionError: expected {} to have property 'length'",
        ],
        [
            'length of null',
            'mandor.expect(null).to.have.lengthOf(1)',
            'AssertionError: Target cannot be null or undefined.',
        ],
        [
            'length above',
            'mandor.expect([1, 2]).to.have.length.above(2)',
            'AssertionError: expected [ 1, 2 ] to have a length above 2 but got 2',
        ],
        ['length gt holds', 'mandor.expect("abc").to.have.length.gt(2)', 'no'],
        [
            'length least',
            'mandor.expect([]).to.have.length.of.at.least(1)',
            'AssertionError: expected [] to have a length at least 1 but got +0',
        ],
        [
            'length below',
            'mandor.expect([1, 2]).to.have.lengthOf.below(2)',
            'AssertionError: expected [ 1, 2 ] to have a length below 2 but got 2',
        ],
        [
            'length most',
            'mandor.expect([1, 2]).to.have.length.most(1)',
            'AssertionError: expected [ 1, 2 ] to have a length at most 1 but got 2',
        ],
        [
            'not length above fails',
            'mandor.expect([1, 2]).to.not.have.length.above(1)',
            'AssertionError: expected [ 1, 2 ] to not have a length above 1',
        ],
        [
            'length within',
            'mandor.expect([1]).to.have.length.within(2, 3)',
            'AssertionError: expected [ 1 ] to have a length within 2..3',
        ],
        [
            'size above',
            'mandor.expect(new Map()).to.have.length.above(0)',
            'AssertionError: expected Map{} to have a size above +0 but got +0',
        ],
        [
            'length above of a number',
            'mandor.expect(5).to.have.length.above(1)',
            "AssertionError: expected 5 to have property 'length'",
        ],
        [
            'length above a text',
            'mandor.expect([1]).to.have.length.above("0")',
            'AssertionError: the argument to above must be a number',
        ],
    ])('%s', async (_title, statement, answer) => {
        expect(await thrownBy(wasm, statement)).toBe(answer);
    });
});

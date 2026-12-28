import { beforeAll, describe, expect, it } from 'vitest';

import { newWasmModule, type WasmModule } from '../../../src/engine/wasm-module.js';
import { thrownBy } from './support.js';

let wasm: WasmModule;

beforeAll(async () => {
    wasm = await newWasmModule();
});

/**
 * Each row: a statement and what chai 4, the one of Postman, answers to it. Here it is answered
 * by `expect-number-guest`.
 */
describe('expect of the guest against chai 4: numbers', () => {
    it.each([
        [
            'above fails',
            'mandor.expect(1).to.be.above(2)',
            'AssertionError: expected 1 to be above 2',
        ],
        ['gt holds', 'mandor.expect(3).to.be.gt(2)', 'no'],
        [
            'greaterThan of the same',
            'mandor.expect(2).to.be.greaterThan(2)',
            'AssertionError: expected 2 to be above 2',
        ],
        [
            'not above fails',
            'mandor.expect(3).to.not.be.above(2)',
            'AssertionError: expected 3 to be at most 2',
        ],
        ['least holds', 'mandor.expect(2).to.be.at.least(2)', 'no'],
        [
            'gte fails',
            'mandor.expect(1).to.be.gte(2)',
            'AssertionError: expected 1 to be at least 2',
        ],
        [
            'greaterThanOrEqual not',
            'mandor.expect(2).not.to.be.greaterThanOrEqual(2)',
            'AssertionError: expected 2 to be below 2',
        ],
        [
            'below fails',
            'mandor.expect(600).to.be.below(500)',
            'AssertionError: expected 600 to be below 500',
        ],
        [
            'lt and lessThan',
            'mandor.expect(1).to.be.lt(2); mandor.expect(1).to.be.lessThan(1)',
            'AssertionError: expected 1 to be below 1',
        ],
        [
            'not below fails',
            'mandor.expect(1).to.not.be.below(2)',
            'AssertionError: expected 1 to be at least 2',
        ],
        [
            'most fails',
            'mandor.expect(3).to.be.at.most(2)',
            'AssertionError: expected 3 to be at most 2',
        ],
        [
            'lte not',
            'mandor.expect(2).to.not.be.lte(2)',
            'AssertionError: expected 2 to be above 2',
        ],
        ['lessThanOrEqual holds', 'mandor.expect(2).to.be.lessThanOrEqual(2)', 'no'],
        [
            'above of a string',
            'mandor.expect("3").to.be.above(2)',
            "AssertionError: expected '3' to be a number or a date",
        ],
        [
            'not above of a string',
            'mandor.expect("3").to.not.be.above(2)',
            "AssertionError: expected '3' to be a number or a date",
        ],
        [
            'above a string',
            'mandor.expect(3).to.be.above("2")',
            'AssertionError: the argument to above must be a number',
        ],
        [
            'above of undefined',
            'mandor.expect(undefined).to.be.above(1)',
            'AssertionError: expected undefined to be a number or a date',
        ],
        [
            'above dates',
            'mandor.expect(new Date(0)).to.be.above(new Date(1))',
            'AssertionError: expected 1970-01-01T00:00:00.000Z to be above 1970-01-01T00:00:00.001Z',
        ],
        [
            'a number above a date',
            'mandor.expect(1).to.be.above(new Date(0))',
            'AssertionError: the argument to above must be a number',
        ],
        [
            'a date below a number',
            'mandor.expect(new Date(0)).to.be.below(1)',
            'AssertionError: the argument to below must be a date',
        ],
        ['within holds', 'mandor.expect(2).to.be.within(1, 3)', 'no'],
        [
            'within fails',
            'mandor.expect(4).to.be.within(1, 3)',
            'AssertionError: expected 4 to be within 1..3',
        ],
        [
            'not within fails',
            'mandor.expect(2).to.not.be.within(1, 3)',
            'AssertionError: expected 2 to not be within 1..3',
        ],
        [
            'within texts',
            'mandor.expect(2).to.be.within("1", "3")',
            'AssertionError: the arguments to within must be numbers',
        ],
        [
            'within dates',
            'mandor.expect(new Date(5)).to.be.within(new Date(0), new Date(1))',
            'AssertionError: expected 1970-01-01T00:00:00.005Z to be within 1970-01-01T00:00:00.000Z..1970-01-01T00:00:00.001Z',
        ],
        ['closeTo holds', 'mandor.expect(1.5).to.be.closeTo(1, 0.5)', 'no'],
        [
            'closeTo fails',
            'mandor.expect(2).to.be.closeTo(1, 0.5)',
            'AssertionError: expected 2 to be close to 1 +/- 0.5',
        ],
        [
            'approximately not',
            'mandor.expect(1).to.not.be.approximately(1, 0)',
            'AssertionError: expected 1 not to be close to 1 +/- 0',
        ],
        [
            'closeTo of a text',
            'mandor.expect("1").to.be.closeTo(1, 0.5)',
            "AssertionError: expected '1' to be a number",
        ],
        [
            'closeTo without delta',
            'mandor.expect(1).to.be.closeTo(1)',
            'AssertionError: the arguments to closeTo or approximately must be numbers, and a delta is required',
        ],
        [
            'above of a boxed text',
            'mandor.expect(new String("abc")).to.be.above(1)',
            "AssertionError: expected 'abc' to be a number or a date",
        ],
    ])('%s', async (_title, statement, answer) => {
        expect(await thrownBy(wasm, statement)).toBe(answer);
    });
});

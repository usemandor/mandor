import { beforeAll, describe, expect, it } from 'vitest';

import { newWasmModule, type WasmModule } from '../../../src/engine/wasm-module.js';
import { thrownBy } from './support.js';

let wasm: WasmModule;

beforeAll(async () => {
    wasm = await newWasmModule();
});

/**
 * Each row: a statement and what chai 4, the one of Postman, answers to it. Here it is answered
 * by `expect-value-guest`.
 */
describe('expect of the guest against chai 4: truth', () => {
    it.each([
        ['ok holds', 'mandor.expect(1).to.be.ok', 'no'],
        ['ok fails', 'mandor.expect("").to.be.ok', "AssertionError: expected '' to be truthy"],
        [
            'not ok fails',
            'mandor.expect({}).to.not.be.ok',
            'AssertionError: expected {} to be falsy',
        ],
        ['true fails', 'mandor.expect(1).to.be.true', 'AssertionError: expected 1 to be true'],
        [
            'not true fails',
            'mandor.expect(true).to.not.be.true',
            'AssertionError: expected true to be false',
        ],
        ['false fails', 'mandor.expect(0).to.be.false', 'AssertionError: expected +0 to be false'],
        [
            'not false fails',
            'mandor.expect(false).not.to.be.false',
            'AssertionError: expected false to be true',
        ],
        [
            'null fails',
            'mandor.expect(undefined).to.be.null',
            'AssertionError: expected undefined to be null',
        ],
        [
            'not null fails',
            'mandor.expect(null).not.to.be.null',
            'AssertionError: expected null not to be null',
        ],
        [
            'undefined fails',
            'mandor.expect(null).to.be.undefined',
            'AssertionError: expected null to be undefined',
        ],
        [
            'not undefined fails',
            'mandor.expect(undefined).to.not.be.undefined',
            'AssertionError: expected undefined not to be undefined',
        ],
        ['NaN holds', 'mandor.expect(NaN).to.be.NaN', 'no'],
        [
            'NaN of a string',
            'mandor.expect("a").to.be.NaN',
            "AssertionError: expected 'a' to be NaN",
        ],
        [
            'not NaN fails',
            'mandor.expect(NaN).to.not.be.NaN',
            'AssertionError: expected NaN not to be NaN',
        ],
        ['exist fails', 'mandor.expect(null).to.exist', 'AssertionError: expected null to exist'],
        ['exists holds with zero', 'mandor.expect(0).to.exists', 'no'],
        [
            'not exist fails',
            'mandor.expect("").to.not.exist',
            "AssertionError: expected '' to not exist",
        ],
        ['finite holds', 'mandor.expect(1.5).to.be.finite', 'no'],
        [
            'finite of Infinity',
            'mandor.expect(Infinity).to.be.finite',
            'AssertionError: expected Infinity to be a finite number',
        ],
        [
            'finite of a string',
            'mandor.expect("1").to.be.finite',
            "AssertionError: expected '1' to be a finite number",
        ],
        [
            'not finite fails',
            'mandor.expect(2).to.not.be.finite',
            'AssertionError: expected 2 to not be a finite number',
        ],
        [
            'a message before a flag',
            'mandor.expect(false, "logged in").to.be.ok',
            'AssertionError: logged in: expected false to be truthy',
        ],
        ['empty string', 'mandor.expect("").to.be.empty', 'no'],
        ['empty array', 'mandor.expect([]).to.be.empty', 'no'],
        ['empty object', 'mandor.expect({}).to.be.empty', 'no'],
        [
            'empty map and set',
            'mandor.expect(new Map()).to.be.empty; mandor.expect(new Set()).to.be.empty',
            'no',
        ],
        [
            'an array that is not empty',
            'mandor.expect([1]).to.be.empty',
            'AssertionError: expected [ 1 ] to be empty',
        ],
        [
            'not empty fails',
            'mandor.expect({}).to.not.be.empty',
            'AssertionError: expected {} not to be empty',
        ],
        [
            'empty of a number',
            'mandor.expect(1).to.be.empty',
            'AssertionError: .empty was passed non-string primitive 1',
        ],
        [
            'empty of null',
            'mandor.expect(null).to.be.empty',
            'AssertionError: .empty was passed non-string primitive null',
        ],
        [
            'empty of a function',
            'mandor.expect(function named() {}).to.be.empty',
            'AssertionError: .empty was passed a function named',
        ],
        [
            'empty of a weak map',
            'mandor.expect(new WeakMap()).to.be.empty',
            'AssertionError: .empty was passed a weak collection',
        ],
    ])('%s', async (_title, statement, answer) => {
        expect(await thrownBy(wasm, statement)).toBe(answer);
    });
});

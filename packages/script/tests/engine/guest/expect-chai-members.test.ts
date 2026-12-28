import { beforeAll, describe, expect, it } from 'vitest';

import { newWasmModule, type WasmModule } from '../../../src/engine/wasm-module.js';
import { thrownBy } from './support.js';

let wasm: WasmModule;

beforeAll(async () => {
    wasm = await newWasmModule();
});

/** Each row: a statement and what chai 4, the one of Postman, answers to it. */
describe('expect of the guest against chai 4: members', () => {
    it.each([
        ['members in any order', 'mandor.expect([1, 2, 3]).to.have.members([3, 2, 1])', 'no'],
        [
            'members that differ',
            'mandor.expect([1, 2]).to.have.members([1, 3])',
            'AssertionError: expected [ 1, 2 ] to have the same members as [ 1, 3 ]',
        ],
        [
            'members with duplicates',
            'mandor.expect([1, 1, 2]).to.have.members([1, 2, 2])',
            'AssertionError: expected [ 1, 1, 2 ] to have the same members as [ 1, 2, 2 ]',
        ],
        [
            'not members fails',
            'mandor.expect([1]).to.not.have.members([1])',
            'AssertionError: expected [ 1 ] to not have the same members as [ 1 ]',
        ],
        ['include members', 'mandor.expect([1, 2, 3]).to.include.members([3, 1])', 'no'],
        [
            'include members that fail',
            'mandor.expect([1, 2]).to.include.members([3])',
            'AssertionError: expected [ 1, 2 ] to be a superset of [ 3 ]',
        ],
        [
            'not include members fails',
            'mandor.expect([1, 2]).to.not.include.members([1])',
            'AssertionError: expected [ 1, 2 ] to not be a superset of [ 1 ]',
        ],
        [
            'ordered members',
            'mandor.expect([1, 2]).to.have.ordered.members([2, 1])',
            'AssertionError: expected [ 1, 2 ] to have the same ordered members as [ 2, 1 ]',
        ],
        [
            'include ordered members',
            'mandor.expect([1, 2, 3]).to.include.ordered.members([1, 2])',
            'no',
        ],
        [
            'include ordered members that fail',
            'mandor.expect([1, 2, 3]).to.include.ordered.members([2, 3])',
            'AssertionError: expected [ 1, 2, 3 ] to be an ordered superset of [ 2, 3 ]',
        ],
        [
            'not include ordered members fails',
            'mandor.expect([1, 2]).to.not.include.ordered.members([1])',
            'AssertionError: expected [ 1, 2 ] to not be an ordered superset of [ 1 ]',
        ],
        [
            'members by reference',
            'mandor.expect([{ a: 1 }]).to.have.members([{ a: 1 }])',
            'AssertionError: expected [ { a: 1 } ] to have the same members as [ { a: 1 } ]',
        ],
        ['deep members', 'mandor.expect([{ a: 1 }]).to.have.deep.members([{ a: 1 }])', 'no'],
        [
            'deep members that fail',
            'mandor.expect([{ a: 1 }]).to.have.deep.members([{ a: 2 }])',
            'AssertionError: expected [ { a: 1 } ] to have the same members as [ { a: 2 } ]',
        ],
        [
            'deep ordered members',
            'mandor.expect([[1], [2]]).to.have.deep.ordered.members([[2], [1]])',
            'AssertionError: expected [ [ 1 ], [ 2 ] ] to have the same ordered members as [ [ 2 ], [ 1 ] ]',
        ],
        [
            'same members',
            'mandor.expect([1]).to.have.same.members([2])',
            'AssertionError: expected [ 1 ] to have the same members as [ 2 ]',
        ],
        [
            'members of no array',
            'mandor.expect({}).to.have.members([1])',
            'AssertionError: expected {} to be an array',
        ],
        [
            'members against no array',
            'mandor.expect([1]).to.have.members(1)',
            'AssertionError: expected 1 to be an array',
        ],
        [
            'members of nothing',
            'mandor.expect([]).to.have.members(undefined)',
            'AssertionError: expected undefined to be an array',
        ],
        [
            'included members of nothing',
            'mandor.expect([]).to.include.members(undefined)',
            'AssertionError: expected undefined to be an array',
        ],
        [
            'oneOf of nothing',
            'mandor.expect([]).to.be.oneOf(undefined)',
            'AssertionError: expected undefined to be an array',
        ],
    ])('%s', async (_title, statement, answer) => {
        expect(await thrownBy(wasm, statement)).toBe(answer);
    });
});

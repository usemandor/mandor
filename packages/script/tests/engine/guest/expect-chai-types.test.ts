import { beforeAll, describe, expect, it } from 'vitest';

import { newWasmModule, type WasmModule } from '../../../src/engine/wasm-module.js';
import { thrownBy } from './support.js';

let wasm: WasmModule;

beforeAll(async () => {
    wasm = await newWasmModule();
});

/**
 * Each row: a statement and what chai 4, the one of Postman, answers to it. Here it is answered
 * by `inspect-guest`, `inspect-leaf-guest` and `inspect-list-guest`, which write the values of its messages.
 */
describe('expect of the guest against chai 4: types', () => {
    it.each([
        ['a string', 'mandor.expect("a").to.be.a("string")', 'no'],
        ['an array', 'mandor.expect([]).to.be.an("array")', 'no'],
        [
            'an array is no object',
            'mandor.expect([]).to.be.an("object")',
            'AssertionError: expected [] to be an object',
        ],
        [
            'the article follows the type',
            'mandor.expect(1).to.be.a("object"); ',
            'AssertionError: expected 1 to be an object',
        ],
        ['the type in capitals', 'mandor.expect({}).to.be.a("Object")', 'no'],
        ['null', 'mandor.expect(null).to.be.a("null")', 'no'],
        ['a function, async too', 'mandor.expect(async () => 1).to.be.a("function")', 'no'],
        [
            'not a fails',
            'mandor.expect(1).to.not.be.a("number")',
            'AssertionError: expected 1 not to be a number',
        ],
        [
            'a goes on',
            'mandor.expect("abc").to.be.a("string").and.include("z")',
            "AssertionError: expected 'abc' to include 'z'",
        ],
        ['a as a chain word', 'mandor.expect([1]).to.be.an.instanceof(Array)', 'no'],
        [
            'a with a message',
            'mandor.expect(1).to.be.a("string", "id")',
            'AssertionError: id: expected 1 to be a string',
        ],
        ['instanceof holds', 'mandor.expect(new Date(0)).to.be.instanceof(Date)', 'no'],
        [
            'instanceOf fails',
            'mandor.expect([]).to.be.instanceOf(Map)',
            'AssertionError: expected [] to be an instance of Map',
        ],
        [
            'not instanceof fails',
            'mandor.expect([]).to.not.be.instanceof(Array)',
            'AssertionError: expected [] to not be an instance of Array',
        ],
        [
            'instanceof a class',
            'class User {} mandor.expect({}).to.be.instanceof(User)',
            'AssertionError: expected {} to be an instance of User',
        ],
        [
            'instanceof what is no constructor',
            'mandor.expect(1).to.be.instanceof("Number")',
            'AssertionError: The instanceof assertion needs a constructor but string was given.',
        ],
        [
            'instanceof null',
            'mandor.expect(1).to.be.instanceof(null)',
            'AssertionError: The instanceof assertion needs a constructor but null was given.',
        ],
        ['oneOf holds', 'mandor.expect(200).to.be.oneOf([200, 201])', 'no'],
        [
            'oneOf fails',
            'mandor.expect(404).to.be.oneOf([200, 201])',
            'AssertionError: expected 404 to be one of [ 200, 201 ]',
        ],
        [
            'not oneOf fails',
            'mandor.expect("a").to.not.be.oneOf(["a"])',
            "AssertionError: expected 'a' to not be one of [ 'a' ]",
        ],
        [
            'oneOf by reference',
            'mandor.expect({ a: 1 }).to.be.oneOf([{ a: 1 }])',
            'AssertionError: expected { a: 1 } to be one of [ { a: 1 } ]',
        ],
        ['deep oneOf', 'mandor.expect({ a: 1 }).to.be.deep.oneOf([{ a: 1 }])', 'no'],
        [
            'deep oneOf that fails',
            'mandor.expect({ a: 1 }).to.be.deep.oneOf([{ a: 2 }])',
            'AssertionError: expected { a: 1 } to deeply equal one of [ { a: 2 } ]',
        ],
        ['contain oneOf', 'mandor.expect("hello").to.contain.oneOf(["ell", "z"])', 'no'],
        [
            'contain oneOf that fails',
            'mandor.expect([1]).to.contain.oneOf([2, 3])',
            'AssertionError: expected [ 1 ] to contain one of [ 2, 3 ]',
        ],
        [
            'not contain oneOf fails',
            'mandor.expect([1]).to.not.contain.oneOf([1])',
            'AssertionError: expected [ 1 ] to not contain one of [ 1 ]',
        ],
        [
            'oneOf without a list',
            'mandor.expect(1).to.be.oneOf(1)',
            'AssertionError: expected 1 to be an array',
        ],
        ['respondTo holds', 'mandor.expect({ go() {} }).to.respondTo("go")', 'no'],
        [
            'respondTo of a class',
            'class Car { drive() {} } mandor.expect(Car).to.respondTo("drive")',
            'no',
        ],
        [
            'itself',
            'class Car { static make() {} } mandor.expect(Car).itself.to.respondTo("make")',
            'no',
        ],
        [
            'respondsTo fails',
            'mandor.expect({}).to.respondsTo("go")',
            "AssertionError: expected {} to respond to 'go'",
        ],
        [
            'not respondTo fails',
            'mandor.expect("a").to.not.respondTo("trim")',
            "AssertionError: expected 'a' to not respond to 'trim'",
        ],
        ['satisfy holds', 'mandor.expect(2).to.satisfy((n) => n > 0)', 'no'],
        [
            'satisfies fails',
            'mandor.expect(-1).to.satisfies((n) => n > 0)',
            'AssertionError: expected -1 to satisfy [Function]',
        ],
        [
            'not satisfy fails',
            'mandor.expect(1).to.not.satisfy((n) => n === 1)',
            'AssertionError: expected 1 to not satisfy[Function]',
        ],
        ['match holds', 'mandor.expect("abc").to.match(/b/)', 'no'],
        [
            'matches fails',
            'mandor.expect("abc").to.matches(/z/)',
            "AssertionError: expected 'abc' to match /z/",
        ],
        [
            'not match fails',
            'mandor.expect("abc").not.to.match(/a/)',
            "AssertionError: expected 'abc' not to match /a/",
        ],
        [
            'a of a type that is no text',
            'mandor.expect(1).to.be.a(Number)',
            'TypeError: type.toLowerCase is not a function',
        ],
        [
            'a of no type',
            'mandor.expect(1).to.be.a(undefined)',
            "TypeError: Cannot read properties of undefined (reading 'toLowerCase')",
        ],
    ])('%s', async (_title, statement, answer) => {
        expect(await thrownBy(wasm, statement)).toBe(answer);
    });
});

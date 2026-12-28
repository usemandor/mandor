import { beforeAll, describe, expect, it } from 'vitest';

import { ASSERTION_API } from '../../src/api/assertion-api.js';
import { newWasmModule, type WasmModule } from '../../src/engine/wasm-module.js';
import { lineOf } from '../engine/guest/support.js';

const SYNONYMS = {
    equals: 'equal',
    eq: 'equal',
    eqls: 'eql',
    includes: 'include',
    contain: 'include',
    contains: 'include',
    an: 'a',
    length: 'lengthOf',
    matches: 'match',
    haveOwnProperty: 'ownProperty',
    key: 'keys',
    instanceOf: 'instanceof',
    throws: 'throw',
    Throw: 'throw',
    respondsTo: 'respondTo',
    satisfies: 'satisfy',
    approximately: 'closeTo',
    gt: 'above',
    greaterThan: 'above',
    gte: 'least',
    greaterThanOrEqual: 'least',
    lt: 'below',
    lessThan: 'below',
    lte: 'most',
    lessThanOrEqual: 'most',
    exists: 'exist',
};

let wasm: WasmModule;

beforeAll(async () => {
    wasm = await newWasmModule();
});

describe('ASSERTION_API', () => {
    it('names every word the guest of expect gives, and no other', async () => {
        const found = JSON.parse(
            await lineOf(
                wasm,
                'JSON.stringify(Object.getOwnPropertyNames(Object.getPrototypeOf(mandor.expect(1))))',
            ),
        ) as string[];

        expect(found.sort()).toEqual(ASSERTION_API.map(({ name }) => name).sort());
    });

    it('gives a word that is called a signature and its parameters, and the rest neither', () => {
        for (const word of ASSERTION_API) {
            const called = word.kind === 'verb' || word.kind === 'measure';

            expect(word.signature === undefined).toBe(!called);
            expect(word.parameters.length > 0).toBe(called);
        }
    });

    it('explains the chain words with one text, and each other word with its own', () => {
        const chain = ASSERTION_API.filter(({ kind }) => kind === 'chain');
        const rest = ASSERTION_API.filter((word) => !chain.includes(word));

        expect(new Set(chain.map(({ docKey }) => docKey))).toEqual(
            new Set(['script.assertion.chain']),
        );
        expect(rest.filter(({ name, docKey }) => !docKey.endsWith(`.${name}`))).toEqual(
            rest.filter(({ name }) => Object.hasOwn(SYNONYMS, name)),
        );
    });

    it('explains a synonym with the text of the word it stands for', () => {
        const said = new Map(ASSERTION_API.map(({ name, docKey }) => [name, docKey]));

        for (const [synonym, name] of Object.entries(SYNONYMS)) {
            expect(said.get(synonym)).toBe(said.get(name));
        }
    });
});

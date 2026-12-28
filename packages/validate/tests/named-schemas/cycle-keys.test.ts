import { describe, expect, it } from 'vitest';

import { cycleKeys } from '../../src/named-schemas/cycle-keys.js';

function calling(...names: string[]): string {
    return JSON.stringify({ allOf: names.map((name) => ({ $ref: name })) });
}

const ONE = calling('Two', 'Leaf');
const TWO = calling('One', 'Dated');
const DATED = JSON.stringify({
    $schema: 'http://json-schema.org/draft-07/schema#',
    allOf: [{ $ref: 'One' }],
});
const MODELS = new Map([
    ['One', ONE],
    ['Two', TWO],
    ['Leaf', '{"type":"string"}'],
    ['Dated', DATED],
]);

describe('what the verdict over the models of a cycle depends on', () => {
    it('is one and the same for every member of the cycle', () => {
        const keyOf = cycleKeys(MODELS);

        expect(keyOf(ONE)).toEqual(expect.any(String));
        expect(keyOf(TWO)).toBe(keyOf(ONE));
    });

    it('is another for a member that declares a draft of its own', () => {
        const keyOf = cycleKeys(MODELS);

        expect(keyOf(DATED)).toEqual(expect.any(String));
        expect(keyOf(DATED)).not.toBe(keyOf(ONE));
    });

    it('is none for a schema no model it reaches writes', () => {
        const keyOf = cycleKeys(MODELS);

        expect(keyOf(calling('One', 'Leaf'))).toBeUndefined();
        expect(keyOf('{"type":"string"}')).toBeUndefined();
    });
});

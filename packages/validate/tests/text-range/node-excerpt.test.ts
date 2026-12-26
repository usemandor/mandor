import { getNodeValue, parseTree, type Node } from 'jsonc-parser';
import { describe, expect, it } from 'vitest';

import { excerptOf } from '../../src/text-range/node-excerpt.js';

/** Keys that JSON orders its own way, one written twice, and text that has to be escaped. */
const TEXT = `{
    "b": [1.50, 1e3, -0, true, null, "a\\"b\\u00e9\\n", [], {}],
    "10": "${'x'.repeat(40)}",
    "2": { "${'k'.repeat(40)}": 1 },
    "b2": 1,
    "b2": 2 // the last stands
}`;

function tree(text: string = TEXT): Node {
    const root = parseTree(text);

    if (root === undefined) {
        throw new Error('the fixture is not JSON');
    }

    return root;
}

describe('excerptOf', () => {
    it('writes the start of a value as writing all of it and cutting it would', () => {
        const whole = JSON.stringify(getNodeValue(tree()));
        const limits = Array.from({ length: whole.length + 2 }, (_each, limit) => limit);

        expect(limits.map((limit) => excerptOf(tree(), limit))).toEqual(
            limits.map((limit) => whole.slice(0, limit)),
        );
    });

    it('leaves out a key still without a value in a text half typed', () => {
        expect(excerptOf(tree('{"a": 1, "b": }'), 50)).toBe('{"a":1}');
    });
});

// `schema-resources.ts`: a reference is read from where it is written, so a part with an address
// of its own keeps its pointers and anchors to itself.
import { describe, expect, it } from 'vitest';

import { resourcesOf } from '../../src/schema-resources/schema-resources.js';

const LEAF = { type: 'string' };
const INNER = { $ref: '#/$defs/leaf' };
const PART = { $id: 'https://x.com/part', $defs: { leaf: LEAF }, properties: { a: INNER } };
const ROOT = {
    $defs: { part: PART, 'a b': { $anchor: 'here' } },
    properties: { $id: { type: 'string' } },
    const: { $id: 'https://x.com/data' },
};

describe('the resources of a document', () => {
    const resources = resourcesOf(ROOT);

    it('reads a pointer from the part that has an address', () => {
        expect(resources.targetsOf(INNER, INNER.$ref)).toEqual([LEAF]);
    });

    it('reaches a part by its address, and another by its anchor', () => {
        expect(resources.targetsOf(ROOT, 'https://x.com/part')).toEqual([PART]);
        expect(resources.targetsOf(ROOT, '#here')).toEqual([{ $anchor: 'here' }]);
    });

    it('reaches nothing outside the document, or by what is no text', () => {
        expect(resources.targetsOf(ROOT, 'other.json')).toEqual([]);
        expect(resources.targetsOf({}, '#/$defs/none')).toEqual([]);
        expect(resources.targetsOf(ROOT, 3)).toEqual([]);
    });

    it('takes no address from a property of that name, nor from data', () => {
        expect(resources.addresses).toEqual(['https://x.com/part']);
    });

    it('writes how the checker reaches a part, and the pointer from the top', () => {
        expect(resources.referenceTo(LEAF)).toBe('https://x.com/part#/%24defs/leaf');
        expect(resources.pointerTo(LEAF)).toBe('#/$defs/part/$defs/leaf');
        expect(resources.referenceTo(ROOT.$defs['a b'])).toBe('#/%24defs/a%20b');
        expect([resources.referenceTo({}), resources.pointerTo({})]).toEqual([
            undefined,
            undefined,
        ]);
    });

    it('keeps the first of two parts with one address, and reaches each of a list', () => {
        const first = { $id: 'https://x.com/twice', type: 'string' };
        const allOf = [first, { $id: 'https://x.com/twice' }];
        const twice = resourcesOf({ allOf });

        expect(twice.targetsOf({}, 'https://x.com/twice')).toEqual([first]);
        expect(twice.targetsOf({}, '#/allOf')).toEqual(allOf);
    });

    it('is read once', () => {
        expect(resourcesOf(ROOT)).toBe(resources);
    });
});

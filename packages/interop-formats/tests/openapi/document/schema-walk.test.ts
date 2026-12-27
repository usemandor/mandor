import { describe, expect, it } from 'vitest';

import { pointerOf, referencesOf, stepText } from '../../../src/openapi/document/schema-walk.js';

describe('the references a schema makes', () => {
    it('are found under every keyword that holds a schema, and in no data', () => {
        const found = referencesOf({
            allOf: [{ $ref: '#/a' }],
            not: { $ref: '#/b' },
            properties: { c: { $ref: '#/c' } },
            discriminator: { mapping: { d: '#/d' } },
            default: { $ref: '#/data' },
            example: { $ref: '#/data' },
            required: ['c'],
        });

        expect(found.toSorted()).toEqual(['#/a', '#/b', '#/c', '#/d']);
    });

    it('point by steps written so that they read back', () => {
        const name = 'a/b~c';

        expect(pointerOf(`#/$defs/${stepText(name)}`)).toEqual(['$defs', name]);
        expect(pointerOf('#/$defs/100%')).toEqual(['$defs', '100%']);
        expect(pointerOf('other.json#/a')).toBeUndefined();
        expect(pointerOf('#anchor')).toBeUndefined();
    });
});

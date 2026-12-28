// `model-resource.ts`: a model goes by an address of its own, and says there what it said alone.
import { describe, expect, it } from 'vitest';

import {
    type Addressing,
    addressModel,
    asResource,
} from '../../src/named-schemas/model-resource.js';

function addressing(taken: string[] = []): Addressing {
    return { idKey: '$id', taken: new Set(taken) };
}

describe('the address a model goes by', () => {
    it('is its own when it has one, and ours when not', () => {
        const all = addressing();

        expect(addressModel({ $id: 'https://x.com/a' }, 'A', all)).toBe('https://x.com/a');
        expect(addressModel({ $id: 'b.json' }, 'B', all)).toBe('mandor://model/B/b.json');
        expect(addressModel(true, 'C', all)).toBe('mandor://model/C/');
        expect([...all.taken]).toHaveLength(3);
    });

    it('is ours when another took the one it declares, and what cites it follows', () => {
        const model = {
            $id: 'https://x.com/a',
            properties: {
                whole: { $ref: 'https://x.com/a' },
                place: { $ref: 'https://x.com/a#/$defs/z' },
                own: { $ref: '#/$defs/z' },
                other: { $ref: 'https://x.com/b' },
            },
        };

        expect(addressModel(model, 'A', addressing(['https://x.com/a']))).toBe('mandor://model/A/');
        expect(Object.values(model.properties)).toEqual([
            { $ref: 'mandor://model/A/' },
            { $ref: 'mandor://model/A/#/$defs/z' },
            { $ref: '#/$defs/z' },
            { $ref: 'https://x.com/b' },
        ]);
    });
});

describe('a model among the definitions', () => {
    it('keeps what it wrote beside its reference where a draft reads it alone', () => {
        const model = {
            $schema: 'x',
            $id: 'old',
            $ref: '#/definitions/a',
            allOf: [{ type: 'object' }],
            definitions: {},
        };

        expect(asResource(model, 'urn:a', addressing())).toEqual({
            $id: 'urn:a',
            allOf: [{ type: 'object' }, { $ref: '#/definitions/a' }],
            definitions: {},
        });
    });

    it('is wrapped when it is no object', () => {
        expect(asResource(false, 'urn:a', addressing())).toEqual({ $id: 'urn:a', allOf: [false] });
    });
});

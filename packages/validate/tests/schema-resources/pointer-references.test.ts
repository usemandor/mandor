// `pointer-references.ts`: for what only follows pointers from the top of a document.
import { describe, expect, it } from 'vitest';

import { pointReferences } from '../../src/schema-resources/pointer-references.js';

function pointed(schema: unknown): unknown {
    pointReferences(schema);

    return schema;
}

describe('a document with addresses, read by pointers only', () => {
    it('says every reference from the top, and keeps no address', () => {
        const schema = {
            $ref: 'urn:a',
            $defs: {
                a: { $id: 'urn:a', $ref: '#/x/b', x: { b: { $ref: '#leaf' } } },
                leaf: { $ref: 'urn:none' },
            },
        };

        expect(pointed(schema)).toEqual({
            $ref: '#/$defs/a',
            $defs: {
                a: { $ref: '#/$defs/a/x/b', x: { b: { $ref: '#leaf' } } },
                leaf: { $ref: 'urn:none' },
            },
        });
    });

    it('leaves alone a document that declares none', () => {
        const schema = { $ref: '#node', $defs: { a: { $anchor: 'node' } } };

        expect(pointed(structuredClone(schema))).toEqual(schema);
        expect(pointed(true)).toBe(true);
    });
});

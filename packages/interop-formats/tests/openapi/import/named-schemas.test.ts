import { describe, expect, it } from 'vitest';

import { namedSchemaText } from '../../../src/openapi/import/named-schemas.js';

const TYPE = 'application/json';

function answering(schema: unknown): Record<string, unknown> {
    return { content: { [TYPE]: { schema } } };
}

describe('the schema text of an answer that names components', () => {
    const declared = {
        components: {
            schemas: {
                Pet: { properties: { tag: { $ref: '#/components/schemas/Tag' } } },
                Tag: { type: 'string' },
                Lost: { $ref: '#/paths' },
            },
        },
    };

    it('carries each component it reaches as a definition under its name', () => {
        const text = namedSchemaText(
            answering({ $ref: '#/components/schemas/Pet' }),
            TYPE,
            declared,
        );

        expect(JSON.parse(text ?? '')).toEqual({
            $ref: '#/$defs/Pet',
            $defs: {
                Pet: { properties: { tag: { $ref: '#/$defs/Tag' } } },
                Tag: { type: 'string' },
            },
        });
    });

    it('leaves a reference that names no component as it was written', () => {
        const schema = {
            allOf: [{ $ref: '#/components/schemas/Tag' }, { $ref: 'other.json#/Tag' }],
        };
        const text = namedSchemaText(answering(schema), TYPE, declared);

        expect(JSON.parse(text ?? '')).toMatchObject({
            allOf: [{ $ref: '#/$defs/Tag' }, { $ref: 'other.json#/Tag' }],
        });
    });

    it('is none for a schema that names no component, or one a definition cannot hold', () => {
        const unnamed = [{ type: 'string' }, { $ref: '#/components/schemas/Lost' }, undefined];

        expect(unnamed.map((schema) => namedSchemaText(answering(schema), TYPE, declared))).toEqual(
            [undefined, undefined, undefined],
        );
    });
});

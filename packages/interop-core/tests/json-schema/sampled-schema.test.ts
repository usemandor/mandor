import { describe, expect, it } from 'vitest';

import {
    demandedShape,
    givesValue,
    sampledReferences,
    sampledUnion,
} from '../../src/json-schema/sampled-schema.js';

const PET = { $ref: '#/components/schemas/Pet' };

describe('what a sample reads of a schema', () => {
    it.each([{ example: null }, { const: 1 }, { default: '' }, { examples: [1] }, { enum: [1] }])(
        'takes the value a schema says: %o',
        (node) => {
            expect(givesValue(node)).toBe(true);
            expect(sampledReferences({ ...node, items: PET })).toEqual([]);
        },
    );

    it('takes the first alternative, of one before any', () => {
        expect(sampledUnion({ anyOf: [PET], oneOf: [PET] })).toBe('oneOf');
        expect(sampledUnion({ anyOf: [PET] })).toBe('anyOf');
        expect(sampledUnion({ oneOf: [] })).toBeUndefined();
    });

    it('asks of the least value what is required and what a minimum asks for', () => {
        const cite = (name: string) => ({ $ref: `#/${name}` });
        const schema = {
            required: ['one'],
            properties: { one: cite('a'), other: cite('b') },
            items: cite('c'),
            minItems: 1,
            additionalProperties: cite('d'),
            minProperties: 1,
            prefixItems: [cite('e')],
            allOf: [cite('f')],
            anyOf: [cite('g'), cite('h')],
        };
        const free = { items: cite('c'), additionalProperties: cite('d') };

        expect(demandedShape(schema).references).toEqual(
            ['a', 'c', 'd', 'e', 'f', 'g'].map((name) => `#/${name}`),
        );
        expect(demandedShape(free)).toEqual({ own: 1, references: [] });
    });

    it('follows no model a sample does not read', () => {
        const schema = {
            not: PET,
            $defs: { a: PET },
            oneOf: [{ $ref: '#/a' }, PET],
            properties: { one: { $ref: '#/b' } },
            additionalProperties: { items: { $ref: '#/c' } },
        };

        expect(sampledReferences(schema)).toEqual(['#/b', '#/c', '#/a']);
    });
});

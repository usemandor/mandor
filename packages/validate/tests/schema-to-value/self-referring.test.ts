import { beforeAll, describe, expect, it } from 'vitest';

import { loadSchemaChecker } from '../../src/schema-checker/schema-checker.js';
import { refersToItself } from '../../src/schema-to-value/self-referring.js';
import { schemaToValue } from '../../src/schema-to-value/schema-to-value.js';
import { refusedSamples } from '../support/refused-samples.js';

beforeAll(async () => {
    await loadSchemaChecker();
});

/** A node that hangs from itself and requires something of each level. */
function tree(leaf: object): object {
    const node = {
        type: 'object',
        required: ['id'],
        properties: {
            id: leaf,
            children: { type: 'array', items: { $ref: '#/$defs/node' } },
            next: { $ref: '#/$defs/node' },
        },
    };

    return { $ref: '#/$defs/node', $defs: { node } };
}

describe('whether a schema refers to itself', () => {
    it('says so of a node that hangs from itself', () => {
        expect(refersToItself(tree({ type: 'string' }))).toBe(true);
    });

    it('does not say so of a definition used twice', () => {
        const twice = { a: { $ref: '#/$defs/word' }, b: { $ref: '#/$defs/word' } };

        expect(refersToItself({ properties: twice, $defs: { word: {} } })).toBe(false);
    });
});

describe('where a recursion is cut', () => {
    it.each<[string, object]>([
        ['a format', { type: 'string', format: 'uuid' }],
        ['a floor', { type: 'integer', minimum: 5 }],
        ['a pattern', { type: 'string', pattern: '^[A-Z]{3}$' }],
        ['a length', { type: 'string', minLength: 3 }],
    ])('leaves no level half written under %s', (_name, leaf) => {
        expect(refusedSamples(tree(leaf))).toEqual([]);
    });

    it('cuts none of a deep schema that never refers to itself', () => {
        const leaf = { type: 'string', format: 'uuid' };
        const deep = 'abcdefg'.split('').reduceRight<object>(
            (inner, name) => ({
                type: 'object',
                required: [name],
                properties: { [name]: inner },
            }),
            leaf,
        );

        expect(refusedSamples(deep, 3)).toEqual([]);
        expect(schemaToValue(JSON.stringify(deep), { seed: 1 })).toContain('"g"');
    });
});

import { describe, expect, it } from 'vitest';

import {
    contentOf,
    declares,
    requiredChoice,
    valueOf,
} from '../../../src/openapi/import/parameter-value.js';

const QUERY = { place: 'query', style: 'form', explode: true, schema: {} } as const;

describe('the value a parameter takes', () => {
    it('is the one the document gives, read as its schema types it', () => {
        const schema = { type: 'array' };

        expect(valueOf({ example: '["a","b"]' }, { ...QUERY, schema })).toEqual(['a', 'b']);
        expect(valueOf({ example: '["a"]' }, QUERY)).toBe('["a"]');
    });

    it('is the first allowed only where the url or the document asks for one', () => {
        const schema = { enum: ['x', 'y'] };

        expect(requiredChoice({}, 'path', schema)).toBe('x');
        expect(requiredChoice({ required: true }, 'query', schema)).toBe('x');
        expect(requiredChoice({}, 'query', schema)).toBeUndefined();
    });

    it('is described by a media type only where the parameter has no schema', () => {
        const content = { 'application/json': { example: 1 } };

        expect(contentOf({ content })?.value).toBe(1);
        expect(contentOf({ content, schema: {} })).toBeUndefined();
        expect(declares({ type: ['string', 'null'] }, 'null')).toBe(true);
    });
});

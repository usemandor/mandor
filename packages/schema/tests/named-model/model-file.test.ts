import { describe, expect, it } from 'vitest';

import { parseModelFile } from '../../src/named-model/model-file.js';

describe('the file of a model', () => {
    it('holds its description and its schema as text', () => {
        const file = { description: 'An order', schema: '{"type": "object"}', otro: 1 };

        expect(parseModelFile(file)).toEqual({
            description: 'An order',
            schema: '{"type": "object"}',
        });
    });

    it('reads one that says nothing as an empty schema', () => {
        expect(parseModelFile({})).toEqual({ schema: '' });
        expect(parseModelFile(null)).toEqual({ schema: '' });
    });

    it('refuses a schema that is not text', () => {
        expect(() => parseModelFile({ schema: { type: 'object' } })).toThrow();
    });
});

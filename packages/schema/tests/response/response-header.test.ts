import { describe, expect, it } from 'vitest';

import { responseHeaderSchema } from '../../src/response/response-header.js';

describe('a header an example expects', () => {
    it('reads the pair an earlier release wrote as a row of its name and value', () => {
        expect(responseHeaderSchema.parse(['X-Total', '3'])).toEqual({
            name: 'X-Total',
            value: '3',
        });
    });

    it('keeps the description and the schema of a row', () => {
        const row = {
            name: 'X-Total',
            value: '3',
            description: 'How many there are',
            schema: '{"type": "integer"}',
        };

        expect(responseHeaderSchema.parse(row)).toEqual(row);
    });

    it('reads a row that names no value as one with an empty value', () => {
        expect(responseHeaderSchema.parse({ name: 'Location', schema: '{}' })).toEqual({
            name: 'Location',
            value: '',
            schema: '{}',
        });
    });

    it('refuses what is neither a row nor a pair', () => {
        expect(responseHeaderSchema.safeParse(['only one']).success).toBe(false);
        expect(responseHeaderSchema.safeParse({ value: '3' }).success).toBe(false);
    });
});

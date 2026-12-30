import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { SAVE_EXAMPLE_INPUT } from '../../../src/mcp/example-inputs.js';
import { issuesTold } from '../../../src/mcp/told-issues.js';

const ROW = z.strictObject({ name: z.string(), value: z.string().default('') });
const HEADERS = z.array(z.union([ROW, z.tuple([z.string(), z.string()])]));
const CALL = z.union([z.string().min(1), z.literal(false)]);

function refusals(schema: z.ZodType, value: unknown): string[] {
    const result = schema.safeParse(value);

    return issuesTold(result.error?.issues ?? []).map(
        ({ path, message }) => `${path.join('.')}: ${message}`,
    );
}

describe('telling what is wrong with a value a union takes', () => {
    it('answers an object about its fields and a list about its items', () => {
        expect(refusals(HEADERS, [{ name: 'L', value: 5 }])).toEqual([
            '0.value: Invalid input: expected string, received number',
        ]);
        expect(refusals(HEADERS, [['L', 5]])).toEqual([
            '0.1: Invalid input: expected string, received number',
        ]);
        expect(refusals(HEADERS, [['L']])).toEqual([expect.stringMatching(/^0: .*>=2 items/u)]);
    });

    it('names what it takes when the value is like none of the shapes', () => {
        expect(refusals(HEADERS, [5])).toEqual(['0: Invalid input: expected object or tuple']);
        expect(refusals(CALL, true)).toEqual([': Invalid input: expected string or false']);
    });

    it('leaves alone a union that says what is wrong in words of its own', () => {
        const worded = z.union([ROW, z.literal(false)], { error: 'Send a row or false.' });

        expect(refusals(worded, 5)).toEqual([': Send a row or false.']);
    });

    it('names the field a header of a tool has wrong, and the one it was meant to be', async () => {
        const target = { id: 'a', expectedHash: 'b', name: 'ok' };
        const sent = { ...target, headers: [{ key: 'L', value: 5 }] };
        const result = await SAVE_EXAMPLE_INPUT['~standard'].validate(sent);
        const said = result.issues?.map(({ path = [], message }) => {
            const at = path.map((step) => String(typeof step === 'object' ? step.key : step));

            return `${at.join('.')}: ${message}`;
        });

        expect(said).toEqual([
            'headers.0.name: Invalid input: expected string, received undefined',
            'headers.0.value: Invalid input: expected string, received number',
            expect.stringContaining(
                'headers.0: Unknown field "key". It takes: name, value, description, schema.',
            ),
        ]);
    });
});

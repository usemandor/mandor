import { describe, expect, it } from 'vitest';

import { deletedExample, savedExample } from '../../../src/mcp/example-change.js';
import { SAVE_EXAMPLE_INPUT } from '../../../src/mcp/example-inputs.js';

const KEPT = { name: 'a/b', status: '200', contentType: 'text/plain', body: 'x' };

describe('the change of the examples of a request', () => {
    it('takes two names the tree files alike as one example', () => {
        expect(savedExample([KEPT], { name: 'a:b', body: 'y' })).toEqual({
            examples: [{ ...KEPT, body: 'y' }],
            name: 'a/b',
        });
    });

    it('keeps the names of the others when a first one of a repeated name leaves', () => {
        const twice = [
            { ...KEPT, name: 'ok' },
            { ...KEPT, name: 'ok' },
        ];

        expect(deletedExample(twice, 'ok').examples.map((example) => example.name)).toEqual([
            'ok (2)',
        ]);
    });

    it('refuses an example with no name before anything is read', () => {
        const input = { id: 'w/c/r', expectedHash: 'h', name: '' };

        expect(SAVE_EXAMPLE_INPUT.safeParse(input).success).toBe(false);
    });
});

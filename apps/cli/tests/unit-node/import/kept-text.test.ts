import type { KeptParts, PartName } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { keptText } from '../../../src/import/kept-text.js';

describe('the parts an update leaves, in words', () => {
    it('says each in English, with its row or answer, and never a key of a file', () => {
        const parts: PartName[] = [
            { part: 'environment' },
            { part: 'query', detail: 'limit' },
            { part: 'response', detail: '200' },
            { part: 'inheritedResponses' },
        ];

        expect(keptText([{ parts }])).toBe(
            'environment, query limit, response 200, inherited responses',
        );
    });

    it('names the request when the note speaks of more than one', () => {
        const kept: KeptParts[] = [
            { name: 'List', parts: [{ part: 'url' }] },
            { name: 'Add', parts: [{ part: 'body' }] },
        ];

        expect(keptText(kept)).toBe('List: URL; Add: body');
    });
});

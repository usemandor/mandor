import { openapiFormat } from '@mandor/interop-formats';
import { describe, expect, it } from 'vitest';

import { tellNotWritten } from '../../../src/export/tell-not-written.js';
import { testIo } from '../support/test-io.js';

describe('what an export says did not fit', () => {
    it('names what was left out and the repeated ids, and no other partial loss', () => {
        const { io, err } = testIo(['export'], {});

        tellNotWritten(io, openapiFormat, {
            operations: 1,
            notWritten: [{ why: 'routeNotWritten', names: ['Shop / list'], more: 2 }],
            partly: [
                { why: 'operationIdRepeated', names: ['Shop / copy'] },
                { why: 'tagsDropped', names: ['Shop / other'] },
            ],
        });

        expect(err.text()).toMatch(/^Not written: Shop \/ list and 2 more\. OpenAPI writes one/u);
        expect(err.text()).toContain('Written with an operationId from its route: Shop / copy.');
        expect(err.text()).not.toContain('Shop / other');
    });
});

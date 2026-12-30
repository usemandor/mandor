import { componentModels } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { AS_FOLLOWED, asWritten } from '../../../src/openapi/import/as-written.js';

const SCHEMA = { $ref: '#/components/schemas/Pet' };
const DECLARED = { components: { schemas: { Pet: { type: 'object' } } } };
const HOLDER = { content: { 'application/json': { schema: SCHEMA }, 'text/plain': {} } };

describe('a request or a response as the document wrote it', () => {
    it('tells the schema of a media type with its references, and where they lead', () => {
        const written = asWritten(HOLDER, DECLARED, componentModels(DECLARED).calling);

        expect(written.schema('application/json')).toEqual(SCHEMA);
        expect(written.schema('text/plain')).toBeUndefined();
        expect(JSON.parse(written.named('application/json') ?? '')).toEqual({ $ref: 'Pet' });
        expect(written.root).toBe(DECLARED);
    });

    it('keeps nothing where the writing is not there', () => {
        expect(AS_FOLLOWED.named('application/json')).toBeUndefined();
        expect(AS_FOLLOWED.schema('application/json')).toBeUndefined();
    });
});

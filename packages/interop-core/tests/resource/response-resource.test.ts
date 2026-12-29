// A shared response as an import brings it: `response-resource`.
import { describe, expect, it } from 'vitest';

import { responseFingerprint, responseResourceOf, responseSaidOf } from '../../src/index.js';

const RESPONSE = { name: 'NotFound', status: '404', contentType: '', body: '{}', headers: [] };

describe('a shared response as an import brings it', () => {
    it('keeps what it says, and answers 200 when it says no status', () => {
        expect(responseSaidOf(RESPONSE)).toEqual({ status: '404', body: '{}' });
        expect(responseSaidOf({ status: '' })).toEqual({ status: '200' });
    });

    it('is filed by its name and claimed by what it says, not by where it is', () => {
        const from = { kind: 'openapi', sourceId: 'shop' } as const;
        const resource = responseResourceOf({ ...RESPONSE, folder: ['Errors'] }, from);

        expect(resource).toMatchObject({
            place: 'response',
            route: 'NotFound',
            fields: { status: '404', body: '{}', folder: ['Errors'] },
            origin: { ...from, key: 'NotFound', fingerprint: responseFingerprint(RESPONSE) },
        });
    });
});

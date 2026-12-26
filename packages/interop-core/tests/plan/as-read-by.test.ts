import { describe, expect, it } from 'vitest';

import {
    connectionClaimFingerprint,
    type ExistingResource,
    type ImportResource,
} from '../../src/index.js';
import { asReadBy, connectionReadBy } from '../../src/plan/as-read-by.js';

const SAID = { name: 'Live', transport: 'websocket', url: 'wss://a.test' };
const CLAIM = connectionClaimFingerprint('Live', SAID);

const RESOURCE: ImportResource = {
    place: 'connection',
    itemKind: null,
    route: 'live',
    name: 'Live',
    fields: SAID,
    origin: { kind: 'asyncapi', sourceId: 'orders', fingerprint: CLAIM },
    degradations: [],
};

/** The connection as the workspace holds it, after a person made `edit` of it. */
function standing(edit: Readonly<Record<string, unknown>>): ExistingResource {
    const fields = { ...SAID, ...edit };

    return {
        place: 'connection',
        route: 'live',
        name: 'Live',
        origin: RESOURCE.origin,
        fingerprint: connectionClaimFingerprint('Live', fields),
        fields,
    };
}

describe('a connection that stands, read by what its document says', () => {
    it('hashes the parts the document says and no other', () => {
        expect(connectionReadBy(RESOURCE, { ...SAID, description: 'Mine', id: 'live' })).toBe(
            CLAIM,
        );
        expect(connectionReadBy(RESOURCE, { ...SAID, url: 'wss://b.test' })).not.toBe(CLAIM);
    });

    it('takes for no edit what a person added, and for one what a person changed', () => {
        expect(asReadBy(standing({ description: 'Mine' }), RESOURCE).fingerprint).toBe(CLAIM);
        expect(asReadBy(standing({ url: 'wss://b.test' }), RESOURCE).fingerprint).not.toBe(CLAIM);
    });

    it.each<[string, ExistingResource]>([
        ['is no connection', { ...standing({ description: 'Mine' }), place: 'item' }],
        ['could not be read', { ...standing({ description: 'Mine' }), fields: undefined }],
        ['nobody touched', standing({})],
    ])('leaves as it is one that %s', (_why, current) => {
        expect(asReadBy(current, RESOURCE)).toBe(current);
    });
});

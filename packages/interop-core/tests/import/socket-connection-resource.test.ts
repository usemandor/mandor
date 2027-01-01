import { describe, expect, it } from 'vitest';

import {
    socketConnectionResource,
    type SocketFields,
} from '../../src/import/socket-connection-resource.js';
import { degradation } from '../../src/resource/degradation.js';

const where = { kind: 'insomnia', sourceId: 'wrk_1', route: 'news' } as const;
const NOTES = degradation('urlNotWebsocket', { url: 'said-by-the-format' });

function connection(parts: Record<string, unknown> = {}, degradations = [NOTES]) {
    const fields: SocketFields = {
        name: 'News',
        url: 'wss://localhost:4010/news',
        transport: 'websocket',
        ...parts,
    };

    return socketConnectionResource(fields, where, {
        degradations,
        undialable: 'urlNotWebsocket',
    });
}

describe('a socket connection as an import brings it (socketConnectionResource)', () => {
    it('keeps what its format could not carry ahead of what it says of the address', () => {
        const url = 'https://localhost:4010/news';

        expect(connection({ url }).degradations).toEqual([
            NOTES,
            degradation('urlNotWebsocket', { url }),
        ]);
    });

    /** A variable says the scheme only once it is resolved: nothing to complain of yet. */
    it('takes an address a variable opens as one it can dial', () => {
        expect(connection({ url: '{{base}}/news' }).degradations).toEqual([NOTES]);
    });

    it.each(['', 'localhost:4010', 'wss://'])('says it cannot dial "%s"', (url) => {
        expect(connection({ url }, []).degradations).toEqual([
            degradation('urlNotWebsocket', { url }),
        ]);
    });

    /** The next import writes over what still reads as it was claimed: an edit must not. */
    it('claims a connection by what it says, not by what a file holds empty', () => {
        const claimed = connection().origin.fingerprint;

        expect(connection({ headers: [], environmentId: null }).origin.fingerprint).toBe(claimed);
        expect(
            connection({ headers: [{ key: 'x', value: '1', enabled: true }] }).origin.fingerprint,
        ).not.toBe(claimed);
        expect(connection({ url: 'wss://localhost:4010/other' }).origin.fingerprint).not.toBe(
            claimed,
        );
    });
});

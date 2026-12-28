import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { TLS } from '../support/network-servers.js';
import { watchManager } from '../support/manager-watch.js';

const BAD_PASSPHRASE = { pfx: TLS.pfx, passphrase: 'no' };
const DAMAGED = { pfx: new Uint8Array([1, 2, 3]) };
const NO_PEM = { cert: 'hi', key: TLS.key };

describe('why a connection with an unusable client certificate could not open', () => {
    let watched: ReturnType<typeof watchManager>;

    beforeEach(() => {
        watched = watchManager();
    });

    afterEach(() => {
        watched.manager.disposeAll();
    });

    it.each([
        ['websocket', 'wss://127.0.0.1:1', BAD_PASSPHRASE, 'tls-passphrase'],
        ['websocket', 'wss://127.0.0.1:1', DAMAGED, 'tls-client-cert'],
        ['websocket', 'wss://127.0.0.1:1', NO_PEM, 'tls-client-cert'],
        ['socketio', 'https://127.0.0.1:1', BAD_PASSPHRASE, 'tls-passphrase'],
        ['socketio', 'https://127.0.0.1:1', DAMAGED, 'tls-client-cert'],
        ['graphql', 'wss://127.0.0.1:1', DAMAGED, 'tls-client-cert'],
    ] as const)('names it, over %s to %s with %o', async (transport, url, tls, reason) => {
        const opened = watched.manager.open({ connectionId: 'gateway', transport, url, tls });

        await expect(opened).rejects.toMatchObject({ reason });
    });

    it('reads no certificate where there is no TLS', async () => {
        const opened = watched.manager.open({
            connectionId: 'gateway',
            transport: 'websocket',
            url: 'ws://127.0.0.1:1',
            tls: DAMAGED,
        });

        await expect(opened).rejects.toMatchObject({ reason: 'refused' });
    });
});

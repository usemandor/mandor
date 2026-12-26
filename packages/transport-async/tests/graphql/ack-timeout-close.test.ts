import { createServer } from 'node:http';
import { describe, expect, it } from 'vitest';

import { reportedClose } from '../../src/graphql/ack-timeout-close.js';
import { watchGraphqlClient } from '../support/graphql-client-watch.js';
import { acceptUpgrade } from '../support/mute-ws-server.js';
import { closer, listening } from '../support/network-servers.js';
import { waitFor } from '../support/wait-for.js';

/** A server that opens the line and then answers nothing, not even the closing frame. */
async function startSilentServer() {
    const server = createServer();

    server.on('upgrade', (request, socket) => {
        acceptUpgrade(request, socket, 'graphql-transport-ws');
        socket.resume();
    });

    const close = closer(server);
    const port = await listening(server);

    return { url: `ws://127.0.0.1:${String(port)}`, close };
}

describe('a server that acknowledges nothing and keeps the line', () => {
    it('ends as the acknowledgement that did not come', async () => {
        const silent = await startSilentServer();
        const watched = watchGraphqlClient(silent.url, { ackTimeoutMs: 50 }); // timing-policy: the ack deadline is the rule under test

        try {
            watched.client.open();
            await waitFor(() => {
                expect(watched.closes).toHaveLength(1);
            });

            expect(watched.closes).toEqual([
                { code: 4504, reason: 'Connection acknowledgement timeout' },
            ]);
        } finally {
            watched.client.dispose();
            await silent.close();
        }
    });
});

describe('the close a socket reports', () => {
    it('keeps the code a server gave, acknowledgement or none', () => {
        expect(reportedClose(true, 4400, 'Invalid message')).toEqual([4400, 'Invalid message']);
        expect(reportedClose(false, 1006, '')).toEqual([1006, '']);
    });
});

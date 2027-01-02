import { afterEach, describe, expect, it, vi } from 'vitest';

import type { SocketIoVersion } from '../../src/client/socketio-version.js';
import { type RawEngineServer, startRawEngineServer } from '../support/raw-engine-server.js';
import { openedSocketIoClient, watchSocketIoClient } from '../support/socketio-client-watch.js';

let server: RawEngineServer | undefined;

afterEach(async () => {
    await server?.close();
    server = undefined;
});

/** What a server of each version says so that the root namespace is joined. */
const ADMITS: Record<SocketIoVersion, { joined?: string; unasked?: string }> = {
    v4: { joined: '40{"sid":"a"}' },
    v2: { unasked: '40' },
};

async function openedClient(version: SocketIoVersion) {
    server = await startRawEngineServer(ADMITS[version]);

    return openedSocketIoClient(
        watchSocketIoClient(server.url, { engineTransport: 'websocket-only', version }),
    );
}

/** The events the client wrote, without the packets of the protocol around them. */
function written(): string[] {
    return server?.heard().filter((packet) => packet.startsWith('42')) ?? [];
}

/** Numbers a double would change, inside an object that is one for the server too. */
const BIG = '{"id":12345678901234567890,"over":1e400,"ratio":0.1000000000000000000001,"n":1}';

describe.each(['v4', 'v2'] as const)('a json payload sent to a %s server', (version) => {
    it('writes each number as it was typed, with and without an ack', async () => {
        const { client } = await openedClient(version);

        client.send(BIG, { event: 'order', json: true });
        client.send(BIG, { event: 'order', json: true, ack: { id: 'a', timeoutMs: 5_000 } });
        client.send('12345678901234567890', { event: 'id', json: true });

        await vi.waitFor(() => {
            expect(written()).toHaveLength(3);
        });
        expect(written()).toEqual([
            `42["order",${BIG}]`,
            `420["order",${BIG}]`,
            '42["id",12345678901234567890]',
        ]);
        client.dispose();
    });
});

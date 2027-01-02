// How an event the client read reaches its listeners, in both versions of the protocol.
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { SocketIoVersion } from '../../src/client/socketio-version.js';
import { rawEngineClients } from '../support/raw-engine-client.js';

const connected = rawEngineClients();
const escaped: unknown[] = [];

function keep(error: unknown): void {
    escaped.push(error);
}

afterEach(() => {
    process.off('uncaughtException', keep);
    escaped.length = 0;
});

describe.each<SocketIoVersion>(['v4', 'v2'])('an event on a live %s socket', (version) => {
    it('is not taken for an unreadable packet when its listener throws', async () => {
        const failure = new Error('the listener fails');
        const { client, server, seen } = await connected(version, {
            onMessage: () => {
                throw failure;
            },
        });

        process.on('uncaughtException', keep);
        server.say('42["news",1]');

        await vi.waitFor(() => {
            expect(escaped).toEqual([failure]);
        });
        expect(client.state).toBe('open');
        expect(seen.closed).toEqual([]);
        expect(seen.errors).toEqual([]);
    });

    it('arrives in the order the server said it, one with bytes once they are in', async () => {
        const { server, seen } = await connected(version);
        // Engine.IO 3 writes the type of a binary message in front of its bytes.
        const bytes = version === 'v2' ? new Uint8Array([4, 7]) : new Uint8Array([7]);

        server.say('42["first",1]');
        server.say('451-["file",{"_placeholder":true,"num":0}]');
        server.say(bytes);
        server.say('42["last",1]');

        await vi.waitFor(() => {
            expect(seen.messages.map((message) => message.event)).toEqual([
                'first',
                'file',
                'last',
            ]);
        });
        expect(seen.messages[1]).toMatchObject({ kind: 'binary', data: new Uint8Array([7]) });
    });
});

// A server that disconnects a socket of `socketio-client.ts` says goodbye: it is no drop.
import { describe, expect, it, vi } from 'vitest';

import type { SocketIoVersion } from '../../src/client/socketio-version.js';
import { rawEngineClients } from '../support/raw-engine-client.js';

const connected = rawEngineClients();

describe.each<SocketIoVersion>(['v4', 'v2'])('a %s socket its server disconnects', (version) => {
    it('closes as a goodbye and says it was the server', async () => {
        const { client, server, seen } = await connected(version);

        expect(client.closedByServer).toBe(false);
        server.say('41');

        await vi.waitFor(() => {
            expect(seen.closed).toEqual([{ code: 1000, reason: 'io server disconnect' }]);
        });
        expect(seen.states).toEqual(['connecting', 'open', 'closed']);
        expect(seen.errors).toEqual([]);
        expect(client.closedByServer).toBe(true);
    });
});

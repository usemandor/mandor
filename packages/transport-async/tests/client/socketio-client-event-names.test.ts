// The names of events: any the server writes arrives, and the ones `socketio-reserved-events.ts`
// keeps are refused with `socketio-reserved-event-error.ts`.
import { describe, expect, it, vi } from 'vitest';

import type { SocketIoVersion } from '../../src/client/socketio-dial.js';
import { rawEngineClients } from '../support/raw-engine-client.js';

const connected = rawEngineClients();

describe.each<SocketIoVersion>(['v4', 'v2'])('the event names of a %s socket', (version) => {
    /** The protocol lets a server send under a number or an empty name: both are messages. */
    it.each([
        ['42[5,"x"]', '5'],
        ['42["","x"]', ''],
    ])('hears %s', async (packet, event) => {
        const { server, seen } = await connected(version);

        server.say(packet);

        await vi.waitFor(() => {
            expect(seen.messages).toEqual([{ kind: 'text', data: 'x', event }]);
        });
    });

    it.each(['connect', 'disconnect'])(
        'says that %s is a name Socket.IO keeps, the socket still open',
        async (event) => {
            const { client, server } = await connected(version);

            expect(() => {
                client.send('1', { event });
            }).toThrow(expect.objectContaining({ answer: event }));
            expect(client.state).toBe('open');
            expect(server.heard()).not.toContain(`42["${event}","1"]`);
        },
    );
});

describe('the names each version keeps for itself', () => {
    it.each<[SocketIoVersion, string]>([
        ['v4', 'connect_error'],
        ['v4', 'disconnecting'],
        ['v4', 'newListener'],
        ['v4', 'removeListener'],
        ['v2', 'error'],
        ['v2', 'reconnect'],
        ['v2', 'ping'],
    ])('refuses to send %s as %s', async (version, event) => {
        const { client } = await connected(version);

        expect(() => {
            client.send('1', { event });
        }).toThrow(expect.objectContaining({ name: 'SocketIoReservedEventError' }));
    });

    it('sends a name the other version keeps', async () => {
        const { client, server } = await connected('v2');

        client.send('1', { event: 'newListener' });

        await vi.waitFor(() => {
            expect(server.heard()).toContain('42["newListener","1"]');
        });
    });
});

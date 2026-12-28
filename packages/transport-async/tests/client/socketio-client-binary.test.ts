import { afterEach, describe, expect, it } from 'vitest';

import { openedSocketIoClient, watchSocketIoClient } from '../support/socketio-client-watch.js';
import { startSocketIoServer, type SocketIoServer } from '../support/socketio-server.js';
import { waitFor } from '../support/wait-for.js';

describe('bytes on a Socket.IO client', () => {
    let server: SocketIoServer | undefined;

    afterEach(async () => {
        await server?.close();
        server = undefined;
    });

    async function emitted(data: Uint8Array): Promise<unknown[][]> {
        server = await startSocketIoServer();

        const watched = watchSocketIoClient(server.url);

        await openedSocketIoClient(watched);
        watched.client.send(data, { event: 'blob' });
        watched.client.send('after', { event: 'mark' });
        await waitFor(() => {
            expect(server?.receivedArgs()).toHaveLength(2);
        });
        watched.client.dispose();

        return server.receivedArgs();
    }

    it('leave as one binary argument, with the bytes of the view and no other', async () => {
        const whole = Uint8Array.of(9, 0, 1, 255, 9);

        const [first] = await emitted(whole.subarray(1, 4));

        expect(first).toEqual([Buffer.from([0, 1, 255])]);
    });

    it('leave with no argument when there are none', async () => {
        const [first] = await emitted(new Uint8Array());

        expect(first).toEqual([]);
    });
});

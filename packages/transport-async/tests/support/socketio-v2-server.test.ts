import { once } from 'node:events';

import { afterEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';

import { startSocketIoV2Server, type SocketIoV2Server } from './socketio-v2-server.js';

let server: SocketIoV2Server | undefined;
let socket: WebSocket | undefined;

afterEach(async () => {
    socket?.terminate();
    await server?.close();
    server = undefined;
    socket = undefined;
});

/** One poll of a client that was already greeted, or a failure once nobody answers it. */
async function poll(url: string): Promise<string> {
    const answer = await fetch(`${url}/socket.io/?EIO=3&transport=polling&sid=v2`, {
        signal: AbortSignal.timeout(2000),
    });

    return answer.text();
}

describe('the v2 server of the suite', () => {
    /**
     * The answer to a probe and the end of a poll travel by two sockets: a client that hears the
     * end first polls once more, and waits for that poll before it moves.
     */
    it('lets go of the poll of a client that has begun to move to a websocket', async () => {
        server = await startSocketIoV2Server();
        socket = new WebSocket(
            `${server.url.replace('http', 'ws')}/socket.io/?EIO=3&transport=websocket&sid=v2`,
        );
        await once(socket, 'open');
        socket.send('2probe');
        await once(socket, 'message');

        await expect(poll(server.url)).resolves.toBe('1:6');
    });
});

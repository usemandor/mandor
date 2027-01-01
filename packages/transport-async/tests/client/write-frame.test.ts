import { afterEach, describe, expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';

import { writeFrame } from '../../src/client/write-frame.js';
import { startEchoServer, type EchoServer } from '../support/echo-server.js';
import { waitFor } from '../support/wait-for.js';

let server: EchoServer | undefined;

afterEach(async () => {
    await server?.close();
    server = undefined;
});

async function opened(): Promise<WebSocket> {
    server = await startEchoServer();

    const socket = new WebSocket(server.url);

    await new Promise((resolve) => {
        socket.once('open', resolve);
    });

    return socket;
}

describe('a frame written to a websocket', () => {
    it('is not said to be unsent once it left', async () => {
        const socket = await opened();
        const unsent = vi.fn();

        writeFrame(socket, 'hola', unsent);
        await waitFor(() => {
            expect(server?.received()).toEqual(['hola']);
        });
        socket.terminate();

        expect(unsent).not.toHaveBeenCalled();
    });

    /** The line can be gone a turn before the socket says so, and its buffer reads empty then. */
    it('is said to be unsent when the line under it was already gone', async () => {
        const socket = await opened();
        const unsent = vi.fn();

        socket.terminate();
        writeFrame(socket, 'hola', unsent);

        await waitFor(() => {
            expect(unsent).toHaveBeenCalledTimes(1);
        });
    });
});

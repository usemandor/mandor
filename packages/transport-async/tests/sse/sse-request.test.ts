import { afterEach, describe, expect, it } from 'vitest';

import { requestSse } from '../../src/sse/sse-request.js';
import { startSseServer, type SseServer } from '../support/sse-server.js';

let server: SseServer | undefined;

afterEach(async () => {
    await server?.close();
    server = undefined;
});

describe('a stream asked for', () => {
    it('answers its status and holds its one socket until the client goes', async () => {
        server = await startSseServer();

        const { client, response } = requestSse(
            new URL(server.url),
            { accept: 'text/event-stream' },
            {},
            new AbortController().signal,
        );
        const { body, statusCode } = await response;

        body.on('error', () => undefined);

        expect(statusCode).toBe(200);
        await client.destroy();
        expect(client.destroyed).toBe(true);
    });

    /** A stream closed before its library loaded gets here already cut. */
    it('asks the server for nothing when it was cut before it dialed', async () => {
        server = await startSseServer();

        const cut = new AbortController();

        cut.abort();

        const { client, response } = requestSse(new URL(server.url), {}, {}, cut.signal);

        await expect(response).rejects.toThrow();
        expect(server.requests).toHaveLength(0);
        await client.destroy();
    });
});

import { describe, expect, it } from 'vitest';

import { startTcpServer } from '../support/raw-server.js';
import { runCall } from '../support/run-call.js';
import { started } from '../support/started.js';

/** One call to a port that reads the request and then says `answer` and hangs up. */
async function hungUpBy(answer: string) {
    const server = await started(
        startTcpServer((socket) => {
            socket.once('data', () => socket.end(answer));
        }),
    );
    const run = runCall('Unary', { url: server.url });

    run.call.send('{}');

    return run.end;
}

describe('a port that does not speak HTTP/2', () => {
    it.each(['HTTP/1.1 400 Bad Request\r\ncontent-length: 2\r\n\r\nno', 'SSH-2.0-x\r\n'])(
        'is told by what it answers: %o',
        async (answer) => {
            expect(await hungUpBy(answer)).toMatchObject({
                code: 14,
                message: 'What answered does not speak HTTP/2',
                failure: 'no-http2',
            });
        },
    );

    /** A TLS port does exactly this to a plain connection: only what was seen is said. */
    it('says of one that hangs up without a word that no HTTP/2 was spoken', async () => {
        expect(await hungUpBy('')).toMatchObject({
            code: 14,
            message: 'The connection was closed before any HTTP/2',
            failure: 'no-http2',
        });
    });
});

describe('a connection that failed', () => {
    it('is told by its cause, without the noise of the library', async () => {
        const run = runCall('Unary', { url: 'grpc://127.0.0.1:1' });

        expect((await run.end).message).toBe('connect ECONNREFUSED 127.0.0.1:1');
    });
});

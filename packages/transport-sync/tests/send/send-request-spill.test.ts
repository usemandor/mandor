import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';

import type { SpillPort, SyncRequest } from '../../src/request/sync-request.js';
import { sendRequest } from '../../src/send/send-request.js';
import { request } from '../support/cookie-fixtures.js';
import { startEchoServer, type EchoServer } from '../support/http-server.js';
import { memorySpill, type MemorySpill } from '../support/memory-spill.js';

let server: EchoServer;

afterEach(async () => {
    await server.close();
});

/** A port that spills every body past four bytes, and keeps each spill it opened. */
function spills(): { port: SpillPort; opened: MemorySpill[] } {
    const opened: MemorySpill[] = [];
    const port: SpillPort = {
        thresholdBytes: 4,
        open: () => {
            const spill = memorySpill();

            opened.push(spill);

            return Promise.resolve(spill);
        },
    };

    return { port, opened };
}

function send(url: string, port: SpillPort, overrides: Partial<SyncRequest> = {}) {
    return sendRequest(request(url, { spill: port, ...overrides }), new AbortController().signal);
}

/** How each spill ended: filed, discarded or neither. */
function endsOf(opened: readonly MemorySpill[]): string[] {
    return opened.map((spill) => {
        const end = spill.finished() ? 'filed' : 'open';

        return spill.aborted() ? 'discarded' : end;
    });
}

function redirectTo(to: string): string {
    return `${server.origin}/redirect?status=302&to=${encodeURIComponent(to)}`;
}

/** A server that asks for Digest with a long page, and answers it with another. */
async function startDigestServer(): Promise<EchoServer> {
    const digest = createServer((incoming, outgoing) => {
        const answered = incoming.headers.authorization !== undefined;

        outgoing.writeHead(answered ? 200 : 401, {
            'www-authenticate': 'Digest realm="r", nonce="n", qop="auth"',
        });
        outgoing.end(answered ? 'welcome home' : 'who are you');
    });

    await new Promise<void>((resolve) => {
        digest.listen(0, '127.0.0.1', resolve);
    });

    return {
        origin: `http://127.0.0.1:${String((digest.address() as AddressInfo).port)}`,
        close: () =>
            new Promise<void>((resolve) => {
                digest.close(() => {
                    resolve();
                });
            }),
    };
}

describe('the spills of a send that takes several hops', () => {
    it('discards the body of a followed redirect and files none when the last one is small', async () => {
        server = await startEchoServer();
        const { port, opened } = spills();

        const response = await send(redirectTo(server.origin), port);

        expect(response.body.kind).toBe('inline');
        expect(endsOf(opened)).toEqual(['discarded']);
    });

    it('files the body of a redirect it does not follow', async () => {
        server = await startEchoServer();
        const { port, opened } = spills();

        const response = await send(redirectTo(server.origin), port, {
            redirects: { follow: false, max: 5 },
        });

        expect(response.body).toMatchObject({ kind: 'spilled', ref: 'spill-ref' });
        expect(endsOf(opened)).toEqual(['filed']);
    });

    it('files nothing when a later hop fails', async () => {
        server = await startEchoServer();
        const { port, opened } = spills();

        await expect(send(redirectTo(`${server.origin}/reset`), port)).rejects.toMatchObject({
            reason: 'closed',
        });

        expect(endsOf(opened)).toEqual(['discarded']);
    });

    it('discards the body of a Digest 401 it answers and files the one that follows', async () => {
        server = await startDigestServer();
        const { port, opened } = spills();

        const response = await send(`${server.origin}/`, port, {
            auth: { scheme: 'digest', username: 'ana', password: 'secret' },
        });

        expect(response.status).toBe(200);
        expect(endsOf(opened)).toEqual(['discarded', 'filed']);
    });
});

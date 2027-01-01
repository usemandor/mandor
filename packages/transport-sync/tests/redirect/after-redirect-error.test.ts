import { createServer } from 'node:net';

import { afterEach, describe, expect, it } from 'vitest';

import { AfterRedirectError } from '../../src/redirect/after-redirect-error.js';
import { followRedirects } from '../../src/redirect/follow-redirects.js';
import type { SyncRequest } from '../../src/request/sync-request.js';
import type { SyncResponse } from '../../src/response/sync-response.js';
import { sendRequest } from '../../src/send/send-request.js';
import { SyncSendError } from '../../src/send/sync-send-error.js';
import { type EchoServer, startEchoServer } from '../support/http-server.js';

let server: EchoServer | undefined;

afterEach(async () => {
    await server?.close();
    server = undefined;
});

function posting(url: string): SyncRequest {
    return {
        method: 'POST',
        url,
        headers: [],
        body: new TextEncoder().encode('{"name":"Ada"}'),
        spill: {
            open: () => Promise.reject(new Error('the spill must not open')),
            thresholdBytes: 1 << 20,
        },
        timeouts: { connectMs: 2_000, totalMs: 5_000 },
        tls: { verify: false },
        redirects: { follow: true, max: 5 },
    };
}

/** An address of this machine nobody listens at. */
async function deadOrigin(): Promise<string> {
    const taken = createServer();

    await new Promise<void>((resolve) => {
        taken.listen(0, '127.0.0.1', resolve);
    });

    const address = taken.address();

    await new Promise((resolve) => {
        taken.close(resolve);
    });

    if (address === null || typeof address === 'string') {
        throw new Error('the server took no port');
    }

    return `http://127.0.0.1:${String(address.port)}`;
}

function failureOf(sent: Promise<unknown>): Promise<unknown> {
    return sent.then(
        () => undefined,
        (error: unknown) => error,
    );
}

describe('a send that fails after the server redirected it', () => {
    /** The first server has the request by then: saying it was not reached invites sending again. */
    it.each([302, 307])(
        'says a server took it, when a %i leads where nobody is',
        async (status) => {
            server = await startEchoServer();

            const to = encodeURIComponent(await deadOrigin());
            const url = `${server.origin}/redirect?status=${String(status)}&to=${to}`;
            const failed = await failureOf(sendRequest(posting(url), new AbortController().signal));

            expect(failed).toBeInstanceOf(SyncSendError);
            expect(failed).toMatchObject({ reason: 'redirect-unreached' });
            expect(String(failed)).toContain('ECONNREFUSED');
        },
    );

    it('keeps the reason of a hop that reached its server', async () => {
        server = await startEchoServer();

        const cutting = createServer((line) => {
            line.on('error', () => undefined);
            line.once('data', () => line.destroy());
        });

        await new Promise<void>((resolve) => {
            cutting.listen(0, '127.0.0.1', resolve);
        });

        const address = cutting.address();
        const port = typeof address === 'object' ? String(address?.port) : '';
        const to = encodeURIComponent(`http://127.0.0.1:${port}`);
        const url = `${server.origin}/redirect?status=307&to=${to}`;
        const failed = await failureOf(sendRequest(posting(url), new AbortController().signal));

        cutting.close();

        expect(failed).toMatchObject({ reason: 'closed' });
    });

    it('leaves the failure of the first hop as it came', async () => {
        const gone = new Error('gone');
        const failed = await failureOf(
            followRedirects(posting('http://a.test/one'), () => Promise.reject(gone)),
        );

        expect(failed).toBe(gone);
    });

    it('carries the failure of a later hop', async () => {
        const gone = new Error('gone');
        const moved: Partial<SyncResponse> = { status: 307, headers: [['location', '/two']] };
        let sent = 0;
        const failed = await failureOf(
            followRedirects(posting('http://a.test/one'), () => {
                sent += 1;

                return sent === 1
                    ? Promise.resolve({ ...EMPTY_ANSWER, ...moved })
                    : Promise.reject(gone);
            }),
        );

        expect(failed).toBeInstanceOf(AfterRedirectError);
        expect(failed).toMatchObject({ why: gone, cause: gone });
    });
});

const EMPTY_ANSWER: SyncResponse = {
    status: 200,
    statusText: '',
    httpVersion: '1.1',
    headers: [],
    body: { kind: 'inline', bytes: new Uint8Array() },
    sizes: {
        transferredBytes: 0,
        bodyBytes: 0,
        decoded: false,
        headerBytes: 0,
        requestHeaderBytes: 0,
        requestBodyBytes: 0,
    },
    timings: { dnsMs: 0, connectMs: 0, tlsMs: 0, firstByteMs: 0, totalMs: 0, viaProxy: false },
    redirects: [],
};

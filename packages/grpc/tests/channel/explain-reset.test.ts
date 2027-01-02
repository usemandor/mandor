import { readFileSync } from 'node:fs';
import { createSecureServer } from 'node:http2';
import { type AddressInfo, createServer, type Socket } from 'node:net';
import { createServer as createTlsServer, type TlsOptions } from 'node:tls';

import { describe, expect, it, vi } from 'vitest';

import { clientEndOf } from '../../src/call/call-end-of.js';
import { ChannelOpenError } from '../../src/channel/channel-open-error.js';
import { explainReset } from '../../src/channel/explain-reset.js';
import { openGrpcChannel } from '../../src/channel/open-grpc-channel.js';
import { runCall } from '../support/run-call.js';
import { started } from '../support/started.js';

function read(name: string): Buffer {
    return readFileSync(new URL(`../support/tls/${name}`, import.meta.url));
}

const PAIR = { cert: read('cert.pem'), key: read('key.pem'), ALPNProtocols: ['h2'] };
const WANTS_ONE = { ...PAIR, ca: PAIR.cert, requestCert: true, rejectUnauthorized: true };

/** A server that takes the handshake and resets the line, its reason lost on the way. */
function resets(line: Socket): void {
    const server = createTlsServer(PAIR, () => {
        line.resetAndDestroy();
    });

    server.on('tlsClientError', () => undefined);
    server.emit('connection', line);
}

/** A server whose reason gets through. */
function says(options: TlsOptions): (line: Socket) => void {
    return (line) => {
        const server = createTlsServer(options);

        server.on('tlsClientError', () => undefined);
        server.emit('connection', line);
    };
}

/** A server that answers the line as one of HTTP/2 does. */
function serves(line: Socket): void {
    const server = createSecureServer(PAIR);

    server.on('tlsClientError', () => undefined);
    server.emit('connection', line);
}

/** Treats each line as its turn says, the last one from then on. */
async function serverOf(turns: readonly ((line: Socket) => void)[]) {
    const dialled: Socket[] = [];
    const server = createServer((line) => {
        line.on('error', () => undefined);
        dialled.push(line);
        turns[Math.min(dialled.length, turns.length) - 1]?.(line);
    });

    await started(
        new Promise<{ stop: () => void }>((resolve) => {
            server.listen(0, '127.0.0.1', () => {
                resolve({
                    stop: () => {
                        dialled.forEach((line) => {
                            line.destroy();
                        });
                        server.close();
                    },
                });
            });
        }),
    );

    const { port } = server.address() as AddressInfo;

    return { dialled, url: `grpcs://127.0.0.1:${String(port)}` };
}

const tls = { verify: false };

describe('a secure line that is reset before any HTTP/2', () => {
    it('is asked again for the reason the reset took along', async () => {
        const { url, dialled } = await serverOf([resets, says(WANTS_ONE)]);
        const run = runCall('Unary', { url, tls });

        run.call.send('{}');

        expect(await run.end).toMatchObject({
            failure: 'client-certificate-required',
            source: 'client',
        });
        expect(run.reports.map((report) => report.kind)).toEqual(['unsent', 'end']);
        expect(dialled).toHaveLength(2);
    });

    it('refuses a channel with that reason', async () => {
        const { url } = await serverOf([resets, says(WANTS_ONE)]);
        const opening = openGrpcChannel({ url, tls }, () => undefined);

        await expect(opening).rejects.toBeInstanceOf(ChannelOpenError);
        await expect(opening).rejects.toMatchObject({
            end: { failure: 'client-certificate-required' },
        });
    });

    it('is told as what it was when there is no reason to hear', async () => {
        const { url, dialled } = await serverOf([resets]);
        const run = runCall('Unary', { url, tls });

        run.call.send('{}');

        expect(await run.end).toMatchObject({ failure: 'unanswered' });
        expect(dialled).toHaveLength(2);
    });

    it('is not made up of a server that is there the next time', async () => {
        const { url } = await serverOf([resets, says(PAIR)]);
        const run = runCall('Unary', { url, tls });

        run.call.send('{}');

        expect(await run.end).toMatchObject({ failure: 'unanswered' });
    });
});

/** A server that takes the line and never says a word. */
function silent(line: Socket): void {
    line.resume();
}

/** A unary call to a line that is reset and then keeps quiet, once it is being asked again. */
async function askedAgain(options: { connectTimeoutMs?: number; deadlineMs?: number } = {}) {
    const { url, dialled } = await serverOf([resets, silent]);
    const began = Date.now();
    const run = runCall('Unary', { url, tls, ...options });

    run.call.send('{}');
    await vi.waitFor(() => {
        expect(dialled).toHaveLength(2);
    });

    return { run, dialled, began };
}

async function closed(line: Socket | undefined): Promise<void> {
    await vi.waitFor(() => {
        expect(line?.destroyed).toBe(true);
    });
}

describe('asking a reset line again', () => {
    it('is given up by a cancel, which is what the call then says', async () => {
        const { run, dialled, began } = await askedAgain();

        run.call.cancel();

        expect(await run.end).toMatchObject({ code: 1, message: 'Cancelled on client' });
        await closed(dialled[1]);
        expect(Date.now() - began).toBeLessThan(2_500);
    });

    it('is dropped with a call that is disposed of, and says nothing', async () => {
        const { run, dialled, began } = await askedAgain();

        run.call.dispose();

        await closed(dialled[1]);
        expect(Date.now() - began).toBeLessThan(2_500);
        expect(run.reports.map((report) => report.kind)).not.toContain('end');
    });

    it('is given up with the opening of a channel', async () => {
        const { url, dialled } = await serverOf([resets, silent]);
        const opening = new AbortController();
        const opened = openGrpcChannel({ url, tls, signal: opening.signal }, () => undefined);
        const refused = expect(opened).rejects.toMatchObject({ end: { code: 1 } });

        await vi.waitFor(() => {
            expect(dialled).toHaveLength(2);
        });
        opening.abort();

        await refused;
        await closed(dialled[1]);
    });

    it.each([{ connectTimeoutMs: 1_500 }, { deadlineMs: 1_500 }])(
        'stays within %o, over one dial more and no other',
        async (limit) => {
            const { run, dialled, began } = await askedAgain(limit);

            expect(dialled[0]?.destroyed).toBe(true);
            expect(await run.end).toMatchObject({ failure: 'unanswered' });
            expect(Date.now() - began).toBeLessThan(2_500);
            expect(dialled).toHaveLength(2);
        },
    );

    it('keeps the end it had when the line connects this time, and hangs up', async () => {
        const { url, dialled } = await serverOf([serves]);
        const end = clientEndOf(14, 'gone', 'unanswered');
        const patience = { until: Number.POSITIVE_INFINITY, signal: undefined };

        expect(await explainReset(end, { url, tls }, patience)).toBe(end);
        await closed(dialled[0]);
        expect(dialled).toHaveLength(1);
    });

    it('is not tried once its time is over', async () => {
        const end = clientEndOf(14, 'gone', 'unanswered');
        const connection = { url: 'grpcs://127.0.0.1:1', tls };

        expect(await explainReset(end, connection, { until: 0, signal: undefined })).toBe(end);
    });
});

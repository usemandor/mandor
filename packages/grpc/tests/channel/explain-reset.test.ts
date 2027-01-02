import { readFileSync } from 'node:fs';
import { type AddressInfo, createServer, type Socket } from 'node:net';
import { createServer as createTlsServer, type TlsOptions } from 'node:tls';

import { describe, expect, it } from 'vitest';

import { ChannelOpenError } from '../../src/channel/channel-open-error.js';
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

import { readFileSync } from 'node:fs';
import { createSecureServer } from 'node:http2';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { SyncRequest } from '@mandor/transport-sync';

import { dispatchItem } from '../../src/request/dispatch-item.js';
import type { DialNetwork } from '../../src/network/network-for.js';
import type { SentRequest } from '../../src/request/send-event.js';
import { contextOf, inputOf, SIGNAL } from './support/dispatch-fixture.js';
import { startSendFixture, TRANSPORT, type SendFixture } from './support/send-fixture.js';

const MIB = 1024 * 1024;

/** The self-signed pair of the network tests. */
const PAIR = {
    cert: readFileSync(fileURLToPath(new URL('../network/support/tls/cert.pem', import.meta.url))),
    key: readFileSync(fileURLToPath(new URL('../network/support/tls/key.pem', import.meta.url))),
};

let fixture: SendFixture;

beforeEach(async () => {
    fixture = await startSendFixture();
});

afterEach(async () => {
    await fixture.stop();
});

/**
 * Dispatches one request over the real transport, and hands back what its first hop leaves with:
 * the request the transport was given, dialed by its own url as the transport dials it.
 */
async function wireOf(
    request: Parameters<typeof inputOf>[0],
    options: { network?: DialNetwork; maxResponseBytes?: number } = {},
): Promise<SyncRequest> {
    const seen: SyncRequest[] = [];
    const context = {
        ...contextOf(fixture),
        networkFor: () => Promise.resolve(options.network ?? { tls: {} }),
        transport: {
            ...TRANSPORT,
            sendRequest: async (wire: SyncRequest, signal: AbortSignal) => {
                seen.push({ ...wire, ...(await wire.dial?.(wire.url)) });

                return TRANSPORT.sendRequest(wire, signal);
            },
        },
    };
    const { maxResponseBytes } = options;

    await dispatchItem(
        context,
        inputOf({ url: '{{baseUrl}}/echo', ...request }),
        maxResponseBytes === undefined ? {} : { maxResponseBytes },
        SIGNAL,
    );

    const [wire] = seen;

    if (wire === undefined) {
        throw new Error('nothing reached the transport');
    }

    return wire;
}

describe('the trust a send is dialled with', () => {
    it('adds the authorities of the machine to whether the request verifies', async () => {
        const wire = await wireOf({}, { network: { tls: { ca: 'authorities-of-the-machine' } } });

        expect(wire.tls).toMatchObject({ verify: true, ca: 'authorities-of-the-machine' });
        expect(wire.tls).not.toHaveProperty('clientCert');
    });

    it('shows the host the client certificate of the machine, and no authority of its own', async () => {
        const wire = await wireOf({}, { network: { tls: { cert: 'chain', key: 'private' } } });

        expect(wire.tls).toMatchObject({
            verify: true,
            clientCert: { cert: 'chain', key: 'private' },
        });
        expect(wire.tls).not.toHaveProperty('ca');
    });
});

describe('a send on a network that dials insecure', () => {
    it('verifies no server, whatever the request says', async () => {
        const wire = await wireOf({}, { network: { tls: {}, insecure: true } });

        expect(wire.tls).toMatchObject({ verify: false });
    });
});

describe('the most an answer may bring', () => {
    it('sets no limit when neither the request nor the caller sets one', async () => {
        const wire = await wireOf({ settings: { maxResponseSizeMiB: 0 } });

        expect(wire.maxResponseBytes).toBeUndefined();
    });

    it('takes the limit of the request when the caller sets none', async () => {
        const wire = await wireOf({ settings: { maxResponseSizeMiB: 2 } });

        expect(wire.maxResponseBytes).toBe(2 * MIB);
    });

    it.each([
        ['a caller tighter than the request', 1000, 1000],
        ['a request tighter than the caller', 3 * MIB, 2 * MIB],
    ])('holds the answer to the tighter of the two: %s', async (_name, caller, expected) => {
        const wire = await wireOf(
            { settings: { maxResponseSizeMiB: 2 } },
            { maxResponseBytes: caller },
        );

        expect(wire.maxResponseBytes).toBe(expected);
    });
});

describe('what a send is told to have left with', () => {
    it('leaves out what only described the connection, and says the length of the body', async () => {
        const told: SentRequest[] = [];
        const context = contextOf(fixture, (sent) => told.push(sent));

        await dispatchItem(
            context,
            inputOf({
                method: 'POST',
                url: '{{baseUrl}}/echo',
                headers: [
                    { key: 'Expect', value: '100-continue', enabled: true },
                    { key: 'Content-Length', value: '9', enabled: true },
                    { key: 'X-Kept', value: '1', enabled: true },
                ],
                body: { type: 'text', content: 'hola' },
            }),
            {},
            SIGNAL,
        );

        const sent = told.at(-1)?.headers ?? [];

        expect(sent).toContainEqual(['X-Kept', '1']);
        expect(sent).toContainEqual(['Content-Length', '4']);
        expect(sent.map(([name]) => name)).not.toContain('Expect');
        expect(fixture.received[0]).toMatchObject({ body: 'hola' });
    });

    /** The protocol is known only with the answer, and HTTP/2 has no place for some lines. */
    it('tells again what left once HTTP/2 carried it, without the lines it cannot take', async () => {
        const told: SentRequest[] = [];
        const context = {
            ...contextOf(fixture, (sent) => told.push(sent)),
            networkFor: () => Promise.resolve({ tls: {}, insecure: true }),
        };
        const server = createSecureServer(PAIR, (_request, response) => response.end('ok'));

        await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

        const port = String((server.address() as AddressInfo).port);

        try {
            await dispatchItem(
                context,
                inputOf({
                    url: `https://127.0.0.1:${port}/`,
                    headers: [{ key: 'Proxy-Connection', value: 'keep-alive', enabled: true }],
                }),
                {},
                SIGNAL,
            );
        } finally {
            await new Promise((resolve) => server.close(resolve));
        }

        const names = told.map((sent) => sent.headers.map(([name]) => name));

        expect(names).toHaveLength(2);
        expect(names[0]).toContain('Proxy-Connection');
        expect(names[1]).not.toContain('Proxy-Connection');
    });
});

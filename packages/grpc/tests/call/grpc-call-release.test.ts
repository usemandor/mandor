import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { reflect } from '../../src/reflection/reflect.js';
import { ReflectionError } from '../../src/reflection/reflection-error.js';
import { type SilentServer, startSilentServer } from '../support/raw-server.js';
import { type Run, runCall } from '../support/run-call.js';
import { started } from '../support/started.js';

type Options = Parameters<typeof runCall>[1];

/** The library writes this when the way through a proxy is cut, which is what is done here. */
const CUT_ON_PURPOSE = /Failed to connect to proxy .* socket hang up/;

beforeEach(() => {
    const write = console.error.bind(console);

    vi.spyOn(console, 'error').mockImplementation((...line: unknown[]) => {
        if (!CUT_ON_PURPOSE.test(String(line[0]))) {
            write(...line);
        }
    });
});

afterEach(() => {
    vi.mocked(console.error).mockRestore();
});

const LETTING_GO: [string, (run: Run) => void][] = [
    [
        'disposed',
        (run) => {
            run.call.dispose();
        },
    ],
    [
        'cancelled',
        (run) => {
            run.call.cancel();
        },
    ],
    [
        'cancelled and disposed',
        (run) => {
            run.call.cancel();
            run.call.dispose();
        },
    ],
];

/** How each call reaches the port, which only accepts: none gets further than that. */
const ROUTES: [string, (server: SilentServer) => Options][] = [
    ['plain text', (server) => ({ url: server.url })],
    ['a name', (server) => ({ url: `grpc://localhost:${String(server.port)}` })],
    ['TLS', (server) => ({ url: `grpcs://127.0.0.1:${String(server.port)}` })],
    [
        'a proxy',
        (server) => ({
            url: 'grpc://10.1.2.3:1',
            proxy: { url: `http://127.0.0.1:${String(server.port)}` },
        }),
    ],
];

/**
 * A call that stays, made after the ones let go: once its connection is in, theirs would be too.
 * It is then dropped, and what the server accepted is all closed.
 */
async function onlyTheMarkerConnected(server: SilentServer, options: Options): Promise<void> {
    const marker = runCall('Unary', options);

    await expect.poll(() => server.closed().length).toBeGreaterThan(0);
    marker.call.dispose();
    await expect.poll(() => server.closed().every(Boolean)).toBe(true);
    expect(server.closed()).toHaveLength(1);
}

describe.each(ROUTES)('a call let go before it connects, over %s', (_route, optionsFor) => {
    it.each(LETTING_GO)('never reaches the server once %s', async (_how, letGo) => {
        const server = await started(startSilentServer());
        const options = optionsFor(server);

        for (let made = 0; made < 5; made += 1) {
            const run = runCall('Unary', options);

            run.call.send('{}');
            letGo(run);
        }

        await onlyTheMarkerConnected(server, options);
    });
});

describe.each(ROUTES)('a connection still on its way, over %s', (_route, optionsFor) => {
    it('is closed when the call is disposed', async () => {
        const server = await started(startSilentServer());
        const run = runCall('Unary', optionsFor(server));

        await expect.poll(() => server.closed().length).toBe(1);
        run.call.dispose();

        await expect.poll(() => server.closed()).toEqual([true]);
    });

    it('is closed when its time to connect runs out', async () => {
        const server = await started(startSilentServer());
        const run = runCall('Unary', { ...optionsFor(server), connectTimeoutMs: 100 });

        expect(await run.end).toMatchObject({ failure: 'connect-timeout' });
        await expect.poll(() => server.closed().every(Boolean)).toBe(true);
    });
});

describe('a reading of the contract given up at once', () => {
    it('never reaches the server', async () => {
        const server = await started(startSilentServer());
        const reading = new AbortController();
        const reflected = reflect({ url: server.url, signal: reading.signal });

        reading.abort();

        await expect(reflected).rejects.toThrow(ReflectionError);
        await onlyTheMarkerConnected(server, { url: server.url });
    });
});

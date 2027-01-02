import { subscribe, unsubscribe } from 'node:diagnostics_channel';

import type { handleServerStreamingCall } from '@grpc/grpc-js';
import { describe, expect, it, vi } from 'vitest';

import { startProxy } from '../support/connect-proxy.js';
import type { Msg } from '../support/echo-contract.js';
import { startEchoServer } from '../support/echo-server.js';
import { startRawServer, startSilentServer } from '../support/raw-server.js';
import { messagesOf, runCall } from '../support/run-call.js';
import { started } from '../support/started.js';

const TOTAL = 400;
const BLOB = Buffer.alloc(64 * 1024).toString('base64');

let written = 0;

/** Writes as fast as the connection takes it. */
const flood: handleServerStreamingCall<Msg, Msg> = (call) => {
    const pump = (): void => {
        while (written < TOTAL) {
            written += 1;

            if (!call.write({ text: '', times: written, blob: BLOB })) {
                call.once('drain', pump);

                return;
            }
        }

        call.end();
    };

    pump();
};

/** Resolves once the number stops growing. */
async function settled(read: () => number): Promise<number> {
    let last = -1;

    // timing-policy: that nothing more happens is what is asked, so quiet has to be waited for.
    await vi.waitFor(
        () => {
            const now = read();
            const same = now === last;

            last = now;
            expect(same).toBe(true);
        },
        { interval: 200, timeout: 5000 },
    );

    return last;
}

/** Timers and sockets that keep the process alive, counted without starting a timer. */
function held(kind: string): number {
    return process.getActiveResourcesInfo().filter((name) => name === kind).length;
}

async function turns(count: number): Promise<void> {
    for (let turn = 0; turn < count; turn += 1) {
        await new Promise((resolve) => {
            setImmediate(resolve);
        });
    }
}

describe('what a call holds', () => {
    it('holds the server back while the reader is busy, and then gets it all', async () => {
        const server = await started(startEchoServer({ Split: flood }));
        const gate = Promise.withResolvers<undefined>();
        const run = runCall('Split', {
            url: server.url,
            onReport: (report) => (report.kind === 'message' ? gate.promise : undefined),
        });

        written = 0;
        run.call.send('{}');
        await run.first('message');

        expect(await settled(() => written)).toBeLessThan(TOTAL / 2);
        expect(messagesOf(run.reports)).toHaveLength(1);

        gate.resolve(undefined);

        expect((await run.end).code).toBe(0);
        expect(messagesOf(run.reports)).toHaveLength(TOTAL);
    });

    it('leaves nothing behind when disposed while connecting', async () => {
        const server = await started(startSilentServer());
        const timers = held('Timeout');
        const run = runCall('Chat', { url: server.url, deadlineMs: 60_000, keepaliveMs: 30_000 });

        run.call.send('{}');
        await vi.waitFor(() => {
            expect(server.closed()).toEqual([false]);
        });
        run.call.dispose();
        run.call.dispose();

        await vi.waitFor(() => {
            expect(server.closed()).toEqual([true]);
        });
        await turns(20);

        expect(held('Timeout')).toBeLessThanOrEqual(timers);
        expect(run.reports).toEqual([]);
    });

    it('drops a connection still being made when the call is cancelled', async () => {
        const server = await started(startSilentServer());
        const run = runCall('Chat', { url: server.url });

        await vi.waitFor(() => {
            expect(server.closed()).toEqual([false]);
        });
        run.call.cancel();
        await run.end;

        await vi.waitFor(() => {
            expect(server.closed()).toEqual([true]);
        });
    });

    it.each([
        ['a refused port', () => Promise.resolve(undefined)],
        ['a proxy that refuses', () => started(startProxy(407))],
    ])('never connects again behind a call that failed on %s', async (_name, startedProxy) => {
        const proxy = await startedProxy();
        const written = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        let sockets = 0;
        const count = () => {
            sockets += 1;
        };

        subscribe('net.client.socket', count);
        // The library waits about a second before trying again; the clock is moved past it.
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

        try {
            const run = runCall('Unary', {
                url: 'grpc://127.0.0.1:1',
                ...(proxy === undefined ? {} : { proxy: { url: proxy.url } }),
            });

            await run.end;

            const said = sockets;

            await vi.advanceTimersByTimeAsync(600_000);
            await turns(5);

            expect(said).toBe(1);
            expect(sockets).toBe(1);
        } finally {
            vi.useRealTimers();
            unsubscribe('net.client.socket', count);
            written.mockRestore();
        }
    });

    it('says nothing more once disposed in the middle of a stream', async () => {
        const server = await started(startRawServer(() => undefined));
        const run = runCall('Chat', { url: server.url });

        run.call.send('{}');
        await run.first('sent');

        const said = run.reports.length;

        run.call.dispose();
        await turns(5);

        expect(run.reports).toHaveLength(said);
    });

    it('keeps reporting after a reader that threw once', async () => {
        const failed = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const server = await started(startRawServer(() => undefined));
        const run = runCall('Chat', {
            url: server.url,
            onReport: (report) => {
                if (report.kind === 'sent') {
                    throw new Error('reader');
                }
            },
        });

        run.call.send('{}');
        await run.first('sent');
        run.call.cancel();

        expect((await run.end).code).toBe(1);
        expect(failed).toHaveBeenCalledOnce();
        failed.mockRestore();
    });
});

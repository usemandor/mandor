import { describe, expect, it, vi } from 'vitest';

import { StreamSlots } from '../../src/channel/stream-slots.js';
import { ECHOING } from '../support/echo-handlers.js';
import { startEchoServer } from '../support/echo-server.js';
import { startRawServer } from '../support/raw-server.js';
import { startRelay } from '../support/relay.js';
import { messagesOf } from '../support/run-call.js';
import { openTestChannel } from '../support/run-channel.js';
import { started } from '../support/started.js';

/** A channel whose server lets one stream be open, with a chat already on it. */
async function full() {
    const server = await started(
        startEchoServer(ECHOING, { settings: { 'grpc.max_concurrent_streams': 1 } }),
    );
    const relay = await started(startRelay(server.port));
    const opened = await openTestChannel({ url: relay.url });
    const holder = opened.run('Chat');

    holder.call.send('{"text":"first"}');
    await holder.first('message');

    return { ...opened, relay, holder };
}

describe('a server with no stream free', () => {
    it('makes the next call say it waits, and send it once there is room', async () => {
        const { run, holder } = await full();
        const next = run('Chat');

        next.call.send('{"text":"later"}');
        next.call.end();
        // Said at once too: the report of it comes a turn later.
        expect([holder.call.waiting, next.call.waiting]).toEqual([false, true]);
        await vi.waitFor(() => {
            expect(next.waiting).toEqual([true]);
        });
        // The one on the wire still talks while the other waits.
        holder.call.send('{"text":"more"}');
        await vi.waitFor(() => {
            expect(messagesOf(holder.reports)).toHaveLength(2);
        });
        expect(next.reports).toEqual([]);
        holder.call.end();

        expect(await next.end).toMatchObject({ code: 0 });
        expect(next.call.waiting).toBe(false);
        expect(next.waiting).toEqual([true, false]);
        expect(messagesOf(next.reports)).toEqual([{ text: 'later' }]);
        expect(next.reports).toContainEqual({ kind: 'sent', index: 0 });
    });

    it('lets a waiting call be cancelled without losing the place', async () => {
        const { run, holder } = await full();
        const dropped = run('Chat');
        const next = run('Unary');

        dropped.call.send('{}');
        dropped.call.cancel();
        next.call.send('{}');

        expect(await dropped.end).toMatchObject({ code: 1, message: 'Cancelled on client' });
        expect(dropped.reports.map((report) => report.kind)).toEqual(['unsent', 'end']);
        holder.call.end();
        expect(await next.end).toMatchObject({ code: 0 });
    });

    it('ends a waiting call at its deadline', async () => {
        const { run } = await full();
        const hurried = run('Unary', { deadlineMs: 200 });

        hurried.call.send('{}');

        expect(await hurried.end).toMatchObject({
            code: 4,
            source: 'client',
            message: 'The deadline passed before the server had a free stream for the call',
        });
    });

    it('tells the waiting calls when the connection goes, and never sends them', async () => {
        const { run, relay, states } = await full();
        const next = run('Unary');

        next.call.send('{}');
        relay.cut();

        expect(await next.end).toMatchObject({ code: 14, failure: 'unreachable' });
        expect(next.reports.map((report) => report.kind)).toEqual(['unsent', 'end']);
        expect(states).toHaveLength(2);
    });

    it('cancels the waiting ones on close', async () => {
        const { channel, run } = await full();
        const next = run('Unary');

        await channel.close();

        expect(await next.end).toMatchObject({ code: 1 });
    });

    it('lets them out when the server raises the limit', async () => {
        const server = await started(startRawServer(() => undefined, { maxConcurrentStreams: 0 }));
        const { run } = await openTestChannel({ url: server.url });
        const waiting = run('Chat');

        await vi.waitFor(() => {
            expect(waiting.waiting).toEqual([true]);
        });
        server.sessions[0]?.settings({ maxConcurrentStreams: 1 });

        await vi.waitFor(() => {
            expect(waiting.waiting).toEqual([true, false]);
        });
    });
});

describe('StreamSlots', () => {
    it('lets out in the order they asked, forgetting who gave up and stopping for good', () => {
        const out: string[] = [];
        const slots = new StreamSlots(() => 1);

        function ask(name: string) {
            return () => {
                out.push(name);
            };
        }

        const gone = ask('b');

        expect(slots.take(ask('a'))).toBe(false);
        expect(slots.take(gone)).toBe(true);
        expect(slots.take(ask('c'))).toBe(true);
        expect(slots.take(ask('d'))).toBe(true);
        slots.forget(gone);
        slots.free();
        slots.stop();
        slots.free();

        expect(out).toEqual(['a', 'c']);
    });
});

describe('StreamSlots whose limit goes up', () => {
    it('lets out who waited before the newcomer, however often somebody else asks', () => {
        vi.useFakeTimers();

        const out: string[] = [];
        let limit = 0;
        const slots = new StreamSlots(() => limit);

        function ask(name: string) {
            return () => {
                out.push(name);
            };
        }

        slots.take(ask('a'));
        vi.advanceTimersByTime(200);
        slots.take(ask('b'));
        limit = 2;
        vi.advanceTimersByTime(50);

        expect(out).toEqual(['a', 'b']);
        limit = 3;
        slots.take(ask('c'));
        slots.take(ask('d'));
        limit = 5;

        expect(slots.take(ask('e'))).toBe(false);
        expect(out).toEqual(['a', 'b', 'c', 'd', 'e']);
        slots.stop();
        vi.useRealTimers();
    });
});

import type { handleUnaryCall } from '@grpc/grpc-js';
import { describe, expect, it, vi } from 'vitest';

import { CallClosedError } from '../../src/call/call-closed-error.js';
import { startProxy } from '../support/connect-proxy.js';
import type { Msg } from '../support/echo-contract.js';
import { ECHOING } from '../support/echo-handlers.js';
import { startEchoServer } from '../support/echo-server.js';
import { startRelay } from '../support/relay.js';
import { messagesOf } from '../support/run-call.js';
import { openTestChannel, type ChannelRun } from '../support/run-channel.js';
import { started } from '../support/started.js';

const seen: { host: string; who: unknown }[] = [];

const noting: handleUnaryCall<Msg, Msg> = (call, done) => {
    seen.push({ host: call.getHost(), who: call.metadata.get('who')[0] });
    done(null, call.request);
};

async function relayed(handlers = ECHOING) {
    const server = await started(startEchoServer(handlers));
    const relay = await started(startRelay(server.port));

    return { server, relay };
}

async function answer(run: ChannelRun, text: string) {
    run.call.send(JSON.stringify({ text }));

    return run.end;
}

/** Each takes its place by `channel-route.ts` and sends by `sending-side.ts`. */
describe('calls on an open channel', () => {
    it('share one connection, each with its own reports, and one cancelled spares the rest', async () => {
        const { relay } = await relayed();
        const { run } = await openTestChannel({ url: relay.url });
        const first = run('Chat');
        const second = run('Chat');
        const third = run('Chat');

        first.call.send('{"text":"one"}');
        second.call.send('{"text":"two"}');
        third.call.send('{"text":"three"}');
        await Promise.all([first.first('message'), third.first('message')]);
        second.call.cancel();
        first.call.send('{"text":"again"}');
        first.call.end();
        third.call.end();

        expect(await second.end).toMatchObject({ code: 1, source: 'client' });
        expect(await first.end).toMatchObject({ code: 0 });
        expect(await third.end).toMatchObject({ code: 0 });
        expect(messagesOf(first.reports)).toEqual([{ text: 'one' }, { text: 'again' }]);
        expect(messagesOf(third.reports)).toEqual([{ text: 'three' }]);
        expect(relay.closed()).toHaveLength(1);
        expect(first.waiting).toEqual([]);
    });

    it('are disposed of one by one, without a word and without the connection', async () => {
        const { relay } = await relayed();
        const { run, states } = await openTestChannel({ url: relay.url });
        const dropped = run('Chat');
        const kept = run('Chat');

        dropped.call.send('{"text":"one"}');
        await dropped.first('message');
        dropped.call.dispose();
        kept.call.send('{"text":"two"}');
        kept.call.end();

        expect(await kept.end).toMatchObject({ code: 0 });
        expect(dropped.reports.map((report) => report.kind)).not.toContain('end');
        expect(states).toEqual([{ kind: 'open' }]);
        expect(relay.closed()).toEqual([false]);
    });

    it('carry the metadata of the channel unless they bring their own, and its authority', async () => {
        const server = await started(startEchoServer({ Unary: noting }));
        const { run } = await openTestChannel({
            url: server.url,
            authority: 'shop.example',
            metadata: [{ key: 'who', value: 'channel' }],
        });

        await answer(run('Unary'), 'a');
        await answer(run('Unary', { metadata: [{ key: 'who', value: 'call' }] }), 'b');

        expect(seen).toEqual([
            { host: 'shop.example', who: 'channel' },
            { host: 'shop.example', who: 'call' },
        ]);
    });

    it('hold to the largest message of the channel', async () => {
        const server = await started(startEchoServer(ECHOING));
        const { run } = await openTestChannel({ url: server.url, maxReceiveBytes: 16 });

        expect(await answer(run('Unary'), 'x'.repeat(64))).toMatchObject({ code: 8 });
        expect(await answer(run('Unary'), 'x')).toMatchObject({ code: 0 });
    });

    it('go through the proxy of the channel, which is asked once', async () => {
        const server = await started(startEchoServer(ECHOING));
        const proxy = await started(startProxy());
        const { run } = await openTestChannel({ url: server.url, proxy: { url: proxy.url } });

        expect(await answer(run('Unary'), 'a')).toMatchObject({ code: 0 });
        expect(await answer(run('Unary'), 'b')).toMatchObject({ code: 0 });
        expect(proxy.asked).toHaveLength(1);
    });

    it('end at once on a channel already closed, what was written as unsent', async () => {
        const { relay } = await relayed();
        const { channel, run } = await openTestChannel({ url: relay.url });

        await channel.close();

        const late = run('Chat');

        late.call.send('{}');

        expect(await late.end).toMatchObject({
            code: 14,
            message: 'The connection is closed',
            source: 'client',
        });
        expect(late.reports.map((report) => report.kind)).toEqual(['unsent', 'end']);
        expect(() => late.call.send('{}')).toThrow(CallClosedError);
        await vi.waitFor(() => {
            expect(relay.closed()).toEqual([true]);
        });
    });
});

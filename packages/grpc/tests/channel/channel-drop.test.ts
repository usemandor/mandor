import { constants } from 'node:http2';

import { describe, expect, it, vi } from 'vitest';

import { ECHO } from '../support/echo-contract.js';
import { ECHOING } from '../support/echo-handlers.js';
import { startEchoServer } from '../support/echo-server.js';
import { frameOf, reply, startRawServer } from '../support/raw-server.js';
import { startRelay } from '../support/relay.js';
import { messagesOf } from '../support/run-call.js';
import { openTestChannel, type Opened } from '../support/run-channel.js';
import { started } from '../support/started.js';

async function relayed() {
    const server = await started(startEchoServer(ECHOING));
    const relay = await started(startRelay(server.port));

    return { relay, ...(await openTestChannel({ url: relay.url })) };
}

/** Resolves with the state that follows `open`. */
async function fallOf({ states }: Opened) {
    await vi.waitFor(() => {
        expect(states.length).toBeGreaterThan(1);
    });

    return states[1];
}

const HI = frameOf(ECHO.encode('t.Msg', '{"text":"hi"}'));

/** What `listen-stream.ts` hears of a call goes on after its channel fell. */
describe('a channel that loses its connection', () => {
    it('says so with no call in flight, and never dials again', async () => {
        const opened = await relayed();

        opened.relay.cut();

        expect(await fallOf(opened)).toMatchObject({ kind: 'down', reason: 'lost' });

        const late = opened.run('Unary');

        const ended = await late.end;

        expect(ended).toMatchObject({ code: 14, failure: 'unreachable' });
        expect(ended.message).toMatch(/^The connection is down: /);
        expect(opened.relay.closed()).toHaveLength(1);
        expect(await opened.channel.check()).toBe(false);
    });

    it('ends the calls in flight as a lost connection does', async () => {
        const opened = await relayed();
        const chat = opened.run('Chat');

        chat.call.send('{}');
        await chat.first('message');
        opened.relay.cut();

        expect(await chat.end).toMatchObject({ code: 14, source: 'client' });
        expect(opened.states).toHaveLength(2);
    });

    it('falls on a GOAWAY with its reason, and lets the call in flight finish', async () => {
        let answer: () => void = () => undefined;
        const server = await started(
            startRawServer((stream) => {
                answer = () => {
                    reply(stream, { body: HI });
                };
            }),
        );
        const opened = await openTestChannel({ url: server.url });
        const unary = opened.run('Unary');

        unary.call.send('{}');
        await unary.first('sent');
        server.sessions[0]?.goaway(constants.NGHTTP2_NO_ERROR, 1);

        expect(await fallOf(opened)).toEqual({
            kind: 'down',
            reason: 'goaway',
            message: 'The server closed the connection: GOAWAY NO_ERROR',
        });
        answer();
        expect(await unary.end).toMatchObject({ code: 0 });
        expect(messagesOf(unary.reports)).toEqual([{ text: 'hi' }]);
        expect(server.sessions).toHaveLength(1);
    });

    it('tells what the server said with its GOAWAY', async () => {
        const server = await started(startRawServer(() => undefined));
        const opened = await openTestChannel({ url: server.url });

        server.sessions[0]?.goaway(
            constants.NGHTTP2_ENHANCE_YOUR_CALM,
            0,
            Buffer.from('too_many_pings'),
        );

        expect(await fallOf(opened)).toEqual({
            kind: 'down',
            reason: 'goaway',
            message: 'The server closed the connection: GOAWAY ENHANCE_YOUR_CALM "too_many_pings"',
        });
    });
});

describe('asking whether a channel is alive', () => {
    it('answers true while the server does, one ping for all who ask at once', async () => {
        const { channel, states } = await relayed();
        const first = channel.check();

        expect(channel.check()).toBe(first);
        expect(await first).toBe(true);
        expect(await channel.check()).toBe(true);
        expect(states).toEqual([{ kind: 'open' }]);
    });

    it('pings by itself when asked to, with no call in flight', async () => {
        const server = await started(startRawServer(() => undefined));

        await openTestChannel({ url: server.url, keepaliveMs: 20 });

        const pings = vi.fn();

        server.sessions[0]?.on('ping', pings);
        await vi.waitFor(() => {
            expect(pings.mock.calls.length).toBeGreaterThan(1);
        });
    });

    it('falls with keepalive when no answer comes in time, and leaves no socket', async () => {
        const opened = await relayed();
        const chat = opened.run('Chat');

        chat.call.send('{}');
        await chat.first('message');
        opened.relay.hush();

        expect(await opened.channel.check(200)).toBe(false);
        expect(await fallOf(opened)).toEqual({
            kind: 'down',
            reason: 'keepalive',
            message: 'No answer to a ping within 200 ms',
        });
        expect(await chat.end).toMatchObject({ code: 14, source: 'client' });
        await vi.waitFor(() => {
            expect(opened.relay.closed()).toEqual([true]);
        });
    });
});

import { describe, expect, it, vi } from 'vitest';

import { openGrpcChannel } from '../../src/channel/open-grpc-channel.js';
import { ECHOING } from '../support/echo-handlers.js';
import { startEchoServer } from '../support/echo-server.js';
import { startRawServer } from '../support/raw-server.js';
import { startRelay } from '../support/relay.js';
import { openTestChannel } from '../support/run-channel.js';
import { started } from '../support/started.js';

const HALF_AN_HOUR = 30 * 60_000;

/** The sockets and timers alive in this process. */
function alive(): number {
    const held = ['TCPSocketWrap', 'Timeout'];

    return process.getActiveResourcesInfo().filter((kind) => held.includes(kind)).length;
}

describe('closing a channel', () => {
    it('cancels the calls, says goodbye and leaves no socket', async () => {
        const server = await started(startRawServer(() => undefined));
        const { channel, states, run } = await openTestChannel({ url: server.url });
        const goodbyes: number[] = [];
        const chat = run('Chat');

        server.sessions[0]?.on('goaway', (code: number) => goodbyes.push(code));
        chat.call.send('{}');
        await chat.first('sent');

        const closing = channel.close();

        expect(channel.close()).toBe(closing);
        await closing;

        expect(await chat.end).toMatchObject({ code: 1, source: 'client' });
        expect(states).toEqual([{ kind: 'open' }, { kind: 'closed' }]);
        await vi.waitFor(() => {
            expect(goodbyes).toContain(0);
            expect(server.sessions[0]?.destroyed).toBe(true);
        });
    });

    it('goes through with a handler of states that throws', async () => {
        const server = await started(startEchoServer(ECHOING));
        const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const channel = await openGrpcChannel({ url: server.url }, () => {
            throw new Error('handler');
        });

        await channel.close();

        expect(errors).toHaveBeenCalledTimes(2);
        errors.mockRestore();
    });

    it('leaves no socket nor timer after 200 openings', async () => {
        const server = await started(startEchoServer(ECHOING));
        const before = alive();

        for (let cycle = 0; cycle < 200; cycle += 1) {
            const channel = await openGrpcChannel({ url: server.url }, () => undefined);

            await channel.close();
        }

        await vi.waitFor(() => {
            expect(alive()).toBeLessThanOrEqual(before);
        });
    }, 60_000);

    it('stays open past the half hour at which the library hangs up on its own', async () => {
        const server = await started(startEchoServer(ECHOING));
        const relay = await started(startRelay(server.port));

        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });

        try {
            const { states, run } = await openTestChannel({ url: relay.url });
            const before = run('Unary');

            before.call.send('{}');
            await before.end;
            await vi.advanceTimersByTimeAsync(HALF_AN_HOUR + 60_000);

            const after = run('Unary');

            after.call.send('{}');

            expect(await after.end).toMatchObject({ code: 0 });
            expect(states).toEqual([{ kind: 'open' }]);
            expect(relay.closed()).toHaveLength(1);
        } finally {
            vi.useRealTimers();
        }
    });
});

import { EventEmitter } from 'node:events';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LineWatch } from '../../src/client/line-watch.js';

/** A socket that counts its pings and answers when the test says so. */
function fakeSocket() {
    return Object.assign(new EventEmitter(), { ping: vi.fn() });
}

describe('LineWatch', () => {
    const onDead = vi.fn();

    beforeEach(() => {
        vi.useFakeTimers();
        onDead.mockClear();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('takes a socket that answers neither its heartbeat nor a check for dead', async () => {
        const beaten = new LineWatch(onDead);
        const asked = new LineWatch(onDead);

        beaten.beat(fakeSocket(), () => 0, { intervalMs: 1_000, pongTimeoutMs: 500 });
        asked.ask(fakeSocket(), () => 0, 2_000);
        await vi.advanceTimersByTimeAsync(2_000);

        expect(onDead).toHaveBeenCalledTimes(2);
    });

    it('says nothing once stopped, heartbeat and check alike', async () => {
        const socket = fakeSocket();
        const watch = new LineWatch(onDead);

        watch.beat(socket, () => 0, { intervalMs: 1_000, pongTimeoutMs: 500 });
        watch.ask(socket, () => 0, 500);
        watch.stop();
        await vi.advanceTimersByTimeAsync(10_000);

        expect(onDead).not.toHaveBeenCalled();
        expect(socket.ping).toHaveBeenCalledOnce();
    });
});

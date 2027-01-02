import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GraphqlWatch } from '../../src/graphql/graphql-watch.js';

const ANSWER_MS = 10_000;

function watched() {
    const ws = { beat: vi.fn(), check: vi.fn(), received: () => 0, writable: true };
    const ports = { ws, say: vi.fn(), write: vi.fn(), onDead: vi.fn() };

    return { ...ports, watch: new GraphqlWatch(ports) };
}

describe('GraphqlWatch', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('takes the one pong that answers its check, and no other', async () => {
        const { watch, write, onDead } = watched();

        watch.ask('ping', ANSWER_MS);

        expect(watch.takes({ kind: 'next' })).toBe(false);
        expect(watch.takes({ kind: 'pong' })).toBe(true);
        expect(watch.takes({ kind: 'pong' })).toBe(false);
        await vi.advanceTimersByTimeAsync(ANSWER_MS);

        expect(write).toHaveBeenCalledExactlyOnceWith('ping');
        expect(onDead).not.toHaveBeenCalled();
    });

    it('asks and beats with the websocket where the protocol has no ping', () => {
        const { watch, ws, write } = watched();
        const settings = { intervalMs: 1_000, pongTimeoutMs: 500 };

        watch.beat(undefined, settings);
        watch.ask(undefined, ANSWER_MS);

        expect(ws.beat).toHaveBeenCalledWith(settings);
        expect(ws.check).toHaveBeenCalledOnce();
        expect(write).not.toHaveBeenCalled();
    });

    it('says nothing once stopped', async () => {
        const { watch, onDead } = watched();

        watch.beat('ping', { intervalMs: 1_000, pongTimeoutMs: 500 });
        watch.ask('ping', ANSWER_MS);
        watch.stop();
        await vi.advanceTimersByTimeAsync(60_000);

        expect(onDead).not.toHaveBeenCalled();
    });

    /** A socket on its way out takes no frame, and the silence still counts. */
    it('writes no ping on a socket that takes none, and still waits for an answer', async () => {
        const { watch, ws, write, onDead } = watched();

        ws.writable = false;
        watch.ask('ping', ANSWER_MS);
        await vi.advanceTimersByTimeAsync(ANSWER_MS);

        expect(write).not.toHaveBeenCalled();
        expect(onDead).toHaveBeenCalledOnce();
    });
});

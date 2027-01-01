import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { keepPinging } from '../../src/channel/keep-pinging.js';
import { LONGEST_TIMER_MS } from '../../src/network/longest-timer.js';

describe('keeping a connection pinged', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('waits for an answer before it counts towards the next ping', async () => {
        const answers: PromiseWithResolvers<unknown>[] = [];
        const stop = keepPinging(1000, () => {
            const answer = Promise.withResolvers<unknown>();

            answers.push(answer);

            return answer.promise;
        });

        await vi.advanceTimersByTimeAsync(5000);
        expect(answers).toHaveLength(1);

        answers[0]?.resolve(true);
        await vi.advanceTimersByTimeAsync(999);
        expect(answers).toHaveLength(1);

        await vi.advanceTimersByTimeAsync(1);
        expect(answers).toHaveLength(2);

        stop();
        answers[1]?.resolve(true);
        await vi.advanceTimersByTimeAsync(5000);
        expect(answers).toHaveLength(2);
        expect(vi.getTimerCount()).toBe(0);
    });

    it.each([undefined, 0])('pings nothing when asked every %s', (everyMs) => {
        const ping = vi.fn(() => Promise.resolve());

        keepPinging(everyMs, ping)();

        expect(vi.getTimerCount()).toBe(0);
    });

    it('does not fire at once for a wait longer than a timer can hold', async () => {
        const ping = vi.fn(() => Promise.resolve());
        const stop = keepPinging(LONGEST_TIMER_MS * 2, ping);

        await vi.advanceTimersByTimeAsync(60_000);
        expect(ping).not.toHaveBeenCalled();
        stop();
        expect(vi.getTimerCount()).toBe(0);
    });
});

import { afterEach, describe, expect, it, vi } from 'vitest';

import { newSendRate } from '../../src/socket/connection-scripts.js';

describe('the rate of the sends of a connection', () => {
    it('lets the limit through each second, and opens again the next one', () => {
        let now = 0;
        const rate = newSendRate(2, () => now);

        expect([rate.take(), rate.take(), rate.take()]).toEqual([true, true, false]);

        now = 999;

        expect(rate.take()).toBe(false);

        now = 1_000;

        expect([rate.take(), rate.take(), rate.take()]).toEqual([true, true, false]);
    });
});

describe('the second of the rate', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    /** The clock of the machine can be set back; the window must not wait for it to catch up. */
    it('passes on even when the clock of the machine goes back', () => {
        const wall = vi.spyOn(Date, 'now').mockReturnValue(10_000_000);
        const monotonic = vi.spyOn(performance, 'now').mockReturnValue(5_000);
        const rate = newSendRate(1);

        expect([rate.take(), rate.take()]).toEqual([true, false]);

        wall.mockReturnValue(1_000);
        monotonic.mockReturnValue(6_000);

        expect(rate.take()).toBe(true);
    });
});

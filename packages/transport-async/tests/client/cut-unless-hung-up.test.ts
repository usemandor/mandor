import { EventEmitter } from 'node:events';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { cutUnlessHungUp, HEARD_MS } from '../../src/client/cut-unless-hung-up.js';

describe('cutUnlessHungUp', () => {
    const cut = vi.fn();

    beforeEach(() => {
        vi.useFakeTimers();
        cut.mockClear();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('cuts a line whose other end never hangs up', async () => {
        cutUnlessHungUp(new EventEmitter(), cut);
        await vi.advanceTimersByTimeAsync(HEARD_MS);

        expect(cut).toHaveBeenCalledOnce();
    });

    it('leaves no timer behind a line that hung up by itself', () => {
        const line = new EventEmitter();

        cutUnlessHungUp(line, cut);
        line.emit('close');

        expect(vi.getTimerCount()).toBe(0);
        expect(cut).not.toHaveBeenCalled();
    });
});

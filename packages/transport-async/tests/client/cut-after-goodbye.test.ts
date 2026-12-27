import { afterEach, describe, expect, it, vi } from 'vitest';

import { cutAfterGoodbye, GOODBYE_MS } from '../../src/client/cut-after-goodbye.js';

afterEach(() => {
    vi.useRealTimers();
});

/** What holds the engine of a socket, opened when the test says so. */
function holder(): { on: (event: string, listener: () => void) => void; opens: () => void } {
    let listener: (() => void) | undefined;

    return {
        on: (_event, added) => {
            listener = added;
        },
        opens: () => {
            listener?.();
        },
    };
}

describe('cutting the lines of an attempt that is left', () => {
    it('cuts at once those of an engine that never opened', () => {
        const cut = vi.fn();

        cutAfterGoodbye(holder(), cut)();

        expect(cut).toHaveBeenCalledTimes(1);
    });

    it('leaves those of an open engine for as long as its goodbye may take', () => {
        vi.useFakeTimers();

        const cut = vi.fn();
        const engine = holder();
        const leave = cutAfterGoodbye(engine, cut);

        engine.opens();
        leave();
        vi.advanceTimersByTime(GOODBYE_MS - 1);

        expect(cut).not.toHaveBeenCalled();

        vi.advanceTimersByTime(1);

        expect(cut).toHaveBeenCalledTimes(1);
    });
});

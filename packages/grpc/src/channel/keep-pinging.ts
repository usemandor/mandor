import { LONGEST_TIMER_MS } from '../network/longest-timer.js';

/**
 * Runs `ping` every so often, counted from the last answer so that two never overlap, until the
 * function it returns is called. Unset or zero pings nothing.
 */
export function keepPinging(everyMs: number | undefined, ping: () => Promise<unknown>): () => void {
    if (everyMs === undefined || everyMs <= 0) {
        return () => undefined;
    }

    const delayMs = Math.min(everyMs, LONGEST_TIMER_MS);
    let stopped = false;
    let timer = setTimeout(again, delayMs);

    function again(): void {
        void ping().then(() => {
            if (!stopped) {
                timer = setTimeout(again, delayMs);
            }
        });
    }

    return () => {
        stopped = true;
        clearTimeout(timer);
    };
}

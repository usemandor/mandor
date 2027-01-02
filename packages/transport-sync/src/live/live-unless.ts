import type { LiveHead, LivePort } from './live-port.js';

/**
 * The port as a send that may not be the last one takes it: a head `isPassing` says another
 * request follows is not told, nor is anything of its body.
 */
export function liveUnless(
    live: LivePort | undefined,
    isPassing: (head: LiveHead) => boolean,
): LivePort | undefined {
    if (live === undefined) {
        return undefined;
    }

    return { ...live, open: (head) => (isPassing(head) ? undefined : live.open(head)) };
}

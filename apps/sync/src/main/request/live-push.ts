import { LatestEvents } from '@mandor/event-stream';
import { LIVE_BYTES_KEPT, LIVE_EVENTS_KEPT, type LiveEvent, type RequestLive } from '@mandor/ipc';
import type { LiveAnswer } from '@mandor/runner';

/** The events go in batches: at most twenty a second, however fast the server writes. */
export const LIVE_BATCH_MS = 50;

export type LivePush = LiveAnswer & {
    /** The send ended: what is still waiting goes now, before its answer. */
    close: () => void;
};

type Pushing = {
    sendId: string;
    tell: (push: RequestLive) => void;
    /** Called once an answer starts to arrive live; gives back how to let go. */
    hold: () => () => void;
};

/** What one send of the window pushes while its answer of events arrives. */
export function livePushOf({ sendId, tell, hold }: Pushing): LivePush {
    const bounds = { events: LIVE_EVENTS_KEPT, bytes: LIVE_BYTES_KEPT };
    const waiting = new LatestEvents<LiveEvent>(bounds);
    let transferredBytes = 0;
    let oversized = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let release: (() => void) | undefined;

    function flush(): void {
        clearTimeout(timer);
        timer = undefined;
        tell({ kind: 'events', sendId, ...waiting.drain(), oversized, transferredBytes });
        oversized = 0;
    }

    function later(): void {
        // timing-policy: a batch of what arrived, so a fast server cannot flood the window
        timer ??= setTimeout(flush, LIVE_BATCH_MS);
    }

    return {
        head: (response) => {
            release = hold();
            tell({ kind: 'head', sendId, response });
        },
        events: (piece) => {
            const at = Date.now();

            waiting.add(piece.events.map((event) => ({ ...event, at })));
            transferredBytes = piece.transferredBytes;
            later();
        },
        oversized: () => {
            oversized += 1;
            later();
        },
        close: () => {
            if (timer !== undefined) {
                flush();
            }

            release?.();
        },
    };
}

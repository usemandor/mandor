import type { HttpResponse } from '@mandor/schema';
import type { LiveHead, LivePiece, LivePort } from '@mandor/transport-sync';

import { httpResponseOf } from './response-of.js';

/** The most one event may weigh to be listed as it arrives; past it, it is only in the body. */
export const LIVE_EVENT_BYTES = 1024 * 1024;

/** What whoever sends hears of an answer of events while it arrives. */
export type LiveAnswer = {
    /** The answer with nothing of its body yet: it is drawn as any other is. */
    head: (response: HttpResponse) => void;
    events: (piece: LivePiece) => void;
    /** An event too big to be listed went by. */
    oversized: () => void;
};

function unarrived(head: LiveHead, url: string): HttpResponse {
    const nothing = { kind: 'inline' as const, bytes: new Uint8Array() };
    const sizes = { ...head.sizes, transferredBytes: 0, bodyBytes: 0, decoded: true };

    return httpResponseOf({ ...head, body: nothing, redirects: [], sizes }, new Date(), url);
}

/** The port the transport tells an answer of events through; none when nobody listens. */
export function livePortOf(live: LiveAnswer | undefined, url: string): LivePort | undefined {
    if (live === undefined) {
        return undefined;
    }

    return {
        maxEventBytes: LIVE_EVENT_BYTES,
        open: (head) => {
            live.head(unarrived(head, url));

            return { arrived: live.events, oversize: live.oversized };
        },
    };
}

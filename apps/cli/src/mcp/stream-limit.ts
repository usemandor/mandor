import type { LiveAnswer } from '@mandor/runner';
import type { HttpResponse } from '@mandor/schema';

/** How much of an answer of events a send hears when the agent says nothing. */
export const STREAM_LIMITS = { events: 100, seconds: 10 };

/** Why a send stopped hearing an answer of events. */
type StreamStop = 'closed' | 'cut' | 'maxEvents' | 'maxSeconds';

export type StreamTold = { events: number; stopped: StreamStop };

export type StreamAsk = { maxEvents?: number | undefined; maxSeconds?: number | undefined };

/** One send as it is limited: what hears it, the signal that ends it and what it came to. */
export type StreamLimit = {
    live: LiveAnswer;
    /** The signal of the send, cut also when a limit is reached. */
    signal: AbortSignal;
    /** Nothing when the answer was not one of events. */
    told: (response: HttpResponse | null | undefined) => StreamTold | undefined;
    end: () => void;
};

/** An agent cannot wait for ever: an answer of events is heard up to a count and a time. */
export function streamLimit(
    { maxEvents = STREAM_LIMITS.events, maxSeconds = STREAM_LIMITS.seconds }: StreamAsk,
    signal: AbortSignal,
): StreamLimit {
    const stop = new AbortController();
    let events = 0;
    let heard = false;
    let reached: StreamStop | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;

    function halt(why: StreamStop): void {
        reached ??= why;
        stop.abort();
    }

    function count(arrived: number): void {
        events += arrived;

        if (events >= maxEvents) {
            halt('maxEvents');
        }
    }

    return {
        live: {
            head: () => {
                heard = true;
                timer = setTimeout(() => {
                    halt('maxSeconds');
                }, maxSeconds * 1000);
            },
            events: (piece) => {
                count(piece.events.length);
            },
            oversized: () => {
                count(1);
            },
        },
        signal: AbortSignal.any([signal, stop.signal]),
        told: (response) => {
            // A stream that ended as the limit was reached ended by itself.
            const stopped = response?.incomplete === true ? (reached ?? 'cut') : 'closed';

            return heard ? { events, stopped } : undefined;
        },
        end: () => {
            clearTimeout(timer);
        },
    };
}

/** Whether the send was ended by the limit, which is no failure of the request. */
const BY_LIMIT: Record<StreamStop, boolean> = {
    closed: false,
    cut: false,
    maxEvents: true,
    maxSeconds: true,
};

/** A step as it is answered, with what its stream came to; the answer came, no test judged it. */
export function streamed<View extends object>(view: View, stream: StreamTold | undefined) {
    if (stream === undefined) {
        return view;
    }

    const judged = BY_LIMIT[stream.stopped] ? { error: null, failure: null, passed: true } : {};

    return { ...view, ...judged, stream };
}

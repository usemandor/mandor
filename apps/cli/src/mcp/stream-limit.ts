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

/** What of a step the stop of a limit has a say on. */
type Judged = { error: { code: string } | null; tests: readonly { passed: boolean }[] };

/**
 * The limit ends the send in an abort, which is no error of the request: that one alone is taken
 * out, and the tests that ran judge what is left, as they do of any send that is not strict.
 */
function withoutAbort({ error, tests }: Judged, stopped: StreamStop) {
    const cutByLimit = BY_LIMIT[stopped] && error?.code === 'request-aborted';

    if (!cutByLimit) {
        return {};
    }

    const passed = tests.every((test) => test.passed);

    return { error: null, failure: passed ? null : 'tests', passed };
}

/** A step as it is answered, with what its stream came to. */
export function streamed<View extends Judged>(view: View, stream: StreamTold | undefined) {
    if (stream === undefined) {
        return view;
    }

    return { ...view, ...withoutAbort(view, stream.stopped), stream };
}

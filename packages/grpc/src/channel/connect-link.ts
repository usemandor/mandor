import { type Client, connectivityState, Metadata, status as Status } from '@grpc/grpc-js';

import { callEndOf, clientEndOf } from '../call/call-end-of.js';
import type { CallEnd } from '../call/call-report.js';
import type { GrpcLink } from '../network/grpc-link.js';
import { LONGEST_TIMER_MS } from '../network/longest-timer.js';
import {
    failureWordsOf,
    type LibraryTransport,
    transportOf,
} from '../network/library-internals.js';
import { stopWatching, watchWire } from '../wire/watch-wire.js';
import { WireRecord } from '../wire/wire-record.js';

const ON_ITS_WAY: ReadonlySet<connectivityState> = new Set([
    connectivityState.IDLE,
    connectivityState.CONNECTING,
]);

type Channel = ReturnType<Client['getChannel']>;

export type Attempt = {
    /** Zero for no limit. */
    timeoutMs: number;
    /** Gives up on the way, leaving nothing behind. */
    signal: AbortSignal | undefined;
};

/** How an attempt came out: with the connection it made, or with why there is none. */
export type Reached = { ok: true; transport: LibraryTransport } | { ok: false; end: CallEnd };

/** False when the deadline comes first. */
function changeFrom(channel: Channel, from: connectivityState, deadline: number): Promise<boolean> {
    return new Promise((resolve) => {
        channel.watchConnectivityState(from, deadline, (error) => {
            resolve(error === undefined);
        });
    });
}

/** Where the channel settles, or nothing when its time runs out first. */
async function settledState(
    channel: Channel,
    timeoutMs: number,
): Promise<connectivityState | undefined> {
    const limit = Math.min(timeoutMs, LONGEST_TIMER_MS);
    const deadline = timeoutMs > 0 ? Date.now() + limit : Number.POSITIVE_INFINITY;
    let state = channel.getConnectivityState(true);

    while (ON_ITS_WAY.has(state)) {
        if (!(await changeFrom(channel, state, deadline))) {
            return undefined;
        }

        state = channel.getConnectivityState(false);
    }

    return state;
}

/** Asked again after each wait: it changes under our feet. */
function gaveUp(signal: AbortSignal | undefined): boolean {
    return signal?.aborted === true;
}

/** The end a call would have had, made of what was seen of the attempt. */
function endOf(link: GrpcLink, attempt: Attempt, timedOut: boolean): CallEnd {
    if (gaveUp(attempt.signal)) {
        return clientEndOf(Status.CANCELLED, 'Cancelled on client');
    }

    const details = timedOut ? '' : failureWordsOf(link.client);

    return callEndOf({
        status: { code: Status.UNAVAILABLE, details, metadata: new Metadata() },
        record: new WireRecord(link.maxReceiveBytes, link.dial),
        contract: undefined,
        answersOnce: false,
        proxy: link.proxy,
        cancelled: false,
        timedOutAfter: timedOut ? attempt.timeoutMs : undefined,
        deadline: undefined,
        endedAt: Date.now(),
    });
}

/**
 * Connects, once. It is reached when HTTP/2 and TLS are agreed with the server, its settings
 * received; otherwise the link is left closed.
 */
export async function connectLink(link: GrpcLink, attempt: Attempt): Promise<Reached> {
    const { timeoutMs, signal } = attempt;
    const channel = link.client.getChannel();
    const record = new WireRecord(link.maxReceiveBytes, link.dial);
    const giveUp = (): void => {
        link.close();
    };

    if (gaveUp(signal)) {
        giveUp();

        return { ok: false, end: endOf(link, attempt, false) };
    }

    signal?.addEventListener('abort', giveUp, { once: true });

    const state = await watchWire(record, () => settledState(channel, timeoutMs));
    const ready = state === connectivityState.READY && !gaveUp(signal);
    const transport = ready ? transportOf(link.client) : undefined;

    stopWatching();
    signal?.removeEventListener('abort', giveUp);

    if (transport === undefined) {
        const end = endOf(link, attempt, state === undefined);

        link.close();
        link.dial.destroy();

        return { ok: false, end };
    }

    link.seal();

    return { ok: true, transport };
}

import { type ConnectionTransport, topicMatches } from '@mandor/schema';

import { unconfirmed } from './broker-frames.js';
import { answered, callsEnded, conditionMet, type NameMatch } from './stop-rule.js';
import { scriptsOn, type Session } from './test-session.js';
import type { WatchedSocket } from './watched-socket.js';

/** How long a server is quiet before a test with nothing to send takes it has had its say. */
const QUIET_MS = 2_000;

/**
 * How long a connection is held when no answer is due: a server that lets anybody in and then turns
 * them away, as many do with bad credentials, closes right behind the opening, and a broker closes
 * behind a publish it does not allow.
 */
const HELD_MS = 500;

/** The transports answered call by call: each call says its own end, and a stream may not. */
const BY_CALLS: ReadonlySet<ConnectionTransport> = new Set(['grpc']);

function sameName(wanted: string, named: string): boolean {
    return wanted === named;
}

/**
 * How the transports whose server says what each message is by a name of its own read the one a
 * test waits for: a broker takes a filter, which may name many topics.
 */
export const NAME_MATCH: Record<ConnectionTransport, NameMatch | undefined> = {
    websocket: undefined,
    socketio: sameName,
    graphql: undefined,
    mqtt: topicMatches,
    sse: sameName,
    stomp: sameName,
    grpc: undefined,
};

/** What ends the listening of a test: what its `waitFor` asks, or else what was sent asks. */
export function goalOf({ socket, input, target }: Session) {
    const { waitFor } = input;
    const { transport } = target.open;
    const matches = NAME_MATCH[transport] ?? sameName;

    if (waitFor === undefined) {
        const byCalls = BY_CALLS.has(transport);

        return {
            held: 'settled' as const,
            // What a call owes is kept by the socket, as an ack is.
            met: (from: number | null) => byCalls || answered(socket.frames, from),
            missed: () => false,
        };
    }

    function met(): boolean {
        return waitFor !== undefined && conditionMet(socket.frames, waitFor, matches);
    }

    return { held: 'condition' as const, met, missed: () => !met() };
}

/**
 * Listens until nothing has arrived or left for `QUIET_MS` or `over` says so, and answers whether
 * one of the two happened: a socket that closed or filled up, or a test out of time, did neither.
 */
export async function wentQuiet(
    socket: WatchedSocket,
    signal: AbortSignal,
    over: () => boolean,
): Promise<boolean> {
    const quiet = new AbortController();
    let heard = -1;
    let timer: NodeJS.Timeout | undefined;

    function settled(): boolean {
        if (socket.frames.length !== heard) {
            heard = socket.frames.length;
            clearTimeout(timer);
            timer = setTimeout(() => {
                quiet.abort();
            }, QUIET_MS);
        }

        return over();
    }

    await socket.until(settled, AbortSignal.any([signal, quiet.signal]));
    clearTimeout(timer);

    return quiet.signal.aborted || over();
}

/** Whether the connection is still there a moment after. */
async function stands(socket: WatchedSocket, signal: AbortSignal): Promise<boolean> {
    await socket.until(() => false, AbortSignal.any([signal, AbortSignal.timeout(HELD_MS)]));

    return !socket.closed();
}

/**
 * Whether the server has had its say, asked once everything was sent. It is waited for when a
 * script judges what arrives and nothing was sent, and on calls with no `waitFor`. Where no
 * answer is due, what is asked is whether the connection stands.
 */
export async function heardOut(
    { input, target, allowed, socket, signal }: Session,
    sent: number,
): Promise<boolean> {
    const named = input.waitFor !== undefined;
    const byCalls = !named && BY_CALLS.has(target.open.transport);
    const judges = allowed && scriptsOn(target.connection).includes('onMessage');
    const alone = judges && sent === 0 && !named;

    if (!alone && !byCalls) {
        const answers = sent > 0 && !unconfirmed(socket.frames);

        return named || answers || stands(socket, signal);
    }

    return wentQuiet(socket, signal, () => byCalls && callsEnded(socket.frames));
}

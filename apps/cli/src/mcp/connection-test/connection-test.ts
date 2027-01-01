import { redactAnswer } from '@mandor/runner';
import { type ConnectionTransport, topicMatches } from '@mandor/schema';

import type { ExecuteContext } from '../agent-run.js';
import { subscriptionsAnswered } from './broker-frames.js';
import { connectionTarget, type Target } from './connection-target.js';
import { type PlannedSend, plannedSends } from './planned-sends.js';
import { receivedContracts } from './received-contracts.js';
import { type Cut, type Opening, openSocket } from './socket-opening.js';
import { type SentView, sendPlanned, type Through } from './socket-sends.js';
import { answered, conditionMet, type Full, type NameMatch } from './stop-rule.js';
import type { TestInput } from './test-input.js';
import { type Heard, reportOf } from './test-report.js';
import { drained, testSession, scriptsOn, type Session } from './test-session.js';
import { unlessAborted } from './unless-aborted.js';

/** Why the test stopped listening once the socket was open. */
type Ended = 'settled' | 'condition' | 'closed' | Full | Cut;

/** How long a server is quiet before a test with nothing to send takes it has had its say. */
const QUIET_MS = 2_000;

const NOT_SENT: Record<Cut, string> = {
    timeout: 'Not sent: the test ran out of time.',
    cancelled: 'Not sent: the test was cancelled.',
};

async function sendAll(
    through: Through,
    planned: readonly PlannedSend[],
    signal: AbortSignal,
): Promise<{ sent: SentView[]; from: number | null }> {
    const sent: SentView[] = [];
    let from: number | null = null;

    for (const one of planned) {
        if (signal.aborted) {
            sent.push({ id: one.id, name: one.name, error: NOT_SENT[signal.reason as Cut] });

            continue;
        }

        const at = through.socket.frames.length;
        const view = await sendPlanned(through, one);

        from ??= view.error === undefined ? at : null;
        sent.push(view);
    }

    return { sent, from };
}

/**
 * Listens until nothing has arrived or left for `QUIET_MS`, and says whether it went quiet: a
 * socket that closed or filled up, or a test out of time, did not.
 */
async function wentQuiet(socket: Through['socket'], signal: AbortSignal): Promise<boolean> {
    const quiet = new AbortController();
    let heard = -1;
    let timer: NodeJS.Timeout | undefined;

    function never(): boolean {
        if (socket.frames.length !== heard) {
            heard = socket.frames.length;
            clearTimeout(timer);
            timer = setTimeout(() => {
                quiet.abort();
            }, QUIET_MS);
        }

        return false;
    }

    await socket.until(never, AbortSignal.any([signal, quiet.signal]));
    clearTimeout(timer);

    return quiet.signal.aborted;
}

function sameName(wanted: string, named: string): boolean {
    return wanted === named;
}

/**
 * How the transports whose server says what each message is by a name of its own read the one a
 * test waits for: a broker takes a filter, which may name many topics.
 */
const NAME_MATCH: Record<ConnectionTransport, NameMatch | undefined> = {
    websocket: undefined,
    socketio: sameName,
    graphql: undefined,
    mqtt: topicMatches,
    sse: sameName,
    stomp: sameName,
};

/** What ends the listening of a test: what its `waitFor` asks, or else what was sent asks. */
function goalOf({ socket, input, target }: Session) {
    const { waitFor } = input;
    const matches = NAME_MATCH[target.open.transport] ?? sameName;

    if (waitFor === undefined) {
        return {
            held: 'settled' as const,
            met: (from: number | null) => answered(socket.frames, from),
            missed: () => false,
        };
    }

    function met(): boolean {
        return waitFor !== undefined && conditionMet(socket.frames, waitFor, matches);
    }

    return { held: 'condition' as const, met, missed: () => !met() };
}

/** Sends what was asked and listens until there is nothing left to wait for. */
async function exchanged(
    state: Session,
    through: Through,
    planned: readonly PlannedSend[],
    asked: number,
): Promise<Heard<Ended>> {
    const { socket, events, input, signal, target } = state;
    const { connectionId } = target.open;
    const goal = goalOf(state);

    events.connected(connectionId);
    await unlessAborted(events.settled(connectionId), signal);
    // What is published before a broker takes a filter would not come back under it.
    await socket.until(() => subscriptionsAnswered(socket.frames, asked), signal);

    const { sent, from } = await sendAll(through, planned, signal);
    // With nothing to send, a script that judges what arrives is given all the server has to say.
    const judges = state.allowed && scriptsOn(target.connection).includes('onMessage');
    const alone = judges && planned.length === 0 && input.waitFor === undefined;
    const heardOut = alone ? await wentQuiet(socket, signal) : true;
    const done = () => heardOut && goal.met(from) && !socket.awaiting();

    await socket.until(done, signal);

    const cutBy = socket.full() ?? (socket.closed() ? 'closed' : (signal.reason as Cut));
    const ended = done() ? goal.held : cutBy;
    const missed = goal.missed();

    // What arrives from here on is not of this test: the queue of `onMessage` can only empty.
    socket.hush();

    const unfinished = !(await drained(state));

    return { sent, ended, missed, unfinished };
}

async function session(
    state: Session,
    planned: readonly PlannedSend[],
): Promise<Opening & Partial<Heard<Ended>>> {
    const { target, socket, opened, say, signal } = state;
    const opening = await openSocket({ target, socket, say, signal });
    const { entry } = opening;

    if (entry === undefined) {
        return opening;
    }

    opened.set(target.open.connectionId, entry);

    const heard = await exchanged(state, { target, socket, entry }, planned, opening.asked ?? 0);

    return { ...opening, ...heard };
}

/** The whole time of a test as one signal, which says whether time ran out or it was cancelled. */
function deadlineOf(timeoutMs: number, cancelled: AbortSignal) {
    const limit = new AbortController();
    const timer = setTimeout(() => {
        limit.abort('timeout' satisfies Cut);
    }, timeoutMs);

    function cancel(): void {
        limit.abort('cancelled' satisfies Cut);
    }

    cancelled.addEventListener('abort', cancel);

    if (cancelled.aborted) {
        cancel();
    }

    return {
        signal: limit.signal,
        clear(): void {
            clearTimeout(timer);
            cancelled.removeEventListener('abort', cancel);
        },
    };
}

/** What will be sent, checked before anything dials: what cannot go refuses the whole test. */
async function plannedFor({ found, open }: Target, input: TestInput): Promise<PlannedSend[]> {
    const { transport } = open;

    if (input.waitFor?.event !== undefined && NAME_MATCH[transport] === undefined) {
        throw new Error(
            `"waitFor.event" counts named events, of Socket.IO, Server-Sent Events, an MQTT topic or a STOMP destination, and this connection is ${transport}: wait for a number of "messages".`,
        );
    }

    return plannedSends({ found, transport }, input.send ?? []);
}

/**
 * Opens a saved connection, sends the saved items asked for, listens and closes: nothing of it
 * stays once it answers, whatever happened. Every secret the session learned is hidden from the
 * whole answer, the echoes of the server included.
 */
export async function testConnection(
    context: ExecuteContext,
    input: TestInput,
    called: AbortSignal,
): Promise<unknown> {
    const startedAt = Date.now();
    const target = await connectionTarget(context, input);
    const planned = await plannedFor(target, input);
    const cancelled = AbortSignal.any([context.io.signal, called]);
    const deadline = deadlineOf(input.timeoutMs, cancelled);
    const { signal } = deadline;
    const allowed = context.allow.scripts;
    const state = testSession(target, input, { startedAt, signal, cancelled, allowed });

    try {
        const opening = await session(state, planned);
        const received = await receivedContracts(target, state.socket.arrived);
        const report = reportOf(state, opening, received);

        return redactAnswer({ ...report, durationMs: Date.now() - startedAt });
    } finally {
        deadline.clear();
        state.events.dispose();
        await state.socket.close(target.open.connectionId);
    }
}

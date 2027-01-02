import { redactAnswer } from '@mandor/runner';

import type { ExecuteContext } from '../agent-run.js';
import { subscriptionsAnswered } from './broker-frames.js';
import { connectionTarget, type Target } from './connection-target.js';
import { endGrpcCalls, HELD_BY_A_WAIT, newGrpcCalls } from './grpc-sends.js';
import { type PlannedSend, plannedSends } from './planned-sends.js';
import { receivedContracts } from './received-contracts.js';
import { type Cut, type Opening, openSocket } from './socket-opening.js';
import { type SentView, sendPlanned, type Through } from './socket-sends.js';
import type { Full } from './stop-rule.js';
import { goalOf, heardOut, NAME_MATCH, wentQuiet } from './test-goal.js';
import type { TestInput } from './test-input.js';
import { type Heard, reportOf } from './test-report.js';
import { drained, testSession, type Session } from './test-session.js';
import { unlessAborted } from './unless-aborted.js';

/** Why the test stopped listening once the socket was open. */
type Ended = 'settled' | 'condition' | 'closed' | Full | Cut;

async function sendAll(
    through: Through,
    planned: readonly PlannedSend[],
    signal: AbortSignal,
): Promise<{ sent: SentView[]; from: number | null; cut: boolean }> {
    const sent: SentView[] = [];
    let from: number | null = null;
    let cut = false;

    for (const one of planned) {
        const at = through.socket.frames.length;
        const { cut: outOfTime = false, ...view } = await sendPlanned(through, one, signal);

        cut ||= outOfTime;
        from ??= view.error === undefined ? at : null;
        sent.push(view);
    }

    return { sent, from, cut };
}

/**
 * Ends the calls a `waitFor` held open, once it is met or the server goes quiet without meeting
 * it: a server may answer only after the sending ends.
 */
async function endHeld(state: Session, through: Through, done: () => boolean): Promise<void> {
    if (through.calls.open.size === 0) {
        return;
    }

    await wentQuiet(state.socket, state.signal, done);
    await endGrpcCalls(through);
}

/** Sends what was asked and listens until there is nothing left to wait for. */
async function exchanged(
    state: Session,
    through: Through,
    planned: readonly PlannedSend[],
    asked: number,
): Promise<Heard<Ended>> {
    const { socket, events, signal, target } = state;
    const { connectionId } = target.open;
    const goal = goalOf(state);

    events.connected(connectionId);
    await unlessAborted(events.settled(connectionId), signal);
    // What is published before a broker takes a filter would not come back under it.
    await socket.until(() => subscriptionsAnswered(socket.frames, asked), signal);

    const { sent, from, cut } = await sendAll(through, planned, signal);

    await endGrpcCalls(through, state.input.waitFor === undefined ? undefined : HELD_BY_A_WAIT);

    const heard = await heardOut(state, planned.length);
    const done = () => heard && goal.met(from) && !socket.awaiting();

    await endHeld(state, through, done);
    await socket.until(done, signal);

    const cutBy = socket.full() ?? (socket.closed() ? 'closed' : (signal.reason as Cut));
    // A send the time cut short is no test that heard all it was after.
    const ended = done() && !cut ? goal.held : cutBy;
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

    const heard = await exchanged(
        state,
        { target, socket, entry, calls: newGrpcCalls() },
        planned,
        opening.asked ?? 0,
    );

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

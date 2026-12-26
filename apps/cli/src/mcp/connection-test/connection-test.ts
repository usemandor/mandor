import { type EventNote, newScriptEvents, redactAnswer } from '@mandor/runner';
import { CONNECTION_SCRIPT_EVENTS, type Connection } from '@mandor/schema';

import type { ExecuteContext } from '../agent-run.js';
import { connectionTarget, type Target } from './connection-target.js';
import { type PlannedSend, plannedSends } from './planned-sends.js';
import { type Cut, type Opening, openSocket } from './socket-opening.js';
import { type SentView, sendPlanned, type Through } from './socket-sends.js';
import { answered, conditionMet, type Full } from './stop-rule.js';
import type { TestInput } from './test-input.js';
import { unlessAborted } from './unless-aborted.js';
import { type WatchedSocket, watchedSocket } from './watched-socket.js';

/** How many notes of scripts one test answers with. */
const MOST_NOTES = 20;

/** Why the test stopped listening once the socket was open. */
type Ended = 'settled' | 'condition' | 'closed' | Full | Cut;

type Heard = { sent: SentView[]; ended: Ended };

/** What one test runs on: its socket, the scripts beside it and when all of it must stop. */
type Session = {
    target: Target;
    input: TestInput;
    socket: WatchedSocket;
    events: ReturnType<typeof newScriptEvents>;
    opened: Map<string, NonNullable<Opening['entry']>>;
    say: (note: EventNote) => void;
    signal: AbortSignal;
};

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

/** Sends what was asked and listens until there is nothing left to wait for. */
async function exchanged(
    session: Session,
    through: Through,
    planned: readonly PlannedSend[],
): Promise<Heard> {
    const { socket, events, input, signal, target } = session;
    const { connectionId } = target.open;
    const { waitFor } = input;

    events.connected(connectionId);
    await unlessAborted(events.settled(connectionId), signal);

    const { sent, from } = await sendAll(through, planned, signal);
    const done = () =>
        waitFor === undefined
            ? answered(socket.frames, from)
            : conditionMet(socket.frames, waitFor);

    await socket.until(done, signal);

    const met = waitFor === undefined ? 'settled' : 'condition';
    const cutBy = socket.full() ?? (socket.closed() ? 'closed' : (signal.reason as Cut));
    const ended = done() ? met : cutBy;

    await unlessAborted(events.settled(connectionId), signal);

    return { sent, ended };
}

/** The scripts the connection has on, told when the person did not let them run. */
function skippedScripts({ scripts }: Connection): string[] {
    return CONNECTION_SCRIPT_EVENTS.filter((event) => {
        const entry = scripts?.[event];

        return entry !== undefined && entry.enabled !== false;
    });
}

async function session(
    state: Session,
    planned: readonly PlannedSend[],
): Promise<Opening & Partial<Heard>> {
    const { target, socket, opened, say, signal } = state;
    const opening = await openSocket({ target, socket, say, signal });
    const { entry } = opening;

    if (entry === undefined) {
        return opening;
    }

    opened.set(target.open.connectionId, entry);

    return { ...opening, ...(await exchanged(state, { target, socket, entry }, planned)) };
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

/** What the scripts of the connection did: their notes, or their names where none ran. */
function scriptsOf({ connection }: Target, notes: readonly EventNote[], allowed: boolean) {
    if (!allowed) {
        const skipped = skippedScripts(connection);

        return skipped.length === 0 ? {} : { skippedScripts: skipped };
    }

    return notes.length === 0 ? {} : { scriptNotes: notes.slice(0, MOST_NOTES) };
}

/** It opened, all that was to be sent left and what was waited for came. */
function passedOf({ entry, sent = [], ended }: Opening & Partial<Heard>, { waitFor }: TestInput) {
    const left = sent.every(({ error }) => error === undefined);

    return entry !== undefined && left && (waitFor === undefined || ended === 'condition');
}

/** The answer of a test, taken before its own close, which is no close of the server. */
function reportOf(
    opening: Opening & Partial<Heard>,
    { environment }: Target,
    socket: WatchedSocket,
    input: TestInput,
) {
    const { entry, sent = [], secretsOff, withheld = [], ...rest } = opening;
    const closure = entry === undefined ? undefined : socket.closure();

    return {
        passed: passedOf(opening, input),
        opened: entry !== undefined,
        ...rest,
        environment,
        ...(secretsOff ? { secretsOff } : {}),
        ...(withheld.length === 0 ? {} : { withheld }),
        sent,
        frames: [...socket.frames],
        ...(closure === undefined ? {} : { closure }),
    };
}

/** What will be sent, checked before anything dials: what cannot go refuses the whole test. */
async function plannedFor({ found, open }: Target, input: TestInput): Promise<PlannedSend[]> {
    const { transport } = open;

    if (input.waitFor?.event !== undefined && transport !== 'socketio') {
        throw new Error(
            `"waitFor.event" counts the events of Socket.IO, and this connection is ${transport}: wait for a number of "messages".`,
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
    const deadline = deadlineOf(input.timeoutMs, AbortSignal.any([context.io.signal, called]));
    const allowed = context.allow.scripts;
    const notes: EventNote[] = [];
    const opened = new Map<string, NonNullable<Opening['entry']>>();
    const socket = watchedSocket(startedAt, (id, records) => {
        events.arrived(id, records);
    });
    const say = (note: EventNote) => {
        notes.push(note);
    };

    const events = newScriptEvents({
        scripts: allowed ? target.scripts : undefined,
        opened,
        send: (request) => socket.manager.send(request),
        say,
    });
    const { signal } = deadline;

    try {
        const opening = await session(
            { target, input, socket, events, opened, say, signal },
            planned,
        );
        const report = reportOf(opening, target, socket, input);

        events.dispose();

        return redactAnswer({
            ...report,
            ...scriptsOf(target, notes, allowed),
            durationMs: Date.now() - startedAt,
        });
    } finally {
        deadline.clear();
        events.dispose();
        await socket.close(target.open.connectionId);
    }
}

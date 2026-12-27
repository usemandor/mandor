import { type EventNote, newScriptEvents } from '@mandor/runner';
import { CONNECTION_SCRIPT_EVENTS, type Connection } from '@mandor/schema';

import type { Target } from './connection-target.js';
import type { Opening } from './socket-opening.js';
import type { TestInput } from './test-input.js';
import { unlessAborted } from './unless-aborted.js';
import { type WatchedSocket, watchedSocket } from './watched-socket.js';

/** Past the time of a test its scripts get this much to end: the last frame is still judged. */
const SCRIPT_GRACE_MS = 5_000;

/** What one test runs on: its socket, the scripts beside it and when all of it must stop. */
export type Session = {
    target: Target;
    input: TestInput;
    socket: WatchedSocket;
    events: ReturnType<typeof newScriptEvents>;
    opened: Map<string, NonNullable<Opening['entry']>>;
    /** Everything the scripts said, each run on its own. */
    notes: EventNote[];
    say: (note: EventNote) => void;
    /** The person let the scripts of the connection run. */
    allowed: boolean;
    signal: AbortSignal;
    cancelled: AbortSignal;
    /** When the time of the test is over, as `Date.now` counts. */
    endsAt: number;
};

type Times = { startedAt: number; signal: AbortSignal; cancelled: AbortSignal; allowed: boolean };

/** The scripts the connection has on. */
export function scriptsOn({ scripts }: Connection): string[] {
    return CONNECTION_SCRIPT_EVENTS.filter((event) => {
        const entry = scripts?.[event];

        return entry !== undefined && entry.enabled !== false;
    });
}

export function testSession(target: Target, input: TestInput, times: Times): Session {
    const { startedAt, signal, cancelled, allowed } = times;
    const notes: EventNote[] = [];
    const opened: Session['opened'] = new Map();
    const socket = watchedSocket(startedAt, (id, records) => {
        events.arrived(id, records);
    });

    function say(note: EventNote): void {
        notes.push(note);
    }

    const events = newScriptEvents({
        scripts: allowed ? target.scripts : undefined,
        opened,
        send: (request) => socket.manager.send(request),
        say,
        noteMs: 0,
    });

    return {
        target,
        input,
        socket,
        events,
        opened,
        notes,
        say,
        allowed,
        signal,
        cancelled,
        endsAt: startedAt + input.timeoutMs,
    };
}

/** Whether the scripts given every frame so far ended in the time they have left. */
export async function drained({ events, cancelled, endsAt, target }: Session): Promise<boolean> {
    const left = Math.max(SCRIPT_GRACE_MS, endsAt - Date.now());
    const limit = AbortSignal.any([cancelled, AbortSignal.timeout(left)]);
    const settled = events.settled(target.open.connectionId).then(() => true);

    return (await unlessAborted(settled, limit)) === true;
}

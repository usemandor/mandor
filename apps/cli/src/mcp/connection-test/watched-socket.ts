import { answerRedactor } from '@mandor/runner';
import { judgeableFrame } from '@mandor/schema';
import { type ActivityRecord, ConnectionManager } from '@mandor/transport-async';

import { type FrameView, frameView } from './frame-view.js';
import { refusesOperation } from './graphql-refusal.js';
import { isBrokerNote } from './broker-frames.js';
import type { ArrivedFrame } from './received-contracts.js';
import { type Full, fullOf } from './stop-rule.js';
import { newUnsentFrames } from './unsent-frames.js';

/** How a server closed, as it said it. */
export type Closure = { code: number; reason: string };

/** How long the close of a test waits for the server to close its end too. */
const CLOSE_WAIT_MS = 3_000;

/** What the server answers a GraphQL operation with. */
const ANSWERS: ReadonlySet<string> = new Set(['next', 'error', 'complete']);

type Dial = Parameters<ConnectionManager['open']>[0];

/** One socket under test: what it carried, as the tool answers it, and how it ended. */
export type WatchedSocket = {
    manager: ConnectionManager;
    frames: readonly FrameView[];
    /** The frames a schema can judge, as they arrived. */
    arrived: readonly ArrivedFrame[];
    closed: () => boolean;
    closure: () => Closure | undefined;
    full: () => Full | undefined;
    /** A GraphQL operation that must be answered, as a subscription need not: kept as an ack is. */
    owes: (operationId: string) => void;
    /** An emission still waits for its ack, or an operation for its answer. */
    awaiting: () => boolean;
    /** One of those got none, in time or at all. */
    unacked: () => boolean;
    /** The server refused a GraphQL operation. */
    refused: () => boolean;
    /** The connection dropped before something that was sent had left. */
    unsent: () => boolean;
    /** Stops telling what arrives, which is still kept. */
    hush(): void;
    /** Opens it; an abort of `signal` drops the dial. */
    dial(request: Dial, signal: AbortSignal): Promise<void>;
    /** Resolves once `done` says so, the socket closes, the frames fill up or `signal` aborts. */
    until(done: () => boolean, signal: AbortSignal): Promise<void>;
    /** Closes the socket and lets go of all it holds: nothing of it is left running. */
    close(connectionId: string): Promise<void>;
};

export function watchedSocket(
    startedAt: number,
    heard: (connectionId: string, records: readonly ActivityRecord[]) => void,
): WatchedSocket {
    const frames: FrameView[] = [];
    const arrived: ArrivedFrame[] = [];
    let bytes = 0;
    let dialed = false;
    let closed = false;
    let closure: Closure | undefined;
    let changed: () => void = () => undefined;
    let heeded = true;
    const unanswered = new Set<string>();
    const heardOf = new Set<string>();
    let expired = false;
    const unsent = newUnsentFrames();
    let refused = false;

    function full(): Full | undefined {
        return fullOf(frames.length, bytes);
    }

    // Read from every record, one past the room of the frames included.
    function trackAck({ direction, graphql, id, lost, replyTo, timedOut }: ActivityRecord): void {
        if (graphql !== undefined && ANSWERS.has(graphql.message)) {
            heardOf.add(graphql.operationId ?? '');
            unanswered.delete(graphql.operationId ?? '');
        }

        if (direction === 'out' && id !== undefined) {
            unanswered.add(id);
        }

        // A wait whose connection dropped stays open: no answer came, and none will.
        if (replyTo !== undefined && lost !== true) {
            unanswered.delete(replyTo);
            expired ||= timedOut === true;
        }
    }

    function keep(record: ActivityRecord): void {
        if (record.unsent === true) {
            unsent.takeBack(record);

            return;
        }

        trackAck(record);
        refused ||= refusesOperation(record);

        if (full() !== undefined) {
            return;
        }

        const frame = frameView(record, startedAt, answerRedactor());

        // What a broker says of a subscription carries its filter, and is no message under it.
        if (!isBrokerNote(record) && judgeableFrame(record)) {
            const { direction, data, event, replyTo, binary, args, asString } = record;
            const { qos, properties } = record;
            const shape = { event, replyTo, binary, args, asString, qos, properties };

            arrived.push({ at: frames.length, direction, data, ...shape });
        }

        unsent.follow(record, frame);
        frames.push(frame);
        bytes += Buffer.byteLength(frame.data);
    }

    // A batch of one: each frame is heard as it comes, and no batch keeps a timer.
    const manager = new ConnectionManager(
        {
            onState(push) {
                closure = push.closure ?? closure;
                closed ||= push.state === 'closed';
                changed();
            },
            onActivity({ connectionId, records }) {
                records.forEach(keep);

                if (heeded) {
                    heard(connectionId, records);
                }

                changed();
            },
        },
        { batchSize: 1 },
    );

    function waits(done: () => boolean, signal: AbortSignal): Promise<void> {
        return new Promise((resolve) => {
            function check(): void {
                if (!signal.aborted && !done()) {
                    return;
                }

                changed = () => undefined;
                signal.removeEventListener('abort', check);
                resolve();
            }

            changed = check;
            signal.addEventListener('abort', check);
            check();
        });
    }

    async function dial(request: Dial, signal: AbortSignal): Promise<void> {
        const { connectionId } = request;

        function drop(): void {
            void manager.close({ connectionId });
        }

        dialed = true;

        const opening = manager.open(request);

        signal.addEventListener('abort', drop);

        if (signal.aborted) {
            drop();
        }

        try {
            await opening;
        } finally {
            signal.removeEventListener('abort', drop);
        }
    }

    return {
        manager,
        frames,
        arrived,
        closed: () => closed,
        closure: () => closure,
        full,
        owes: (operationId) => {
            // The answer may have come before the send was told it left.
            if (!heardOf.has(operationId)) {
                unanswered.add(operationId);
            }
        },
        awaiting: () => unanswered.size > 0,
        unacked: () => expired || unanswered.size > 0,
        refused: () => refused,
        unsent: unsent.any,
        hush: () => {
            heeded = false;
        },
        dial,
        until: (done, signal) => waits(() => closed || full() !== undefined || done(), signal),
        async close(connectionId) {
            // Nothing to close and no close to wait for when it was never dialed.
            if (!dialed) {
                return;
            }

            const limit = new AbortController();
            const timer = setTimeout(() => {
                limit.abort();
            }, CLOSE_WAIT_MS);

            await manager.close({ connectionId });
            await waits(() => closed, limit.signal);
            clearTimeout(timer);
            manager.disposeAll();
        },
    };
}

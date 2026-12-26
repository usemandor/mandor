import { answerRedactor } from '@mandor/runner';
import { type ActivityRecord, ConnectionManager } from '@mandor/transport-async';

import { type FrameView, frameView } from './frame-view.js';
import { type Full, fullOf } from './stop-rule.js';

/** How a server closed, as it said it. */
export type Closure = { code: number; reason: string };

/** How long the close of a test waits for the server to close its end too. */
const CLOSE_WAIT_MS = 3_000;

type Dial = Parameters<ConnectionManager['open']>[0];

/** One socket under test: what it carried, as the tool answers it, and how it ended. */
export type WatchedSocket = {
    manager: ConnectionManager;
    frames: readonly FrameView[];
    closed: () => boolean;
    closure: () => Closure | undefined;
    full: () => Full | undefined;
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
    let bytes = 0;
    let dialed = false;
    let closed = false;
    let closure: Closure | undefined;
    let changed: () => void = () => undefined;

    function full(): Full | undefined {
        return fullOf(frames.length, bytes);
    }

    function keep(record: ActivityRecord): void {
        if (full() !== undefined) {
            return;
        }

        const frame = frameView(record, startedAt, answerRedactor());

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
                heard(connectionId, records);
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
        closed: () => closed,
        closure: () => closure,
        full,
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

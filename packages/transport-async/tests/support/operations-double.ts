import type { AsyncClient } from '../../src/client/async-client.js';
import { buildLiveConnection, type LiveConnection } from '../../src/manager/live-connection.js';
import type { ActivityRecord } from '../../src/index.js';

/** A GraphQL connection whose socket is a double: what it was asked to start and stop, and the timeline. */
export type OperationsDouble = {
    connection: LiveConnection;
    started: string[];
    stopped: string[];
    recorded: ActivityRecord[];
};

/**
 * A live connection with an open socket that writes nothing anywhere, to drive the operations of
 * the manager one frame at a time: no server, no sockets, and so nothing but the timers the code
 * itself sets.
 */
export function operationsDouble(): OperationsDouble {
    const started: string[] = [];
    const stopped: string[] = [];
    const recorded: ActivityRecord[] = [];
    const connection = buildLiveConnection(
        { connectionId: 'api', transport: 'graphql', url: 'ws://127.0.0.1:1' },
        {
            onState: () => undefined,
            onMessage: () => undefined,
            onSent: () => undefined,
            onNotice: () => undefined,
            onClosed: () => undefined,
            onActivity: (_connectionId, records) => {
                recorded.push(...records);
            },
        },
        { batchSize: 1, batchWindowMs: 0, bufferMax: 1_000 },
        { baseMs: 0, ceilingMs: 0, maxAttempts: 0 },
    );
    const socket: AsyncClient = {
        state: 'open',
        open: () => undefined,
        send: () => undefined,
        close: () => undefined,
        dispose: () => undefined,
        operations: {
            start: (id) => {
                started.push(id);

                return `start ${id}`;
            },
            stop: (id) => {
                stopped.push(id);

                return `stop ${id}`;
            },
        },
    };

    connection.client.dispose();
    connection.client = socket;

    return { connection, started, stopped, recorded };
}

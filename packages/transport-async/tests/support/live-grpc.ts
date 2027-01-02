// One gRPC connection held by hand, for what is asked of it without a manager in between.
import { onTestFinished, vi } from 'vitest';

import type { ActivityRecord } from '../../src/activity/activity-record.js';
import type { OpenConnectionRequest } from '../../src/manager/connection-requests.js';
import { buildLiveConnection, openLiveConnection } from '../../src/manager/live-connection.js';

import { ID } from './managed-grpc.js';
import { waitFor } from './wait-for.js';

/** A connection not opened yet, let go when the test ends; `batchSize` of 1 puts every line on `records` as it happens. */
export function unopened(how: Partial<OpenConnectionRequest> = {}, batchSize = 1) {
    const records: ActivityRecord[] = [];
    const connection = buildLiveConnection(
        { connectionId: ID, transport: 'grpc', url: 'grpc://127.0.0.1:1', ...how },
        {
            onState: vi.fn(),
            onMessage: vi.fn(),
            onSent: vi.fn(),
            onNotice: vi.fn(),
            onClosed: vi.fn(),
            onActivity: (_id, batch) => records.push(...batch),
        },
        { batchSize, batchWindowMs: 60_000, bufferMax: 100 },
        { baseMs: 1, ceilingMs: 1, maxAttempts: 0 },
    );

    onTestFinished(() => {
        connection.batcher.dispose();
        connection.client.dispose();
    });

    return { connection, records };
}

export async function opened(url: string, batchSize = 1) {
    const live = unopened({ url }, batchSize);

    openLiveConnection(new Map([[ID, live.connection]]), live.connection, undefined);
    await waitFor(() => {
        if (live.connection.client.state !== 'open') {
            throw new Error(`still ${live.connection.client.state}`);
        }
    });

    return live;
}

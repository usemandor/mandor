import { afterEach, describe, expect, it } from 'vitest';

import type { ActivityRecord } from '../../src/activity/activity-record.js';
import { recordIncoming } from '../../src/manager/frame-records.js';
import { buildLiveConnection, type LiveConnection } from '../../src/manager/live-connection.js';
import type { OperationError } from '../../src/manager/operation-error.js';
import { DEFAULT_RECONNECT_POLICY } from '../../src/manager/reconnect-policy.js';
import { retireConnection, takeOverId } from '../../src/manager/retire-connection.js';

const SIZING = { batchSize: 100, batchWindowMs: 1_000, bufferMax: 1_000 };

const built: LiveConnection[] = [];

/** A connection nobody dialled under the id `feed`, and the records that reached its timeline. */
function connectionOf(timeline: ActivityRecord[] = []): LiveConnection {
    const connection = buildLiveConnection(
        { connectionId: 'feed', transport: 'websocket', url: 'wss://example.test/feed' },
        {
            onActivity: (_id, records) => {
                timeline.push(...records);
            },
            onClosed: () => undefined,
            onMessage: () => undefined,
            onSent: () => undefined,
            onNotice: () => undefined,
            onState: () => undefined,
        },
        SIZING,
        DEFAULT_RECONNECT_POLICY,
    );

    built.push(connection);

    return connection;
}

afterEach(() => {
    for (const connection of built.splice(0)) {
        connection.batcher.dispose();
        connection.client.dispose();
    }
});

describe('a connection silenced for good (retireConnection)', () => {
    it('stops its retry and its waits, and tells the callers of its operations it is gone', () => {
        const connection = connectionOf();
        const lost: OperationError[] = [];

        // timing-policy: nothing waits for it: a retry left pending for the retirement to put down.
        connection.reconnectTimer = setTimeout(() => undefined, 60_000);
        connection.acks.set('1', {
            at: 0,
            event: 'ping',
            // timing-policy: nothing waits for it: an ack deadline left running for the retirement to put down.
            timer: setTimeout(() => undefined, 60_000),
        });
        connection.operations.set('probe', {
            answer: {
                answered: false,
                reject: (error) => {
                    lost.push(error);
                },
                resolve: () => undefined,
            },
            origin: undefined,
            payload: { query: '{ hello }' },
            resume: false,
        });

        retireConnection(connection);

        expect(connection.userClosed).toBe(true);
        expect(connection.reconnectTimer).toBeUndefined();
        expect(connection.acks.size).toBe(0);
        expect(connection.operations.size).toBe(0);
        expect(lost.map((error) => error.reason)).toEqual(['connection-lost']);
    });
});

describe('an id handed to a new connection (takeOverId)', () => {
    it('holds a new id with nothing to hand back', () => {
        const held = new Map<string, LiveConnection>();
        const connection = connectionOf();

        expect(takeOverId(held, new Map(), connection)).toBeUndefined();
        expect(held.get('feed')).toBe(connection);
    });

    it('silences the socket that held the id, after its last batch is heard', () => {
        const timeline: ActivityRecord[] = [];
        const previous = connectionOf(timeline);
        const held = new Map([['feed', previous]]);
        const waiting = { reject: () => undefined, resolve: () => undefined };

        previous.pendingOpen = waiting;
        recordIncoming(previous, { data: 'last', kind: 'text' });

        const next = connectionOf();

        expect(takeOverId(held, new Map(), next)).toBe(waiting);
        expect(held.get('feed')).toBe(next);
        expect(previous.userClosed).toBe(true);
        expect(timeline.map((record) => record.data)).toEqual(['last']);
    });

    it('takes the id from a socket still closing, so its close never reads as the new one', () => {
        const closingSocket = connectionOf();
        const closing = new Map([['feed', closingSocket]]);
        const held = new Map<string, LiveConnection>();
        const next = connectionOf();

        takeOverId(held, closing, next);

        expect(closing.has('feed')).toBe(false);
        expect(held.get('feed')).toBe(next);
        expect(closingSocket.userClosed).toBe(true);
    });
});

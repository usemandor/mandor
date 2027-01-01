import { afterEach, describe, expect, it } from 'vitest';

import type { ActivityRecord } from '../../src/activity/activity-record.js';
import { recordIncoming, recordSent } from '../../src/manager/frame-records.js';
import { buildLiveConnection, type LiveConnection } from '../../src/manager/live-connection.js';
import { DEFAULT_RECONNECT_POLICY } from '../../src/manager/reconnect-policy.js';

const SIZING = { batchSize: 100, batchWindowMs: 1_000, bufferMax: 1_000 };

let live: LiveConnection | undefined;

/** A connection nobody dialled, and the records its timeline ended up with. */
function connectionOf(): { connection: LiveConnection; timeline: ActivityRecord[] } {
    const timeline: ActivityRecord[] = [];
    const connection = buildLiveConnection(
        { connectionId: 'feed', transport: 'graphql', url: 'wss://example.test/graphql' },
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

    live = connection;

    return { connection, timeline };
}

afterEach(() => {
    live?.batcher.dispose();
    live = undefined;
});

describe('what a socket delivers and what it writes, put on the timeline', () => {
    it('puts an incoming frame on the timeline with what the protocol read in it', () => {
        const { connection, timeline } = connectionOf();

        recordIncoming(connection, {
            data: '{"type":"next","id":"1"}',
            graphql: { kind: 'next', operationId: '1' },
            kind: 'text',
        });
        connection.batcher.flush();

        expect(timeline).toMatchObject([
            { data: '{"type":"next","id":"1"}', direction: 'in', graphql: { message: 'next' } },
        ]);
    });

    it('says that a frame was a string its text alone would not tell, and nothing of the others', () => {
        const { connection, timeline } = connectionOf();

        recordIncoming(connection, { data: '5', kind: 'text', asString: true });
        recordIncoming(connection, { data: '6', kind: 'text' });
        connection.batcher.flush();

        expect(timeline).toMatchObject([{ data: '5', asString: true }, { data: '6' }]);
        expect(timeline[1]).not.toHaveProperty('asString');
    });

    it('keeps off the timeline what answers an operation that asked for its answer', () => {
        const { connection, timeline } = connectionOf();
        let answer: unknown;

        connection.operations.set('probe', {
            answer: {
                answered: false,
                reject: () => undefined,
                resolve: (value) => {
                    answer = value;
                },
            },
            origin: undefined,
            payload: { query: '{ hello }' },
            resume: false,
        });

        recordIncoming(connection, {
            data: '{"type":"next","id":"probe"}',
            graphql: { kind: 'next', operationId: 'probe', payload: { data: { hello: 'hi' } } },
            kind: 'text',
        });
        connection.batcher.flush();

        expect(answer).toEqual({ data: { hello: 'hi' } });
        expect(timeline).toEqual([]);
    });

    it('links a frame that answers an emission to the one it closes', () => {
        const { connection, timeline } = connectionOf();

        connection.acks.set('ack-feed-1', {
            at: Date.now(),
            event: 'ping',
            timer: setTimeout(() => undefined, 0),
        });

        recordIncoming(connection, {
            data: 'pong',
            event: 'ping',
            kind: 'text',
            replyTo: 'ack-feed-1',
        });
        connection.batcher.flush();

        expect(timeline).toMatchObject([{ direction: 'in', replyTo: 'ack-feed-1' }]);
        expect(connection.acks.size).toBe(0);
    });

    it('puts what the client wrote on its own account on the timeline, as sent', () => {
        const { connection, timeline } = connectionOf();

        recordSent(connection, {
            data: '{"type":"connection_init"}',
            graphql: { kind: 'init' },
        });
        connection.batcher.flush();

        expect(timeline).toMatchObject([
            {
                data: '{"type":"connection_init"}',
                direction: 'out',
                graphql: { message: 'init' },
            },
        ]);
    });
});

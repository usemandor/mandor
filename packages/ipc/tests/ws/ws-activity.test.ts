import { PREFERENCE_DEFINITIONS } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { ACTIVITY_WINDOW_ENTRIES, wsActivityPushSchema } from '../../src/index.js';

describe('ws:activity push', () => {
    it('accepts a batch of records in both directions', () => {
        const push = {
            connectionId: 'gateway',
            environmentId: 'local',
            records: [
                { direction: 'out', data: 'hola', at: 1_700_000_000_000 },
                { direction: 'in', data: 'hola', at: 1_700_000_000_010 },
            ],
        };

        expect(wsActivityPushSchema.parse(push)).toEqual(push);
    });

    /** The timeline names what a frame came from, and a frame written by hand came from nothing. */
    it('carries the collection item an outbound frame came from', () => {
        const push = {
            connectionId: 'gateway',
            environmentId: 'local',
            records: [
                { direction: 'out', data: 'hola', at: 1_700_000_000_000, origin: 'Pedido creado' },
                { direction: 'in', data: 'hola', at: 1_700_000_000_010 },
            ],
        };

        expect(wsActivityPushSchema.parse(push)).toEqual(push);
    });

    /** What main learns of a send after it was told: the window has to hear it whole. */
    it('carries what the drop of a connection left undone', () => {
        const push = {
            connectionId: 'gateway',
            environmentId: null,
            records: [
                { direction: 'out', data: 'hola', at: 1_700_000_000_000, sendId: 2 },
                { direction: 'out', data: '', at: 1_700_000_000_010, sendId: 2, unsent: true },
                { direction: 'in', data: '', at: 1_700_000_000_010, replyTo: 'a', lost: true },
            ],
        };

        expect(wsActivityPushSchema.parse(push)).toEqual(push);
    });

    /** The name is the server's to choose: one that did not fit would take its whole batch with it. */
    it('takes a frame that travelled under an empty event name', () => {
        const push = {
            connectionId: 'gateway',
            environmentId: null,
            records: [{ direction: 'in', data: 'x', at: 1_700_000_000_000, event: '' }],
        };

        expect(wsActivityPushSchema.parse(push)).toEqual(push);
    });

    /** Main sends only the tail of a flood, and says how many frames of its front stayed behind. */
    it('carries how many frames main left behind, a positive whole number', () => {
        const push = {
            connectionId: 'gateway',
            dropped: 12,
            environmentId: null,
            records: [{ direction: 'in', data: 'hola', at: 1_700_000_000_000 }],
        };

        expect(wsActivityPushSchema.parse(push)).toEqual(push);
        expect(wsActivityPushSchema.safeParse({ ...push, dropped: 0 }).success).toBe(false);
        expect(wsActivityPushSchema.safeParse({ ...push, dropped: 1.5 }).success).toBe(false);
    });

    /** An operation whose end stayed behind with the front still has to leave the live list. */
    it('carries the operations that ended among the frames main left behind', () => {
        const push = {
            connectionId: 'gateway',
            dropped: 3,
            ended: ['op-1', 'op-2'],
            environmentId: null,
            records: [{ direction: 'in', data: 'hola', at: 1_700_000_000_000 }],
        };

        expect(wsActivityPushSchema.parse(push)).toEqual(push);
        expect(wsActivityPushSchema.safeParse({ ...push, ended: [''] }).success).toBe(false);
    });

    /** Bytes cross the bridge as text, and the flag is what says the text is not the frame. */
    it('carries a frame that was never text as the base64 of its bytes', () => {
        const push = {
            connectionId: 'gateway',
            environmentId: null,
            records: [{ direction: 'in', data: 'AAECAw==', at: 1_700_000_000_000, binary: true }],
        };

        expect(wsActivityPushSchema.parse(push)).toEqual(push);
    });

    /**
     * The bridge parses every push, and a field the schema does not name is dropped on the way:
     * the window would never mark a frame that left without meeting its schema.
     */
    it('carries every mark a frame can wear to the window', () => {
        const push = {
            connectionId: 'gateway',
            environmentId: null,
            records: [
                {
                    direction: 'in',
                    data: '{}',
                    at: 1_700_000_000_000,
                    event: 'pedido',
                    id: '7',
                    replyTo: '6',
                    timedOut: true,
                    schemaUnmet: true,
                    schemaUnchecked: true,
                    elapsedMs: 40,
                },
            ],
        };

        expect(wsActivityPushSchema.parse(push)).toEqual(push);
    });

    /** An event with no argument and one with several say how many, or the window sees an empty one. */
    it('carries how many arguments an event arrived with, and accepts a record that says nothing', () => {
        const push = {
            connectionId: 'gateway',
            environmentId: null,
            records: [
                { direction: 'in', data: '', at: 1, event: 'ping', args: 0 },
                { direction: 'in', data: '["a","b"]', at: 2, event: 'order', args: 2 },
                { direction: 'in', data: '{}', at: 3, event: 'order' },
                { direction: 'in', data: '5', at: 4, event: 'order', asString: true },
            ],
        };

        expect(wsActivityPushSchema.parse(push)).toEqual(push);
        expect(
            wsActivityPushSchema.safeParse({
                ...push,
                records: [{ direction: 'in', data: '', at: 1, args: -1 }],
            }).success,
        ).toBe(false);
    });

    /** An answer after its wait ran out is still linked to its emission, and the window learns it was late. */
    it('carries that an answer came late', () => {
        const push = {
            connectionId: 'gateway',
            environmentId: null,
            records: [
                {
                    direction: 'in',
                    data: 'hola',
                    at: 1,
                    elapsedMs: 5_400,
                    lateReply: true,
                    replyTo: 'ack-gateway-1',
                },
            ],
        };

        expect(wsActivityPushSchema.parse(push)).toEqual(push);
        expect(
            wsActivityPushSchema.safeParse({
                ...push,
                records: [{ direction: 'in', data: '', at: 1, lateReply: 'yes' }],
            }).success,
        ).toBe(false);
    });

    /** A GraphQL socket reads its frames: the timeline groups them by the operation they belong to. */
    it('carries what a GraphQL socket made of a frame, and the operation it belongs to', () => {
        const push = {
            connectionId: 'gateway',
            environmentId: 'local',
            records: [
                { direction: 'out', data: '{}', at: 1, graphql: { message: 'init' } },
                {
                    direction: 'in',
                    data: '{}',
                    at: 2,
                    graphql: { message: 'next', operationId: 'op-1' },
                },
            ],
        };

        expect(wsActivityPushSchema.parse(push)).toEqual(push);
    });

    /** The window says an operation was lost with a frame of its own, which no server ever wrote. */
    it('carries the frame that says an operation was lost with its socket', () => {
        const push = {
            connectionId: 'gateway',
            environmentId: 'local',
            records: [
                {
                    direction: 'out',
                    data: '',
                    at: 3,
                    origin: 'Save order',
                    graphql: { message: 'lost', operationId: 'op-1' },
                },
            ],
        };

        expect(wsActivityPushSchema.parse(push)).toEqual(push);
    });

    it('rejects a frame kind the GraphQL protocols do not have, and an operation without a name', () => {
        const record = { direction: 'in', data: '{}', at: 1 };
        const parse = (graphql: unknown) =>
            wsActivityPushSchema.safeParse({
                connectionId: 'gateway',
                environmentId: null,
                records: [{ ...record, graphql }],
            }).success;

        expect(parse({ message: 'subscribe-all' })).toBe(false);
        expect(parse({ message: 'next', operationId: '' })).toBe(false);
    });

    it('rejects a record with a negative timestamp', () => {
        const result = wsActivityPushSchema.safeParse({
            connectionId: 'gateway',
            environmentId: null,
            records: [{ direction: 'in', data: 'hola', at: -1 }],
        });

        expect(result.success).toBe(false);
    });

    /** A batch past the cap crosses with only its tail: a window set to keep more would lose it. */
    it('lets main send as many entries as the most a window can be set to keep', () => {
        const kept = PREFERENCE_DEFINITIONS.find(({ key }) => key === 'activity.maxEntries');
        const offered = kept !== undefined && 'values' in kept ? kept.values.map(Number) : [];

        expect(ACTIVITY_WINDOW_ENTRIES).toBe(Math.max(...offered));
    });
});

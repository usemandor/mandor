import { describe, expect, it } from 'vitest';

import { operationsIn } from '../../../../src/renderer/activity/lib/operations-in.js';
import { messageEntryOf, statusEntryOf } from '../../support/activity-entries.js';

describe('the operations a timeline speaks of', () => {
    it('lists each operation once, in the order its first frame arrived', () => {
        const entries = [
            messageEntryOf(
                { graphql: { message: 'start', operationId: 'two' }, origin: 'Tick' },
                'a',
            ),
            messageEntryOf({ graphql: { message: 'next', operationId: 'two' } }, 'b'),
            messageEntryOf({ graphql: { message: 'next', operationId: 'one' } }, 'c'),
        ];

        expect(operationsIn(entries).map((each) => each.operationId)).toEqual(['two', 'one']);
    });

    /** The frame that starts an operation carries the name; the ones that answer it may not. */
    it('names an operation by the first frame of it that carries a name', () => {
        const entries = [
            messageEntryOf({ graphql: { message: 'next', operationId: 'one' } }, 'a'),
            messageEntryOf(
                { graphql: { message: 'next', operationId: 'one' }, origin: 'Tick' },
                'b',
            ),
        ];

        expect(operationsIn(entries)).toEqual([
            { name: 'Tick', operationId: 'one', transport: 'graphql' },
        ]);
    });

    it('leaves the name empty for an operation nobody named', () => {
        const entries = [messageEntryOf({ graphql: { message: 'next', operationId: 'one' } })];

        expect(operationsIn(entries)).toEqual([
            { name: null, operationId: 'one', transport: 'graphql' },
        ]);
    });

    it('names a call nobody named after its method, and says which speaks it', () => {
        const grpc = { callId: 'c1', method: 'shop.Orders/Talk' };
        const entries = [messageEntryOf({ grpc: { ...grpc, frame: 'start' } })];

        expect(operationsIn(entries)).toEqual([
            { name: 'Orders/Talk', operationId: 'c1', transport: 'grpc' },
        ]);
    });

    it('skips what speaks of no operation: plain frames, the protocol and the socket', () => {
        const entries = [
            messageEntryOf({}, 'a'),
            messageEntryOf({ graphql: { message: 'ack' } }, 'b'),
            { ...statusEntryOf('connected', 0), id: 'c' },
        ];

        expect(operationsIn(entries)).toEqual([]);
    });
});

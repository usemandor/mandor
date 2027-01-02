import { describe, expect, it } from 'vitest';

import { recordOf, withBroker, withGraphql } from '../../src/activity/activity-record.js';

describe('the record of a frame', () => {
    it('carries a text frame as it came', () => {
        expect(recordOf('in', 'hola', undefined, 'greet')).toMatchObject({
            data: 'hola',
            direction: 'in',
            event: 'greet',
        });
    });

    /** Bytes are read where they lie: a view into a larger buffer carries only its own bytes. */
    it('encodes only the bytes of a view, never the buffer around it', () => {
        const around = Uint8Array.of(9, 1, 2, 3, 9);

        const record = recordOf('in', around.subarray(1, 4), undefined, undefined);

        expect(record).toMatchObject({ binary: true, data: Buffer.of(1, 2, 3).toString('base64') });
    });
});

describe('what a GraphQL socket says of a frame', () => {
    const record = recordOf('in', '{"type":"next"}', undefined, undefined);

    it('names the kind of the frame and the operation it belongs to', () => {
        expect(withGraphql(record, { kind: 'next', operationId: 'q1' })).toEqual({
            ...record,
            graphql: { message: 'next', operationId: 'q1' },
        });
    });

    it('leaves out the operation a frame of the socket itself belongs to', () => {
        expect(withGraphql(record, { kind: 'ack' })).toEqual({
            ...record,
            graphql: { message: 'ack' },
        });
    });

    it('leaves the record as it was when the frame is not one of the protocol', () => {
        expect(withGraphql(record, undefined)).toBe(record);
    });
});

describe('what a STOMP broker is asked about a frame, and what it waits to be told', () => {
    const record = recordOf('in', 'x', undefined, '/queue/a');

    it('marks a message that waits for an answer and a send that asked a receipt', () => {
        const ackDue = { mode: 'client', refusable: true } as const;

        expect(withBroker(record, { ackDue })).toEqual({ ...record, ackDue });
        expect(withBroker(record, { stomp: { receipt: true } })).toEqual({
            ...record,
            receipt: true,
        });
        expect(withBroker(record, { stomp: {} })).toEqual(record);
    });

    it('keeps the code a broker answered with, beside its words', () => {
        const said = { reasonCode: 135, reason: 'Not authorized', refused: true };

        expect(withBroker(record, said)).toEqual({ ...record, ...said });
    });
});

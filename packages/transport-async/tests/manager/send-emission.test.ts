import { describe, expect, it } from 'vitest';

import type { AsyncClientSend } from '../../src/client/async-client.js';
import { sendEmission } from '../../src/manager/send-emission.js';
import { ackBookOf } from '../support/ack-book.js';

const ID = 'gateway';

/** A connection whose client keeps what it was handed, or refuses it. */
function sending(refusal?: Error) {
    const { connection, recorded } = ackBookOf();
    const handed: (AsyncClientSend | undefined)[] = [];
    const client = {
        send: (_data: string | Uint8Array, send?: AsyncClientSend) => {
            if (refusal !== undefined) {
                throw refusal;
            }

            handed.push(send);
        },
    };

    return { connection: { ...connection, client, sendSeq: 0 }, handed, recorded };
}

describe('a send put on the timeline', () => {
    it('carries a number of its own, which a later word about it repeats', () => {
        const { connection, handed, recorded } = sending();

        sendEmission(connection, { connectionId: ID, data: 'a', event: 'order' });
        sendEmission(connection, { connectionId: ID, data: 'b', event: 'order' });
        handed[0]?.unsent?.();

        expect(recorded).toMatchObject([
            { data: 'a', sendId: 1 },
            { data: 'b', sendId: 2 },
            { data: '', direction: 'out', sendId: 1, unsent: true },
        ]);
    });

    /** Nobody was asked, so nobody is waited for: the wait would end as an answer lost. */
    it('stops waiting for the answer to what never left', () => {
        const { connection, handed } = sending();

        sendEmission(connection, {
            connectionId: ID,
            data: 'a',
            event: 'order',
            expectAck: { timeoutMs: 60_000 },
        });
        expect(connection.acks.size).toBe(1);

        handed[0]?.unsent?.();
        expect(connection.acks.size).toBe(0);
    });

    it('leaves no record and no wait of one the client refused', () => {
        const { connection, recorded } = sending(new Error('closed'));

        expect(() => {
            sendEmission(connection, {
                connectionId: ID,
                data: 'a',
                event: 'order',
                expectAck: { timeoutMs: 60_000 },
            });
        }).toThrow('closed');
        expect(recorded).toEqual([]);
        expect(connection.acks.size).toBe(0);
    });
});

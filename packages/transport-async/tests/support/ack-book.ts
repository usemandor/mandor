import { armAck, emissionOf, type AckBook } from '../../src/manager/ack-waiting.js';
import type { SendConnectionRequest } from '../../src/manager/connection-requests.js';

/** The book of waits of a connection with nothing in it, and what its timeline was told. */
export function ackBookOf(): { connection: AckBook; recorded: unknown[] } {
    const recorded: unknown[] = [];
    const connection: AckBook = {
        acks: new Map(),
        expiredAcks: new Map(),
        batcher: {
            record: (entry) => {
                recorded.push(entry);
            },
        },
        ackSeq: 0,
        request: { connectionId: 'gateway', transport: 'socketio' },
    };

    return { connection, recorded };
}

/** An emission named and sent: its wait is open. */
export function armedAck(connection: AckBook, request: SendConnectionRequest): void {
    armAck(connection, emissionOf(connection, request).send);
}

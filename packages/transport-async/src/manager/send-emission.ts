import { recordOf } from '../activity/activity-record.js';
import { armAck, emissionOf, settleAck, type AckBook } from './ack-waiting.js';
import type { SendConnectionRequest } from './connection-requests.js';
import type { LiveConnection } from './live-connection.js';

/** The part of a connection a send needs: its client, its waits and its numbers. */
export type SendingConnection = AckBook &
    Pick<LiveConnection, 'sendSeq'> & { client: Pick<LiveConnection['client'], 'send'> };

/**
 * Sends one emission and puts it on the timeline. Each is numbered: the line may take it and go
 * before it leaves, and a second record under that number says so. It waits for no answer then,
 * since nobody got the question. What throws while writing it never left, and leaves no record
 * and no wait.
 */
export function sendEmission(connection: SendingConnection, request: SendConnectionRequest): void {
    const { record, send } = emissionOf(connection, request);
    const sendId = (connection.sendSeq += 1);

    connection.client.send(request.data, {
        ...send,
        unsent: () => {
            if (record.id !== undefined) {
                settleAck(connection, record.id);
            }

            connection.batcher.record({
                ...recordOf('out', '', undefined, undefined),
                sendId,
                unsent: true,
            });
        },
    });

    armAck(connection, send);
    connection.batcher.record({ ...record, sendId });
}

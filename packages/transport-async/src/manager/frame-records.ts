import {
    recordOf,
    withArgs,
    withBroker,
    withEventId,
    withGraphql,
} from '../activity/activity-record.js';
import type { SentFrame } from '../client/async-client.js';
import type { BrokerNotice } from '../client/message-delivery.js';
import type { WsMessage } from '../client/ws-message.js';
import { recordReply } from './ack-waiting.js';
import type { LiveConnection } from './live-connection.js';
import { answerOperation } from './operations.js';

/**
 * Puts what a socket delivered on the timeline. What the server answered to an operation that
 * asked for its answer goes to whoever asked, and stays off it.
 */
export function recordIncoming(connection: LiveConnection, message: WsMessage): void {
    const event = message.graphql;

    if (event !== undefined && answerOperation(connection, event)) {
        return;
    }

    const record =
        message.replyTo === undefined
            ? recordOf('in', message.data, undefined, message.event)
            : recordReply(connection, message);

    const carried = withArgs(record, message.args);
    const told = message.asString === true ? { ...carried, asString: true } : carried;

    const named = withEventId(withGraphql(told, event), message.eventId);

    connection.batcher.record(withBroker(named, message));
}

/** What the client wrote on its own account — a greeting, a pong — shows on the timeline too. */
export function recordSent(connection: LiveConnection, frame: SentFrame): void {
    connection.batcher.record(
        withGraphql(recordOf('out', frame.data, undefined, undefined), frame.graphql),
    );
}

/** What a broker said of the connection is one more entry of the timeline. */
export function recordNotice(connection: LiveConnection, notice: BrokerNotice): void {
    connection.batcher.record({ ...recordOf('in', '', undefined, undefined), broker: notice });
}

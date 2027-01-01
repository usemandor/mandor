import {
    type BinaryEncoding,
    type Connection,
    type MessagePayloadType,
    resolvedSocketio,
    sentBinaryEncoding,
} from '@mandor/schema';
import { fireAndForget } from '@mandor/shell';

import type { ComposerPublish } from '../../../events/composer-events-store.js';
import { wirePayload } from '../../../events/wire-payload.js';

import { connectionDefaultsStore } from '../connection-defaults-store.js';

import { DELIVERY_OF } from './delivery-of-publish.js';
import { sendMessage } from './send-message.js';

type WorkspaceScope = { workspaceId: string };

type Input = {
    connection: Connection;
    connectionId: string;
    /** The event the composer holds, or free text when it names nothing. */
    eventName: string;
    /** Where the item the composer loaded sits in the collection; null for free text. */
    itemPath: string | null;
    /** The event or topic this connection sends to; the transports without names leave it out. */
    event: string;
    /** How a broker is to deliver it; absent, the transport has none. */
    publish?: ComposerPublish | undefined;
    /**
     * Whether the event waits for an answer; absent, or off, is fire and forget. How long it
     * waits is the connection's, which follows the defaults of the app.
     */
    expectAck?: { enabled: boolean; timeoutMs: number } | undefined;
    data: string;
    /** How the composer reads what it holds, so a json draft leaves without its comments. */
    payloadType: MessagePayloadType;
    /** How a binary draft is written; nothing said is plain text. */
    binaryEncoding?: BinaryEncoding | undefined;
    /** The schema the draft promises to meet, when its event carries one. */
    schema?: string | undefined;
    scope: WorkspaceScope | null;
};

/** What each way of writing a payload tells main beside its type: only JSON spells a value. */
const MARK_OF_TYPE: Readonly<Record<MessagePayloadType, { asJson?: true }>> = {
    json: { asJson: true },
    text: {},
    binary: {},
};

/** A binary payload names how its bytes are written; presence is what makes the frame binary. */
function bytesMarkOf(input: Input): { binary?: BinaryEncoding } {
    const binary = sentBinaryEncoding(input.payloadType, input.binaryEncoding);

    return binary === undefined ? {} : { binary };
}

function ackTimeoutOf(connection: Connection): number {
    return resolvedSocketio(connection, connectionDefaultsStore.getState().defaults).ackTimeoutMs;
}

/**
 * Sends what the composer holds through the connection that holds it. Free text comes from
 * nowhere in the collection, and the timeline says so; the event being composed signs the frame
 * with its own name. A blank message leaves too: an event may carry nothing, and so may a frame.
 * Answers false while there is no workspace to send from.
 */
export function sendComposerMessage(input: Input): boolean {
    if (input.scope === null) {
        return false;
    }

    fireAndForget(
        sendMessage({
            connectionId: input.connectionId,
            origin: input.eventName === '' ? null : input.eventName,
            itemPath: input.itemPath,
            template: wirePayload(input.data, input.payloadType),
            workspaceId: input.scope.workspaceId,
            ...MARK_OF_TYPE[input.payloadType],
            ...bytesMarkOf(input),
            ...(input.schema === undefined ? {} : { schema: input.schema }),
            ...(input.event === '' ? {} : { event: input.event }),
            ...DELIVERY_OF[input.connection.transport](input.publish, input.payloadType),
            ...(input.expectAck?.enabled === true
                ? { expectAck: { timeoutMs: ackTimeoutOf(input.connection) } }
                : {}),
        }),
    );

    return true;
}

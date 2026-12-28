import type { MessageInterface, OperationInterface } from '@asyncapi/parser';
import {
    type InteropDirection,
    type InteropOperation,
    type InteropPayloadSchema,
    isRecord,
} from '@mandor/interop-core';

import { messageOf } from './map-messages.js';
import { operationDirection } from './operation-direction.js';

/** Who answers is on the other side of the wire from who asks. */
const ANSWERING: Record<InteropDirection, InteropDirection> = {
    incoming: 'outgoing',
    outgoing: 'incoming',
};

/** One operation of the document, with what its messages share once mapped. */
export type MappedOperation = {
    operation: OperationInterface;
    name: string;
    shared: Omit<InteropOperation, 'message' | 'name'>;
};

/**
 * The messages the `reply` of each operation names, or all of its channel when it names none, each
 * as an operation of its own going the other way. One an operation already declares, or an earlier
 * reply brought, is not brought twice.
 */
export function repliesOf(
    mapped: readonly MappedOperation[],
    payloadSchemas: Record<string, InteropPayloadSchema>,
): InteropOperation[] {
    const taken = new Set(
        mapped.flatMap(({ operation, shared }) =>
            operation
                .messages()
                .all()
                .map((message) => keyOf(shared.channel, shared.direction, message)),
        ),
    );

    return mapped.flatMap((each) =>
        answersOf(each, taken).map(({ channel, direction, message }) => {
            const carried = messageOf(
                message,
                resolvedMessageOf(message),
                each.name,
                payloadSchemas,
            );
            const tags = each.shared.extras['tags'];

            return {
                ...each.shared,
                channel,
                direction,
                security: [],
                extras: tags === undefined ? {} : { tags },
                reply: true,
                name: carried.name ?? each.name,
                message: carried,
            };
        }),
    );
}

type Answer = { channel: string; direction: InteropDirection; message: MessageInterface };

/** The answers of one operation that nothing brought yet, taken as they are listed. */
function answersOf({ operation, shared }: MappedOperation, taken: Set<string>): Answer[] {
    const reply = operation.reply();

    if (reply === undefined) {
        return [];
    }

    const channel = reply.channel();
    const listed = reply.messages().all();
    const messages = listed.length > 0 ? listed : (channel?.messages().all() ?? []);
    const id = channel?.id() ?? shared.channel;
    const direction = ANSWERING[operationDirection(operation)];
    const answers: Answer[] = [];

    for (const message of messages) {
        const key = keyOf(id, direction, message);

        if (!taken.has(key)) {
            taken.add(key);
            answers.push({ channel: id, direction, message });
        }
    }

    return answers;
}

function keyOf(channel: string, direction: InteropDirection, message: MessageInterface): string {
    return JSON.stringify([channel, direction, message.id()]);
}

/**
 * The message as the document says it once its pointers are followed: an operation points at the
 * message of its channel, and the channel at the one of `components`, so what the message carries
 * is not where the operation is written.
 */
export function resolvedMessageOf(message: MessageInterface): Record<string, unknown> | undefined {
    const written: unknown = message.json();

    return isRecord(written) ? written : undefined;
}

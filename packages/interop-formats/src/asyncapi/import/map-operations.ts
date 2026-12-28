import type { AsyncAPIDocumentInterface, OperationInterface } from '@asyncapi/parser';
import {
    type InteropOperation,
    type InteropPayloadSchema,
    type InteropSecurityScheme,
    isRecord,
    namedApart,
    nameOr,
} from '@mandor/interop-core';

import { messageOf } from './map-messages.js';
import { type MappedOperation, repliesOf, resolvedMessageOf } from './map-replies.js';
import { securityNamesOf } from './map-security.js';
import { rawNamed } from './map-servers.js';
import { operationDirection } from './operation-direction.js';
import { TRANSPORT_BESIDE, transportSaid } from '../document/transport-beside.js';
import { unknownKeys } from '../document/unknown-keys.js';

const KNOWN = [
    'operationId',
    'action',
    'message',
    'messages',
    'security',
    'channel',
    'channels',
    'bindings',
    'traits',
    'reply',
    TRANSPORT_BESIDE,
];

/**
 * Every operation, with the arrow already flipped — `operationDirection` answers for that —, once
 * per message it carries: one that offers several is several things a person can send or receive.
 * What its `reply` names comes after them all. Security reads from the raw form: the model's
 * requirement shape changes between versions, the written one does not.
 */
export function operationsOf(
    document: AsyncAPIDocumentInterface,
    raw: Record<string, unknown>,
    schemes: Record<string, InteropSecurityScheme>,
    payloadSchemas: Record<string, InteropPayloadSchema>,
): InteropOperation[] {
    const mapped: MappedOperation[] = document
        .operations()
        .all()
        .map((operation, index) => {
            const written = rawOperationOf(raw, operation);
            const channel = operation.channels().all()[0]?.id() ?? '';
            const name = nameOr(idOf(operation) ?? channel, `operacion-${String(index + 1)}`);
            const shared = {
                channel,
                direction: operationDirection(operation),
                transport: transportSaid(written),
                security: securityNamesOf(written?.['security'], schemes),
                extras: written === undefined ? {} : unknownKeys(written, KNOWN),
            };

            return { operation, name, shared };
        });
    const declared = mapped.flatMap(({ operation, name, shared }) =>
        carriedBy(operation, name, payloadSchemas).map((carried) => ({ ...shared, ...carried })),
    );

    return toldApart([...declared, ...repliesOf(mapped, payloadSchemas)]);
}

/** What the document calls an operation. One of 2.x with no `operationId` answers to its action, which names nothing. */
function idOf(operation: OperationInterface): string | undefined {
    const action = operation.action();
    const isOfChannel = action === 'publish' || action === 'subscribe';

    return isOfChannel && operation.id() === action ? undefined : operation.id();
}

/** The one message of an operation under the name of the operation, or each of several under its own. */
function carriedBy(
    operation: OperationInterface,
    name: string,
    payloadSchemas: Record<string, InteropPayloadSchema>,
): Pick<InteropOperation, 'message' | 'name'>[] {
    const messages = operation
        .messages()
        .all()
        .map((message) => messageOf(message, resolvedMessageOf(message), name, payloadSchemas));

    if (messages.length < 2) {
        return [{ name, message: messages[0] }];
    }

    return messages.map((message) => ({ name: message.name ?? name, message }));
}

/** Names that tell the operations apart. The ones the client sends choose first. */
function toldApart(operations: readonly InteropOperation[]): InteropOperation[] {
    const { incoming = [], outgoing = [] } = Object.groupBy(
        operations,
        ({ direction }) => direction,
    );

    return namedApart([...outgoing, ...incoming], '');
}

/** 3.x keeps operations at the top; 2.x hangs them off the channel under their action. */
function rawOperationOf(
    raw: Record<string, unknown>,
    operation: OperationInterface,
): Record<string, unknown> | undefined {
    const named = rawNamed(raw, 'operations', operation.id());

    if (named !== undefined) {
        return named;
    }

    const action = operation.action();
    const rawChannel = rawNamed(raw, 'channels', operation.channels().all()[0]?.id());

    if (rawChannel === undefined || (action !== 'publish' && action !== 'subscribe')) {
        return undefined;
    }

    const leaf = rawChannel[action];

    return isRecord(leaf) ? leaf : undefined;
}

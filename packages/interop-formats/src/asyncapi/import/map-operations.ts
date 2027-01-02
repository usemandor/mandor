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
import { mqttPublishRead, withoutMqttRead } from './mqtt-publish.js';
import { type MappedOperation, repliesOf, resolvedMessageOf } from './map-replies.js';
import { securityNamesOf } from './map-security.js';
import { rawNamed } from './map-servers.js';
import { operationDirection } from './operation-direction.js';
import { stompSendRead, withoutStompRead } from './stomp-send.js';
import { MQTT_BESIDE } from '../document/mqtt-beside.js';
import { STOMP_BESIDE } from '../document/stomp-beside.js';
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
    MQTT_BESIDE,
    STOMP_BESIDE,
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
    const mapped: (MappedOperation & Pick<Carrying, 'written'>)[] = document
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

            return { operation, name, shared, written };
        });
    const declared = mapped.flatMap(({ operation, name, shared, written }) =>
        carriedBy({ operation, name, written }, payloadSchemas).map((carried) => ({
            ...shared,
            ...carried,
        })),
    );

    return toldApart([...declared, ...repliesOf(mapped, payloadSchemas)]);
}

/** What the document calls an operation. One of 2.x with no `operationId` answers to its action, which names nothing. */
function idOf(operation: OperationInterface): string | undefined {
    const action = operation.action();
    const isOfChannel = action === 'publish' || action === 'subscribe';

    return isOfChannel && operation.id() === action ? undefined : operation.id();
}

/** An operation of the document, the name it took and what it says as written. */
type Carrying = {
    operation: OperationInterface;
    name: string;
    written: Record<string, unknown> | undefined;
};

/** The one message of an operation under the name of the operation, or each of several under its own. */
function carriedBy(
    { operation, name, written }: Carrying,
    payloadSchemas: Record<string, InteropPayloadSchema>,
): Pick<InteropOperation, 'message' | 'mqtt' | 'name' | 'stomp'>[] {
    const messages = operation
        .messages()
        .all()
        .map((message) => {
            const raw = resolvedMessageOf(message);
            const read = messageOf(message, raw, name, payloadSchemas);

            return {
                message: withoutStompRead(withoutMqttRead(read)),
                ...mqttPublishRead(written, raw),
                ...stompSendRead(written, raw),
            };
        });

    if (messages.length < 2) {
        const bare = {
            ...mqttPublishRead(written, undefined),
            ...stompSendRead(written, undefined),
        };

        return [{ name, ...(messages[0] ?? bare) }];
    }

    return messages.map((carried) => ({ name: carried.message.name ?? name, ...carried }));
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

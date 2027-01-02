import {
    BINARY_ENCODINGS,
    type BinaryEncoding,
    type CollectionItem,
    directionOfBody,
    MESSAGE_PAYLOAD_TYPES,
    type MessagePayloadType,
    MQTT_MESSAGE_ITEM_KIND,
    STOMP_MESSAGE_ITEM_KIND,
} from '@mandor/schema';

import type { InteropMessage, InteropOperation } from '../ir/interop-document.js';
import { MQTT_PUBLISH_KEYS, mqttPublishOf } from './mqtt-publish-of-item.js';
import { STOMP_SEND_KEYS, stompSendOf } from './stomp-send-of-item.js';
import { transportOfItem } from './transport-of-item.js';

/**
 * The body keys this turn claims for typed fields: the envelope's own — kind, name, tags,
 * origin —, the ones the item model owns, and the ones the import writes so the workspace can
 * answer with what it is. Everything else the body holds stays loose and rides back as message
 * extras, which is what makes a key the import kept come out again.
 *
 * Exported for what writes messages: a key read here and by no schema has no other list.
 */
export const CLAIMED_BODY_KEYS: ReadonlySet<string> = new Set([
    'kind',
    'name',
    'tags',
    'origin',
    'channel',
    'event',
    'payload',
    'payloadType',
    'binaryEncoding',
    'schema',
    'expectAck',
    'direction',
    'security',
    'messageName',
]);

/** The keys only one kind of item claims, beside those every message does. */
const CLAIMED_BY_KIND = new Map<string, readonly string[]>([
    [MQTT_MESSAGE_ITEM_KIND, MQTT_PUBLISH_KEYS],
    [STOMP_MESSAGE_ITEM_KIND, STOMP_SEND_KEYS],
]);

/** The key an operation says the name of its item under: the wire calls it another way. */
export const NAME_BESIDE = 'x-mandor-name';

/** The name an operation says for its item, or undefined when it says none. */
export function nameSaid({ extras }: Pick<InteropOperation, 'extras'>): string | undefined {
    const said = extras[NAME_BESIDE];

    return typeof said === 'string' && said.trim() !== '' ? said : undefined;
}

/**
 * What the item of an operation is called: the name said beside it, else the one of the operation.
 * The latter tells the operations of the model apart, so it may carry a number no person wrote.
 */
export function givenNameOf(operation: Pick<InteropOperation, 'extras' | 'name'>): string {
    return nameSaid(operation) ?? operation.name;
}

/**
 * One message item of the collection as the operation it is, under the channel that groups it.
 * The direction is already Mandor's — the import flipped the document's voice on the way in —
 * and the default is what Mandor sends, the ordinary case of a message somebody wrote to emit.
 * `payloadSchema` is the name the schema of the item was registered under.
 */
export function operationOfItem(
    item: CollectionItem,
    channel: string,
    group: string,
    payloadSchema: string | undefined,
): InteropOperation {
    const mqtt = mqttPublishOf(item);
    const stomp = stompSendOf(item);

    return {
        ...(mqtt === undefined ? {} : { mqtt }),
        ...(stomp === undefined ? {} : { stomp }),
        name: item.name,
        channel,
        direction: directionOfBody(item.body),
        message: messageOf(item, payloadSchema),
        transport: transportOfItem(item),
        security: securityOf(item),
        group,
        tags: item.tags,
        extras: { [NAME_BESIDE]: item.name },
    };
}

function messageOf(item: CollectionItem, payloadSchema: string | undefined): InteropMessage {
    const payload = stringOf(item.body, 'payload') ?? '';

    return {
        name: stringOf(item.body, 'messageName') ?? item.name,
        payload,
        payloadType: payloadTypeOf(item.body),
        ...encodingSaid(item.body),
        payloadSchema,
        headers: undefined,
        examples: payload === '' ? [] : [payload],
        extras: extrasOf(item),
    };
}

/**
 * What the body holds that no typed field claimed, riding back as it came. The description is
 * typed on the item but spoken by the message, so it travels here under the key the document
 * knows. A `$ref` never rides: it says where the source kept the content, and where is the
 * document's business — the content itself is already here, resolved.
 */
function extrasOf(item: CollectionItem): Record<string, unknown> {
    const extras: Record<string, unknown> = {};
    const claimed = new Set([...CLAIMED_BODY_KEYS, ...(CLAIMED_BY_KIND.get(item.kind) ?? [])]);

    for (const [key, value] of Object.entries(item.body)) {
        if (key !== '$ref' && !claimed.has(key)) {
            extras[key] = value;
        }
    }

    return extras;
}

function securityOf(item: CollectionItem): string[] {
    const security = item.body['security'];

    if (!Array.isArray(security)) {
        return [];
    }

    return security.filter((name): name is string => typeof name === 'string');
}

function payloadTypeOf(body: Record<string, unknown>): MessagePayloadType | undefined {
    const payloadType = body['payloadType'];

    return MESSAGE_PAYLOAD_TYPES.find((each) => each === payloadType);
}

/** Said only when the file says it, so a message with plain text keeps the shape it had. */
function encodingSaid(body: Record<string, unknown>): { binaryEncoding?: BinaryEncoding } {
    const said = BINARY_ENCODINGS.find((each) => each === body['binaryEncoding']);

    return said === undefined ? {} : { binaryEncoding: said };
}

function stringOf(body: Record<string, unknown>, key: string): string | undefined {
    const value = body[key];

    return typeof value === 'string' ? value : undefined;
}

import type { CollectionItem } from '@mandor/schema';
import { z } from 'zod';

import { isUnreadableSchema } from '../format/parsed-schema.js';
import type { OutlineLoss } from './outline-kind.js';
import type { UnkeptLevels } from './unkept-parts.js';

const text = z.string().default('').catch('');

const messagePartsSchema = z.object({
    channel: text,
    description: text,
    schema: text,
});

const socketIoPartsSchema = z.object({
    event: text,
    description: text,
    schema: text,
    expectAck: z.unknown().optional(),
});

const mqttPartsSchema = z.object({
    topic: text,
    description: text,
    schema: text,
    qos: z.unknown().optional(),
    retain: z.unknown().optional(),
    properties: z.unknown().optional(),
});

const stompPartsSchema = z.object({
    destination: text,
    description: text,
    schema: text,
    receipt: z.unknown().optional(),
    headers: z.unknown().optional(),
});

/** What any message holds that a format may lose, whatever its transport. */
type HeldByMessage = { hasDetails: boolean; schema: string };

/**
 * What a format loses of any message: where it ends up, the details it has no place for and a
 * schema that does not read.
 */
function addressedLossesOf(
    { hasDetails, schema }: HeldByMessage,
    { message }: UnkeptLevels,
): (OutlineLoss | undefined)[] {
    return [
        message?.byName,
        ...(hasDetails ? [message?.details] : []),
        ...(isUnreadableSchema(schema) ? [message?.schemaUnreadable] : []),
    ];
}

/** A WebSocket message is addressed by its channel, and waits for no acknowledgement. */
export function messageLossesOf(
    item: CollectionItem,
    unkept: UnkeptLevels,
): (OutlineLoss | undefined)[] {
    const { channel, description, schema } = messagePartsSchema.parse(item.body);
    const hasDetails = [channel, description, schema].some((part) => part !== '');

    return addressedLossesOf({ hasDetails, schema }, unkept);
}

/** A Socket.IO message is addressed by its event, and may wait for the server to answer. */
export function socketIoLossesOf(
    item: CollectionItem,
    unkept: UnkeptLevels,
): (OutlineLoss | undefined)[] {
    const { event, description, schema, expectAck } = socketIoPartsSchema.parse(item.body);
    const waits = expectAck !== undefined;
    const hasDetails = waits || [event, description, schema].some((part) => part !== '');

    return [
        ...addressedLossesOf({ hasDetails, schema }, unkept),
        ...(waits ? [unkept.message?.acknowledgement] : []),
    ];
}

/** An MQTT message is addressed by its topic, and says how it is published. */
export function mqttLossesOf(
    item: CollectionItem,
    unkept: UnkeptLevels,
): (OutlineLoss | undefined)[] {
    const { topic, description, schema, qos, retain, properties } = mqttPartsSchema.parse(
        item.body,
    );
    const hasDetails =
        [qos, retain, properties].some((part) => part !== undefined) ||
        [topic, description, schema].some((part) => part !== '');

    return addressedLossesOf({ hasDetails, schema }, unkept);
}

/** A STOMP message is addressed by its destination, and carries headers of its own. */
export function stompLossesOf(
    item: CollectionItem,
    unkept: UnkeptLevels,
): (OutlineLoss | undefined)[] {
    const { destination, description, schema, receipt, headers } = stompPartsSchema.parse(
        item.body,
    );
    const hasDetails =
        [receipt, headers].some((part) => part !== undefined) ||
        [destination, description, schema].some((part) => part !== '');

    return addressedLossesOf({ hasDetails, schema }, unkept);
}

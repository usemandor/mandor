import { type CollectionItem, eventOfMessage } from '@mandor/schema';
import { z } from 'zod';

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

/**
 * What a format loses of any message: where it ends up, the address it says apart from its name
 * and the details it has no place for.
 */
function addressedLossesOf(
    addressedApart: boolean,
    hasDetails: boolean,
    { message }: UnkeptLevels,
): (OutlineLoss | undefined)[] {
    return [
        message?.byName,
        ...(addressedApart ? [message?.named] : []),
        ...(hasDetails ? [message?.details] : []),
    ];
}

/** A WebSocket message is addressed by its channel, and waits for no acknowledgement. */
export function messageLossesOf(
    item: CollectionItem,
    unkept: UnkeptLevels,
): (OutlineLoss | undefined)[] {
    const { channel, description, schema } = messagePartsSchema.parse(item.body);
    const hasDetails = [channel, description, schema].some((part) => part !== '');

    return addressedLossesOf(channel !== '' && channel !== item.name, hasDetails, unkept);
}

/** A Socket.IO message is addressed by its event, and may wait for the server to answer. */
export function socketIoLossesOf(
    item: CollectionItem,
    unkept: UnkeptLevels,
): (OutlineLoss | undefined)[] {
    const { event, description, schema, expectAck } = socketIoPartsSchema.parse(item.body);
    const waits = expectAck !== undefined;
    const addressedApart =
        eventOfMessage({ name: item.name, event: event === '' ? undefined : event }) !== item.name;
    const hasDetails = waits || [event, description, schema].some((part) => part !== '');

    return [
        ...addressedLossesOf(addressedApart, hasDetails, unkept),
        ...(waits ? [unkept.message?.acknowledgement] : []),
    ];
}

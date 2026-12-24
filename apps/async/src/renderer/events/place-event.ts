import { type CollectionItemFields, parseCollectionItem, parseMessageItem } from '@mandor/schema';

import { type ComposerEvent, composerEventsStore } from './composer-events-store.js';

/** What a composer opens with when the file could not be read or is not a message. */
const EMPTY_EVENT: Pick<ComposerEvent, 'expectAck' | 'payload' | 'payloadType' | 'schema'> = {
    expectAck: { enabled: false, timeoutMs: 10_000 },
    payload: '',
    payloadType: 'json',
    schema: '',
};

function eventOf(fields: CollectionItemFields | null): typeof EMPTY_EVENT {
    if (fields === null) {
        return EMPTY_EVENT;
    }

    try {
        const item = parseMessageItem(parseCollectionItem(fields));

        return {
            expectAck: item.expectAck ?? EMPTY_EVENT.expectAck,
            payload: item.payload,
            payloadType: item.payloadType,
            schema: item.schema ?? '',
        };
    } catch {
        return EMPTY_EVENT;
    }
}

/** Mounts on a connection the message read from a file, as the file has it. */
export function placeEvent(
    connectionId: string,
    { name, resource }: { name: string; resource: string },
    fields: CollectionItemFields | null,
): void {
    composerEventsStore.getState().select(connectionId, {
        ...eventOf(fields),
        eventName: name,
        eventResource: resource,
    });
}

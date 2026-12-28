import type { ErrorCode } from '@mandor/ipc';
import { storedBinaryEncoding } from '@mandor/schema';

import type { MessageKind } from '../composer/composed-kind.js';
import { rewriteItem } from '../composer/rewrite-item.js';
import { EVENT_KINDS } from './event-kinds.js';

/**
 * Puts the payload the composer holds back into the event it came from, and leaves everything
 * else of the file exactly as it is. An event that is not being composed, or one whose text
 * already matches the file, is not written: a save without a change is a no-op, not a write.
 */
export async function saveEventInComposer(
    kind: MessageKind,
    connectionId: string,
): Promise<ErrorCode | null> {
    const { address, store } = EVENT_KINDS[kind];
    const event = store.getState().byConnection[connectionId];

    // Free text has no file behind it: a save with nobody to save is not an error.
    if (event === undefined || !event.dirty || event.eventResource === '') {
        return null;
    }

    const failure = await rewriteItem(event.eventResource, (current) => ({
        ...current,
        payload: event.payload,
        payloadType: event.payloadType,
        binaryEncoding: storedBinaryEncoding(event.payloadType, event.binaryEncoding),
        // An emptied schema is a schema the file no longer has, so it goes out undefined:
        // the writer drops the key instead of keeping the text somebody just erased.
        schema: event.schema === '' ? undefined : event.schema,
        ...address(event, current.name),
    }));

    if (failure === null) {
        store.getState().markSaved(connectionId, event);
    }

    return failure;
}

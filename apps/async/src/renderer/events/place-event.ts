import type { CollectionItemFields } from '@mandor/schema';

import type { MessageKind } from '../composer/composed-kind.js';
import { EVENT_KINDS, heldOf } from './event-kinds.js';

/** Mounts on a connection the message read from a file, as the file has it. */
export function placeEvent(
    kind: MessageKind,
    connectionId: string,
    { name, resource }: { name: string; resource: string },
    fields: CollectionItemFields | null,
): void {
    EVENT_KINDS[kind].store.getState().select(connectionId, {
        ...heldOf(kind, fields),
        eventName: name,
        eventResource: resource,
    });
}

import type { CollectionItemFields } from '@mandor/schema';

import type { MessageKind } from '../composer/composed-kind.js';
import { EVENT_KINDS, heldOf } from './event-kinds.js';

/**
 * Mounts on a connection the message read from a file, as the file has it. A file that is no
 * such message mounts nothing, and answers false.
 */
export function placeEvent(
    kind: MessageKind,
    connectionId: string,
    { name, resource }: { name: string; resource: string },
    fields: CollectionItemFields,
): boolean {
    const held = heldOf(kind, fields);

    if (held === null) {
        return false;
    }

    EVENT_KINDS[kind].store
        .getState()
        .select(connectionId, { ...held, eventName: name, eventResource: resource });

    return true;
}

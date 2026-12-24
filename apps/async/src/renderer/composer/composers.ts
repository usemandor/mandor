import type { ErrorCode } from '@mandor/ipc';
import type { CollectionItemFields } from '@mandor/schema';

import { composedEvent } from '../events/composed-event.js';
import { placeEvent } from '../events/place-event.js';
import { saveEventInComposer } from '../events/save-event-in-composer.js';
import { composedOperation } from '../operation-composer/composed-operation.js';
import { placeOperation } from '../operation-composer/place-operation.js';
import { saveOperationInComposer } from '../operation-composer/save-operation-in-composer.js';
import type { ComposedKind } from './composed-kind.js';

/** What a connection does with one kind of item of the collection. */
type Composer = {
    /** The file mounted on the connection; null when nothing of the collection is. */
    held: (connectionId: string) => string | null;
    place: (
        connectionId: string,
        item: { name: string; resource: string },
        fields: CollectionItemFields | null,
    ) => void;
    save: (connectionId: string) => Promise<ErrorCode | null>;
};

/** The composer of each kind: a connection has the one its transport sends. */
export const COMPOSERS: Readonly<Record<ComposedKind, Composer>> = {
    message: { held: composedEvent, place: placeEvent, save: saveEventInComposer },
    operation: { held: composedOperation, place: placeOperation, save: saveOperationInComposer },
};

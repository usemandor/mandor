import type { ErrorCode } from '@mandor/ipc';
import type { CollectionItemFields } from '@mandor/schema';
import type { UnsavedAsk } from '@mandor/shell';

import { composedEvent } from '../events/composed-event.js';
import { composerEventsStore } from '../events/composer-events-store.js';
import { eventAsk } from '../events/event-ask.js';
import { mountedEvents } from '../events/mounted-events.js';
import { placeEvent } from '../events/place-event.js';
import { saveEventInComposer } from '../events/save-event-in-composer.js';
import { composedOperation } from '../operation-composer/composed-operation.js';
import { mountedOperations } from '../operation-composer/mounted-operations.js';
import { operationAsk } from '../operation-composer/operation-ask.js';
import { operationComposerStore } from '../operation-composer/operation-composer-store.js';
import { placeOperation } from '../operation-composer/place-operation.js';
import { saveOperationInComposer } from '../operation-composer/save-operation-in-composer.js';
import type { ComposedKind } from './composed-kind.js';

/** A file of the collection a composer holds, and the connection it holds it for. */
type Mounted = { connectionId: string; name: string; resource: string };

/** What a connection does with one kind of item of the collection. */
type Composer = {
    /** What to ask before what is mounted goes; nothing when nothing would be lost. */
    ask: (connectionId: string) => UnsavedAsk | null;
    clear: (connectionId: string) => void;
    /** The file mounted on the connection; null when nothing of the collection is. */
    held: (connectionId: string) => string | null;
    /** Every connection that holds a file of the collection, the hidden ones included. */
    mounted: () => Mounted[];
    place: (
        connectionId: string,
        item: { name: string; resource: string },
        fields: CollectionItemFields | null,
    ) => void;
    save: (connectionId: string) => Promise<ErrorCode | null>;
};

/** The composer of each kind: a connection has the one its transport sends. */
export const COMPOSERS: Readonly<Record<ComposedKind, Composer>> = {
    message: {
        ask: eventAsk,
        clear: (connectionId) => {
            composerEventsStore.getState().clear(connectionId);
        },
        held: composedEvent,
        mounted: mountedEvents,
        place: placeEvent,
        save: saveEventInComposer,
    },
    operation: {
        ask: operationAsk,
        clear: (connectionId) => {
            operationComposerStore.getState().clear(connectionId);
        },
        held: composedOperation,
        mounted: mountedOperations,
        place: placeOperation,
        save: saveOperationInComposer,
    },
};

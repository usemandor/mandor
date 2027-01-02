import type { ErrorCode } from '@mandor/ipc';
import type { CollectionItemFields } from '@mandor/schema';
import type { UnsavedAsk } from '@mandor/shell';

import { composedEvent } from '../events/composed-event.js';
import { eventAsk } from '../events/event-ask.js';
import { EVENT_KINDS } from '../events/event-kinds.js';
import { mountedEvents } from '../events/mounted-events.js';
import { placeEvent } from '../events/place-event.js';
import { saveEventInComposer } from '../events/save-event-in-composer.js';
import { composedOperation } from '../operation-composer/composed-operation.js';
import { mountedOperations } from '../operation-composer/mounted-operations.js';
import { operationAsk } from '../operation-composer/operation-ask.js';
import { operationComposerStore } from '../operation-composer/operation-composer-store.js';
import { placeOperation } from '../operation-composer/place-operation.js';
import { saveOperationInComposer } from '../operation-composer/save-operation-in-composer.js';
import type { ComposedKind, MessageKind } from './composed-kind.js';

/** A file of the collection a composer holds, and the connection it holds it for. */
type Mounted = { connectionId: string; name: string; resource: string };

/** What a connection does with one kind of item of the collection. */
export type Composer = {
    /** What to ask before what is mounted goes; nothing when nothing would be lost. */
    ask: (connectionId: string) => UnsavedAsk | null;
    clear: (connectionId: string) => void;
    /** What the connection composes now: another value once anything in it changes. */
    content: (connectionId: string) => unknown;
    /** The file mounted on the connection; null when nothing of the collection is. */
    held: (connectionId: string) => string | null;
    /** Every connection that holds a file of the collection, the hidden ones included. */
    mounted: () => Mounted[];
    /** Mounts what the file holds; false, and nothing changes, when it is no such item. */
    place: (
        connectionId: string,
        item: { name: string; resource: string },
        fields: CollectionItemFields,
    ) => boolean;
    save: (connectionId: string) => Promise<ErrorCode | null>;
};

/** The composer of a kind of message: the same one for both, each over its own store. */
function eventComposer(kind: MessageKind): Composer {
    return {
        ask: (connectionId) => eventAsk(kind, connectionId),
        clear: (connectionId) => {
            EVENT_KINDS[kind].store.getState().clear(connectionId);
        },
        content: (connectionId) => EVENT_KINDS[kind].store.getState().byConnection[connectionId],
        held: (connectionId) => composedEvent(kind, connectionId),
        mounted: () => mountedEvents(kind),
        place: (connectionId, item, fields) => placeEvent(kind, connectionId, item, fields),
        save: (connectionId) => saveEventInComposer(kind, connectionId),
    };
}

/** The composer of each kind: a connection has the one its transport sends. */
export const COMPOSERS: Readonly<Record<ComposedKind, Composer>> = {
    message: eventComposer('message'),
    socketio: eventComposer('socketio'),
    mqtt: eventComposer('mqtt'),
    stomp: eventComposer('stomp'),
    'grpc-message': eventComposer('grpc-message'),
    operation: {
        ask: operationAsk,
        clear: (connectionId) => {
            operationComposerStore.getState().clear(connectionId);
        },
        content: (connectionId) => operationComposerStore.getState().byConnection[connectionId],
        held: composedOperation,
        mounted: mountedOperations,
        place: placeOperation,
        save: saveOperationInComposer,
    },
};

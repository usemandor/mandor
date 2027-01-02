import { collectionStore } from '@mandor/collections';

import { grpcComposerStore } from '../events/composer-events-store.js';
import { itemPathOfResource } from '../events/item-path-of-resource.js';
import { wirePayload } from '../events/wire-payload.js';
import { composerEventName } from '../features/connections/lib/composer-event-name.js';
import { connectionsStore } from '../features/connections/connections-store.js';

/** What the composer of a gRPC connection holds, as a call takes it. */
export type ComposedCall = {
    /** `package.Service/Method`; empty while none is chosen. */
    method: string;
    message: string;
    /** The name of the item it came from, or none. */
    origin: string | null;
    itemPath: string | null;
    /** The definition of the workspace the connection uses; absent, the server describes it. */
    definition: string | undefined;
};

/** The definition of the workspace a connection calls with, if it names one. */
function definitionOf(connectionId: string): string | undefined {
    const { connections } = connectionsStore.getState();

    return connections.find(({ id }) => id === connectionId)?.grpc?.definition;
}

/**
 * Read at the click, so what leaves is what was on screen then, whatever is typed while the call
 * is prepared. The payload of a call is JSON, sent without its comments.
 */
export function composedCallOf(connectionId: string): ComposedCall {
    const event = grpcComposerStore.getState().byConnection[connectionId];
    const resource = event?.eventResource ?? '';
    const { nodes } = collectionStore.getState();
    const name = composerEventName(resource, event?.eventName ?? '', nodes);

    return {
        method: event?.event ?? '',
        message: wirePayload(event?.payload ?? '', 'json'),
        origin: name === '' ? null : name,
        itemPath: itemPathOfResource(resource),
        definition: definitionOf(connectionId),
    };
}

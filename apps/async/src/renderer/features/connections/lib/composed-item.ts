import type { ErrorCode } from '@mandor/ipc';

import { composedKindOf } from '../../../composer/composed-kind.js';
import { COMPOSERS } from '../../../composer/composers.js';
import { subscribeComposedEvents } from '../../../events/composed-event.js';
import { composerUnsaved } from '../../../events/composer-unsaved.js';
import { subscribeComposedOperations } from '../../../operation-composer/composed-operation.js';
import { operationComposerUnsaved } from '../../../operation-composer/operation-composer-unsaved.js';
import { connectionsStore } from '../connections-store.js';
import { selectTransportFor } from '../selectors.js';

/** The composer the transport of a connection puts on screen; none while nobody holds it. */
function mountedOf(connectionId: string) {
    const transport = selectTransportFor(connectionId)(connectionsStore.getState());

    return transport === undefined ? undefined : COMPOSERS[composedKindOf(transport)];
}

/**
 * The item of the collection a connection has mounted, of the kind its transport sends. The
 * lateral marks it while the tab is in front.
 */
export function composedItem(connectionId: string): string | null {
    return mountedOf(connectionId)?.held(connectionId) ?? null;
}

/** Says when a composer took, moved or let go of what it holds, or a transport changed. */
export function subscribeComposedItems(onChange: () => void): () => void {
    const stops = [
        subscribeComposedEvents(onChange),
        subscribeComposedOperations(onChange),
        connectionsStore.subscribe(onChange),
    ];

    return () => {
        for (const stop of stops) {
            stop();
        }
    };
}

/** Whether either composer holds an edit that no save put back yet: what closing would lose. */
export function composerHoldsUnsaved(connectionId: string): boolean {
    return composerUnsaved(connectionId) || operationComposerUnsaved(connectionId);
}

/** Saves what is mounted into the file it came from; answers the refusal. */
export async function saveComposed(connectionId: string): Promise<ErrorCode | null> {
    return (await mountedOf(connectionId)?.save(connectionId)) ?? null;
}

import type { ErrorCode } from '@mandor/ipc';
import type { UnsavedAsk } from '@mandor/shell';

import { composedKindOf } from '../../../composer/composed-kind.js';
import { COMPOSERS } from '../../../composer/composers.js';
import { subscribeComposedEvents } from '../../../events/composed-event.js';
import { subscribeComposedOperations } from '../../../operation-composer/composed-operation.js';
import { connectionsStore } from '../connections-store.js';
import { selectTransportFor } from '../selectors.js';

/** The composer the transport of a connection puts on screen; none while nobody holds it. */
function mountedOf(connectionId: string) {
    const transport = selectTransportFor(connectionId)(connectionsStore.getState());
    const kind = transport === undefined ? undefined : composedKindOf(transport);

    return kind === undefined ? undefined : COMPOSERS[kind];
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

/**
 * The questions closing the tab asks, one per composer with something to lose: the one the
 * transport hides holds its draft too.
 */
export function composerAsks(connectionId: string): UnsavedAsk[] {
    return Object.values(COMPOSERS).flatMap((composer) => composer.ask(connectionId) ?? []);
}

/** Whether either composer holds something closing would lose. */
export function composerHoldsUnsaved(connectionId: string): boolean {
    return composerAsks(connectionId).length > 0;
}

/** Saves what is mounted into the file it came from; answers the refusal. */
export async function saveComposed(connectionId: string): Promise<ErrorCode | null> {
    return (await mountedOf(connectionId)?.save(connectionId)) ?? null;
}

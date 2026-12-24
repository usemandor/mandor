import type { MessageKind } from '../composer/composed-kind.js';
import { composerEventsStore, socketIoComposerStore } from './composer-events-store.js';
import { EVENT_KINDS } from './event-kinds.js';

/**
 * The message of the collection the composer of a connection holds, which is what the lateral
 * follows while the tab of the connection is in front: the tab is the connection, and the
 * message open in it has no tab of its own. Free text has no file behind it, so it names none.
 */
export function composedEvent(kind: MessageKind, connectionId: string): string | null {
    const held = EVENT_KINDS[kind].store.getState().byConnection[connectionId];
    const resource = held?.eventResource ?? '';

    return resource === '' ? null : resource;
}

/** Says when a composer took, moved or let go of what it holds, so the lateral asks again. */
export function subscribeComposedEvents(onChange: () => void): () => void {
    const stops = [
        composerEventsStore.subscribe(onChange),
        socketIoComposerStore.subscribe(onChange),
    ];

    return () => {
        for (const stop of stops) {
            stop();
        }
    };
}

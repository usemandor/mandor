import { composerEventsStore } from './composer-events-store.js';

/** The messages of the collection the connections hold; free text has no file to name. */
export function mountedEvents() {
    return Object.entries(composerEventsStore.getState().byConnection).flatMap(
        ([connectionId, event]) =>
            event === undefined || event.eventResource === ''
                ? []
                : [{ connectionId, name: event.eventName, resource: event.eventResource }],
    );
}

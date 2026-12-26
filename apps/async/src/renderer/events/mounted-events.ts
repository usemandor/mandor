import type { MessageKind } from '../composer/composed-kind.js';
import { EVENT_KINDS } from './event-kinds.js';

/** The messages of one kind the connections hold; free text has no file to name. */
export function mountedEvents(kind: MessageKind) {
    return Object.entries(EVENT_KINDS[kind].store.getState().byConnection).flatMap(
        ([connectionId, event]) =>
            event === undefined || event.eventResource === ''
                ? []
                : [{ connectionId, name: event.eventName, resource: event.eventResource }],
    );
}

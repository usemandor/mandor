import type { UnsavedAsk } from '@mandor/shell';

import { namedAsk } from '../composer/named-ask.js';
import { composerEventsStore } from './composer-events-store.js';
import { composerUnsaved } from './composer-unsaved.js';
import { saveEventInComposer } from './save-event-in-composer.js';

/** What to ask before the message a connection holds goes; nothing when there is nothing to lose. */
export function eventAsk(connectionId: string): UnsavedAsk | null {
    const event = composerEventsStore.getState().byConnection[connectionId];

    if (event === undefined || !composerUnsaved(connectionId)) {
        return null;
    }

    return namedAsk({ name: event.eventName, resource: event.eventResource }, () =>
        saveEventInComposer(connectionId),
    );
}

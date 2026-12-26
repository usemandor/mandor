import type { UnsavedAsk } from '@mandor/shell';

import type { MessageKind } from '../composer/composed-kind.js';
import { namedAsk } from '../composer/named-ask.js';
import { composerUnsaved } from './composer-unsaved.js';
import { EVENT_KINDS } from './event-kinds.js';
import { saveEventInComposer } from './save-event-in-composer.js';

/** What to ask before the message a connection holds goes; nothing when there is nothing to lose. */
export function eventAsk(kind: MessageKind, connectionId: string): UnsavedAsk | null {
    const event = EVENT_KINDS[kind].store.getState().byConnection[connectionId];

    if (event === undefined || !composerUnsaved(kind, connectionId)) {
        return null;
    }

    return namedAsk({ name: event.eventName, resource: event.eventResource }, () =>
        saveEventInComposer(kind, connectionId),
    );
}

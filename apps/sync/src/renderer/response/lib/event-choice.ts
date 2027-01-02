import { createContext } from 'react';

import type { EventSource } from './event-source.js';
import type { HeardEvent } from './heard-events.js';

/** The event of a list its reader opened, and how the list says which and that it is on screen. */
export type EventChoice = {
    chosen: HeardEvent | undefined;
    /** Opens an event; choosing the open one closes it. */
    choose: (event: HeardEvent) => void;
    /** Whose list is drawn, if any: what was opened from it is on screen only along with it. */
    setListed: (listed: EventSource | null) => void;
};

/** A list outside a card that opens its events has nowhere to open them. */
export const EventChoiceContext = createContext<EventChoice>({
    chosen: undefined,
    choose: () => undefined,
    setListed: () => undefined,
});

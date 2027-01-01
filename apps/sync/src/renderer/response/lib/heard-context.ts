import { createContext } from 'react';

import type { HeardList } from './heard-events.js';

/** How an answer of events stopped arriving: the server ended it, the reader did, or it broke. */
export type HeardEnding = 'closed' | 'cut' | 'stopped';

/** The events heard of the answer being drawn, while it arrives and once it is in. */
export type Heard = HeardList & {
    arriving: boolean;
    ending?: HeardEnding | undefined;
};

/** Absent for an answer nobody heard arrive: its events are read from its body. */
export const HeardContext = createContext<Heard | undefined>(undefined);

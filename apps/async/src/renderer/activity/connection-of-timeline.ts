import { createContext } from 'react';

/** The connection the timeline on screen belongs to; none for one that is no connection's. */
export const TimelineConnectionContext = createContext<string | undefined>(undefined);

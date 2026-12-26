import type { ImportRow } from '@mandor/ipc';
import { createContext } from 'react';

export type QueueContextValue = {
    /** Takes the person to where a document went in. */
    open: (landed: NonNullable<ImportRow['landed']>) => void;
};

export const QueueContext = createContext<QueueContextValue>({
    open: () => undefined,
});

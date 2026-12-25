import type { ImportRow } from '@mandor/ipc';
import { createContext } from 'react';

export type QueueContextValue = {
    /** The row the list is entered at while the keyboard was left on none. */
    firstLink: string | null;
    /** Takes the person to where a document went in. */
    open: (landed: NonNullable<ImportRow['landed']>) => void;
};

export const QueueContext = createContext<QueueContextValue>({
    firstLink: null,
    open: () => undefined,
});

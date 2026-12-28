import { createContext, useContext } from 'react';

import type { FolderResponsesView } from '../../hooks/useFolderResponses.js';

export const FolderResponsesContext = createContext<FolderResponsesView | null>(null);

/** The answers of the group of the tab, and what can be done with them. */
export function useFolderResponsesView(): FolderResponsesView {
    const view = useContext(FolderResponsesContext);

    if (view === null) {
        throw new Error('A part of the responses of a folder is drawn inside FolderResponses.');
    }

    return view;
}

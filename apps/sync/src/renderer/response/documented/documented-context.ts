import { createContext, use } from 'react';

import type { DocumentedResponses } from './documented-responses.js';

export const DocumentedContext = createContext<DocumentedResponses | null>(null);

/** What the parts of the list of documented responses share. */
export function useDocumented(): DocumentedResponses {
    const view = use(DocumentedContext);

    if (view === null) {
        throw new Error('this part of the documented responses is drawn inside DocumentedView');
    }

    return view;
}
